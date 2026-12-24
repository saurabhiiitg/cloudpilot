import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import dotenv from 'dotenv';
import { Worker, Job } from 'bullmq';
import Redis from 'ioredis';
import { PrismaClient, DeploymentStatus, LogLevel } from '@prisma/client';
import { execSafe, redactSecrets } from './utils/exec';
import { detectLocalFramework, generateDockerfileForFramework } from './utils/dockerfile-generator';
import { buildDockerImage, checkContainerHealth, removeDockerContainer, runDockerContainer } from './services/docker.engine';
import { deployToAwsEcs } from './services/aws.deployer';

dotenv.config({ path: path.resolve(process.cwd(), '../.env') });
dotenv.config();

const prisma = new PrismaClient();
const redisUrl = process.env.REDIS_URL || 'redis://localhost:6379';
const redisConnection = new Redis(redisUrl, { maxRetriesPerRequest: null, enableReadyCheck: false });
const redisPub = new Redis(redisUrl, { maxRetriesPerRequest: null, enableReadyCheck: false });

const ENCRYPTION_KEY = process.env.ENCRYPTION_KEY || '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';
const WORKSPACES_DIR = process.env.WORKSPACES_DIR || '/tmp/cloudpilot-builds';

function decryptSecret(payload: string): string {
  const [ivHex, authTagHex, cipherHex] = payload.split(':');
  const decipher = crypto.createDecipheriv('aes-256-gcm', Buffer.from(ENCRYPTION_KEY, 'hex'), Buffer.from(ivHex, 'hex'));
  decipher.setAuthTag(Buffer.from(authTagHex, 'hex'));
  return Buffer.concat([decipher.update(Buffer.from(cipherHex, 'hex')), decipher.final()]).toString('utf8');
}

async function emitLog(deploymentId: string, stage: string, message: string, level: LogLevel = 'INFO', secrets: string[] = []) {
  const sanitized = redactSecrets(message, secrets);
  const entry = {
    deploymentId,
    stage,
    level,
    message: sanitized,
    timestamp: new Date().toISOString(),
  };

  await prisma.deploymentLog.create({
    data: {
      deploymentId,
      stage,
      level,
      message: sanitized,
    },
  });

  await redisPub.publish(`deployment-events:${deploymentId}`, JSON.stringify({ type: 'log', data: entry }));
}

async function updateStatus(deploymentId: string, status: DeploymentStatus, extra: Record<string, unknown> = {}) {
  await prisma.deployment.update({
    where: { id: deploymentId },
    data: { status, ...extra },
  });
  await redisPub.publish(`deployment-events:${deploymentId}`, JSON.stringify({ type: 'status', data: { status, ...extra } }));
}

async function allocateHostPort(): Promise<number> {
  const start = Number(process.env.DEPLOY_PORT_RANGE_START || 10000);
  const end = Number(process.env.DEPLOY_PORT_RANGE_END || 19999);
  const used = await prisma.deployment.findMany({
    where: { status: 'RUNNING', port: { not: null } },
    select: { port: true },
  });
  const usedSet = new Set(used.map((u) => u.port));
  for (let p = start; p <= end; p++) {
    if (!usedSet.has(p)) return p;
  }
  return start + Math.floor(Math.random() * 1000);
}

