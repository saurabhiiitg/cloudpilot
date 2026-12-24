import { CloudProviderType, EnvironmentType } from '@prisma/client';
import { prisma } from '../../config/database';
import { encryptSecret } from '../../utils/crypto';
import { AppError } from '../../utils/errors';
import { deploymentQueue } from '../queues/deployment.queue';

export async function listDeployments(userId: string, projectId?: string) {
  return prisma.deployment.findMany({
    where: {
      userId,
      ...(projectId ? { projectId } : {}),
    },
    include: {
      project: {
        select: { id: true, name: true, slug: true, framework: true },
      },
      configuration: {
        select: { id: true, version: true, port: true, cpu: true, memory: true, region: true },
      },
    },
    orderBy: { createdAt: 'desc' },
    take: 50,
  });
}

export async function getDeploymentById(userId: string, deploymentId: string) {
  const deployment = await prisma.deployment.findFirst({
    where: { id: deploymentId, userId },
    include: {
      project: {
        include: { repository: true },
      },
      configuration: true,
      resources: true,
      logs: {
        orderBy: { timestamp: 'asc' },
        take: 1000,
      },
    },
  });

  if (!deployment) {
    throw new AppError('Deployment not found', 404, 'DEPLOYMENT_NOT_FOUND');
  }
  return deployment;
}

export async function triggerDeploymentForProject(input: {
  projectId: string;
  userId: string;
  branch?: string;
  environment?: EnvironmentType;
  provider?: CloudProviderType;
  buildCommand?: string | null;
  startCommand?: string | null;
  dockerfilePath?: string;
  generatedDockerfile?: string | null;
  port?: number;
  cpu?: string;
  memory?: string;
  region?: string;
  commitSha?: string;
  commitMessage?: string;
  commitAuthor?: string;
}) {
  const project = await prisma.project.findFirst({
    where: { id: input.projectId, userId: input.userId },
    include: { repository: true },
  });

  if (!project) {
    throw new AppError('Project not found', 404, 'PROJECT_NOT_FOUND');
  }

  const provider = input.provider ?? project.defaultProvider;
  if (provider === 'AZURE_CONTAINER_APPS' || provider === 'GCP_CLOUD_RUN') {
    throw new AppError(
      `${provider} adapter is defined as an architecture contract and is not yet implemented for live deployments.`,
      501,
      'PROVIDER_NOT_IMPLEMENTED'
    );
  }

  if (provider === 'AWS_ECS') {
    const awsCred = await prisma.cloudCredential.findFirst({
      where: { userId: input.userId, provider: 'AWS_ECS', isValid: true },
    });
    if (!awsCred) {
      throw new AppError(
        'Valid AWS credentials are required for AWS ECS deployments. Please configure and validate AWS credentials in Cloud Providers.',
        400,
        'AWS_CREDENTIALS_REQUIRED'
      );
    }
  }

  const environment = input.environment ?? 'PRODUCTION';
  const branch = input.branch ?? project.defaultBranch;

  // Snapshot encrypted environment variables for versioned configuration
  const envVars = await prisma.environmentVariable.findMany({
    where: { projectId: project.id, environment },
  });
  const envSnapshotEncrypted = encryptSecret(
    JSON.stringify(envVars.map((v) => ({ key: v.key, valueEncrypted: v.valueEncrypted })))
  );

  const lastConfig = await prisma.deploymentConfiguration.findFirst({
    where: { projectId: project.id },
    orderBy: { version: 'desc' },
  });
  const nextVersion = (lastConfig?.version ?? 0) + 1;

  const configuration = await prisma.deploymentConfiguration.create({
    data: {
      projectId: project.id,
      version: nextVersion,
      environment,
      provider,
      branch,
      commitSha: input.commitSha ?? null,
      buildCommand: input.buildCommand !== undefined ? input.buildCommand : project.buildCommand,
      startCommand: input.startCommand !== undefined ? input.startCommand : project.startCommand,
      dockerfilePath: input.dockerfilePath ?? project.dockerfilePath,
      generatedDockerfile: input.generatedDockerfile ?? null,
      port: input.port ?? project.port,
      cpu: input.cpu ?? '256',
      memory: input.memory ?? '512',
      region: input.region ?? (provider === 'LOCAL_DOCKER' ? 'local' : 'us-east-1'),
      envSnapshotEncrypted,
    },
  });

  const deployment = await prisma.deployment.create({
    data: {
      projectId: project.id,
      userId: input.userId,
      configurationId: configuration.id,
      provider,
      environment,
      status: 'QUEUED',
      branch,
      commitSha: input.commitSha ?? null,
      commitMessage: input.commitMessage ?? null,
      commitAuthor: input.commitAuthor ?? null,
    },
    include: {
      project: { select: { id: true, name: true, slug: true } },
      configuration: true,
    },
  });

  await prisma.deploymentLog.create({
    data: {
      deploymentId: deployment.id,
      level: 'INFO',
      stage: 'QUEUE',
      message: `Deployment queued for ${project.name} (${branch}) on ${provider}`,
    },
  });

  await deploymentQueue.add('deploy', {
    deploymentId: deployment.id,
    projectId: project.id,
    userId: input.userId,
    action: 'DEPLOY',
  });

  return deployment;
}