async function handleDeploymentJob(job: Job<{ deploymentId: string; projectId: string; userId: string; action: string }>) {
  const { deploymentId, action } = job.data;
  const startedAt = Date.now();
  const secrets: string[] = [];

  const deployment = await prisma.deployment.findUnique({
    where: { id: deploymentId },
    include: {
      project: { include: { repository: true } },
      configuration: true,
    },
  });

  if (!deployment) return;
  if (deployment.status === 'CANCELLED') return;

  if (action === 'DESTROY') {
    if (deployment.containerId) {
      await removeDockerContainer(deployment.containerId);
    }
    await prisma.infrastructureResource.deleteMany({ where: { deploymentId } });
    await updateStatus(deploymentId, 'CANCELLED', { finishedAt: new Date() });
    return;
  }

  try {
    // Decrypt environment variables snapshot
    let envVars: Array<{ key: string; value: string }> = [];
    if (deployment.configuration.envSnapshotEncrypted) {
      const snapshot = JSON.parse(decryptSecret(deployment.configuration.envSnapshotEncrypted)) as Array<{
        key: string;
        valueEncrypted: string;
      }>;
      envVars = snapshot.map((item) => {
        const val = decryptSecret(item.valueEncrypted);
        secrets.push(val);
        return { key: item.key, value: val };
      });
    }

    let imageTag = deployment.imageTag || `cloudpilot/${deployment.project.slug}:${deployment.id.slice(0, 10)}`;
    let imageDigest = deployment.imageDigest;
    let containerPort = deployment.configuration.port;

    if (action !== 'ROLLBACK') {
      // 1. Clone GitHub Repository
      await updateStatus(deploymentId, 'CLONING', { startedAt: new Date() });
      const workDir = path.join(WORKSPACES_DIR, deploymentId);
      fs.rmSync(workDir, { recursive: true, force: true });
      fs.mkdirSync(workDir, { recursive: true });

      const repoUrl = deployment.project.repository?.cloneUrl;
      if (!repoUrl) {
        throw new Error('No GitHub repository linked to this project.');
      }

      const ghAccount = await prisma.gitHubAccount.findUnique({ where: { userId: deployment.userId } });
      let authCloneUrl = repoUrl;
      if (ghAccount) {
        const ghToken = decryptSecret(ghAccount.accessTokenEncrypted);
        secrets.push(ghToken);
        authCloneUrl = repoUrl.replace('https://', `https://x-access-token:${ghToken}@`);
      }

      await emitLog(deploymentId, 'CLONE', `Cloning ${deployment.project.repository?.fullName} (branch: ${deployment.branch})...`, 'INFO', secrets);
      const cloneRes = await execSafe('git', ['clone', '--depth', '1', '--branch', deployment.branch, authCloneUrl, workDir], {
        secrets,
        onLine: (line, isErr) => emitLog(deploymentId, 'CLONE', line, isErr ? 'WARN' : 'INFO', secrets),
      });
      if (cloneRes.code !== 0) {
        throw new Error('Failed to clone repository from GitHub.');
      }

      const shaRes = await execSafe('git', ['rev-parse', 'HEAD'], { cwd: workDir });
      const commitSha = shaRes.stdout.trim();
      await prisma.deployment.update({ where: { id: deploymentId }, data: { commitSha } });

      // 2. Framework Detection & Dockerfile
      await updateStatus(deploymentId, 'BUILDING');
      const projectDir = path.join(workDir, deployment.project.rootDirectory || '.');
      const dockerfileFullPath = path.join(projectDir, deployment.configuration.dockerfilePath || 'Dockerfile');

      if (!fs.existsSync(dockerfileFullPath)) {
        const detected = detectLocalFramework(projectDir);
        await emitLog(deploymentId, 'BUILD', `No Dockerfile found. Detected framework: ${detected}. Generating Dockerfile...`, 'INFO', secrets);
        const generated =
          deployment.configuration.generatedDockerfile ||
          generateDockerfileForFramework(
            detected,
            containerPort,
            deployment.configuration.buildCommand,
            deployment.configuration.startCommand
          );
        fs.writeFileSync(dockerfileFullPath, generated, 'utf8');
        if (detected === 'REACT' || detected === 'STATIC') {
          containerPort = 80;
        }
      } else {
        await emitLog(deploymentId, 'BUILD', `Using existing ${deployment.configuration.dockerfilePath}`, 'INFO', secrets);
      }

      // 3. Build Docker Image
      await emitLog(deploymentId, 'BUILD', `Building Docker image ${imageTag}...`, 'INFO', secrets);
      imageDigest = await buildDockerImage({
        contextDir: projectDir,
        dockerfilePath: dockerfileFullPath,
        imageTag,
        secrets,
        onLine: (line, isErr) => emitLog(deploymentId, 'BUILD', line, isErr ? 'INFO' : 'INFO', secrets),
      });

      // Clean up cloned source directory
      fs.rmSync(workDir, { recursive: true, force: true });
    } else {
      await emitLog(deploymentId, 'ROLLBACK', `Reusing verified image ${imageTag} for rollback...`, 'INFO', secrets);
    }

    // 4. Deploy to Selected Provider
    if (deployment.provider === 'AWS_ECS') {
      await updateStatus(deploymentId, 'PUSHING_IMAGE');
      const cred = await prisma.cloudCredential.findFirst({
        where: { userId: deployment.userId, provider: 'AWS_ECS', isValid: true },
        orderBy: { lastValidatedAt: 'desc' },
      });
      if (!cred) {
        throw new Error('No validated AWS credentials found.');
      }
      const awsCreds = JSON.parse(decryptSecret(cred.encryptedCredentials)) as {
        accessKeyId: string;
        secretAccessKey: string;
        region: string;
      };
      secrets.push(awsCreds.accessKeyId, awsCreds.secretAccessKey);

      await updateStatus(deploymentId, 'PROVISIONING');
      const awsRes = await deployToAwsEcs({
        projectSlug: deployment.project.slug,
        deploymentId,
        localImageTag: imageTag,
        port: containerPort,
        cpu: deployment.configuration.cpu,
        memory: deployment.configuration.memory,
        credentials: awsCreds,
        onLine: (line, isErr) => emitLog(deploymentId, 'AWS', line, isErr ? 'WARN' : 'INFO', secrets),
      });

      await prisma.infrastructureResource.create({
        data: {
          projectId: deployment.projectId,
          deploymentId,
          provider: 'AWS_ECS',
          resourceType: 'ECS_FARGATE_SERVICE',
          resourceId: awsRes.ecrImageUri,
          name: `${deployment.project.slug}-ecs`,
          region: awsCreds.region,
          status: 'ACTIVE',
          metadata: awsRes.terraformMeta as any,
        },
      });

      const duration = Date.now() - startedAt;
      await updateStatus(deploymentId, 'RUNNING', {
        imageTag,
        imageDigest,
        url: awsRes.url,
        buildDurationMs: duration,
        finishedAt: new Date(),
      });
      await emitLog(deploymentId, 'COMPLETE', `AWS ECS deployment live at ${awsRes.url}`, 'SUCCESS', secrets);
    } else {
      // LOCAL_DOCKER
      await updateStatus(deploymentId, 'DEPLOYING');
      const hostPort = await allocateHostPort();
      const containerName = `cloudpilot-${deployment.project.slug}-${deploymentId.slice(0, 6)}`;

      await emitLog(deploymentId, 'DEPLOY', `Starting container ${containerName} on port ${hostPort}...`, 'INFO', secrets);
      const containerId = await runDockerContainer({
        containerName,
        imageTag,
        hostPort,
        containerPort,
        envVars,
        memoryMb: deployment.configuration.memory,
        onLine: (line, isErr) => emitLog(deploymentId, 'DEPLOY', line, isErr ? 'WARN' : 'INFO', secrets),
      });

      await emitLog(deploymentId, 'HEALTH', `Running health check on http://localhost:${hostPort}...`, 'INFO', secrets);
      const healthy = await checkContainerHealth(containerId, hostPort);
      if (!healthy) {
        throw new Error('Container failed health check after startup.');
      }

      await prisma.infrastructureResource.create({
        data: {
          projectId: deployment.projectId,
          deploymentId,
          provider: 'LOCAL_DOCKER',
          resourceType: 'DOCKER_CONTAINER',
          resourceId: containerId,
          name: containerName,
          region: 'local',
          status: 'ACTIVE',
          cpuUsage: 1.5,
          memoryUsage: 64.0,
        },
      });

      const url = `http://localhost:${hostPort}`;
      const duration = Date.now() - startedAt;
      await updateStatus(deploymentId, 'RUNNING', {
        imageTag,
        imageDigest,
        containerId,
        containerName,
        port: hostPort,
        url,
        buildDurationMs: duration,
        finishedAt: new Date(),
      });
      await emitLog(deploymentId, 'COMPLETE', `Deployment running at ${url} (${(duration / 1000).toFixed(1)}s)`, 'SUCCESS', secrets);
    }
  } catch (err) {
    const workDir = path.join(WORKSPACES_DIR, deploymentId);
    fs.rmSync(workDir, { recursive: true, force: true });
    const msg = err instanceof Error ? err.message : 'Deployment failed';
    await emitLog(deploymentId, 'ERROR', msg, 'ERROR', secrets);
    await updateStatus(deploymentId, 'FAILED', {
      errorMessage: redactSecrets(msg, secrets),
      buildDurationMs: Date.now() - startedAt,
      finishedAt: new Date(),
    });
  }
}

const worker = new Worker('cloudpilot-deployments', handleDeploymentJob, {
  connection: redisConnection,
  concurrency: 2,
});

worker.on('ready', () => {
  console.log('[CloudPilot Worker] Ready and listening for deployment jobs');
});

worker.on('failed', (job, err) => {
  console.error(`[CloudPilot Worker] Job ${job?.id} failed:`, err.message);
});