export async function retryDeployment(userId: string, deploymentId: string) {
  const prev = await prisma.deployment.findFirst({
    where: { id: deploymentId, userId },
    include: { configuration: true },
  });
  if (!prev) {
    throw new AppError('Deployment not found', 404, 'DEPLOYMENT_NOT_FOUND');
  }

  return triggerDeploymentForProject({
    projectId: prev.projectId,
    userId,
    branch: prev.branch,
    environment: prev.environment,
    provider: prev.provider,
    buildCommand: prev.configuration.buildCommand,
    startCommand: prev.configuration.startCommand,
    dockerfilePath: prev.configuration.dockerfilePath,
    generatedDockerfile: prev.configuration.generatedDockerfile,
    port: prev.configuration.port,
    cpu: prev.configuration.cpu,
    memory: prev.configuration.memory,
    region: prev.configuration.region,
    commitSha: prev.commitSha ?? undefined,
    commitMessage: prev.commitMessage ?? undefined,
  });
}

export async function cancelDeployment(userId: string, deploymentId: string) {
  const deployment = await prisma.deployment.findFirst({
    where: { id: deploymentId, userId },
  });
  if (!deployment) {
    throw new AppError('Deployment not found', 404, 'DEPLOYMENT_NOT_FOUND');
  }

  if (['RUNNING', 'FAILED', 'CANCELLED'].includes(deployment.status)) {
    throw new AppError(`Cannot cancel deployment in ${deployment.status} state`, 400, 'INVALID_STATE');
  }

  const updated = await prisma.deployment.update({
    where: { id: deployment.id },
    data: {
      status: 'CANCELLED',
      finishedAt: new Date(),
    },
  });

  await prisma.deploymentLog.create({
    data: {
      deploymentId: deployment.id,
      level: 'WARN',
      stage: 'CANCEL',
      message: 'Deployment cancelled by user.',
    },
  });

  return updated;
}

export async function rollbackDeployment(userId: string, targetDeploymentId: string) {
  const target = await prisma.deployment.findFirst({
    where: { id: targetDeploymentId, userId },
    include: { configuration: true, project: true },
  });
  if (!target) {
    throw new AppError('Target deployment not found', 404, 'DEPLOYMENT_NOT_FOUND');
  }

  if (!target.imageTag) {
    throw new AppError(
      'Target deployment has no recorded Docker image tag/digest to roll back to.',
      400,
      'NO_IMAGE_FOR_ROLLBACK'
    );
  }

  const rollback = await prisma.deployment.create({
    data: {
      projectId: target.projectId,
      userId,
      configurationId: target.configurationId,
      provider: target.provider,
      environment: target.environment,
      status: 'QUEUED',
      branch: target.branch,
      commitSha: target.commitSha,
      commitMessage: `Rollback to v${target.configuration.version} (${target.commitSha?.slice(0, 7) || target.imageTag})`,
      imageTag: target.imageTag,
      imageDigest: target.imageDigest,
      isRollback: true,
      rolledBackFromId: target.id,
    },
    include: {
      project: { select: { id: true, name: true, slug: true } },
      configuration: true,
    },
  });

  await prisma.deploymentLog.create({
    data: {
      deploymentId: rollback.id,
      level: 'INFO',
      stage: 'ROLLBACK',
      message: `Queued rollback to deployment ${target.id} (image: ${target.imageTag}, config v${target.configuration.version})`,
    },
  });

  await deploymentQueue.add('rollback', {
    deploymentId: rollback.id,
    projectId: target.projectId,
    userId,
    action: 'ROLLBACK',
  });

  return rollback;
}
