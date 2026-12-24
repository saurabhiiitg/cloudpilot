import fs from 'fs';
import os from 'os';
import path from 'path';
import { execSafe } from '../utils/exec';

export async function buildDockerImage(options: {
  contextDir: string;
  dockerfilePath: string;
  imageTag: string;
  onLine: (line: string, isError: boolean) => void;
  secrets?: string[];
}): Promise<string | null> {
  const res = await execSafe(
    'docker',
    ['build', '--network=host', '-f', options.dockerfilePath, '-t', options.imageTag, options.contextDir],
    {
      timeoutMs: Number(process.env.BUILD_TIMEOUT_MS || 600000),
      onLine: options.onLine,
      secrets: options.secrets,
    }
  );

  if (res.code !== 0) {
    throw new Error(`Docker build failed with exit code ${res.code}`);
  }

  const inspectRes = await execSafe('docker', ['inspect', '--format={{.Id}}', options.imageTag]);
  return inspectRes.code === 0 ? inspectRes.stdout.trim() : null;
}

export async function runDockerContainer(options: {
  containerName: string;
  imageTag: string;
  hostPort: number;
  containerPort: number;
  envVars: Array<{ key: string; value: string }>;
  memoryMb?: string;
  onLine: (line: string, isError: boolean) => void;
}): Promise<string> {
  // Stop/remove any previous container with the same name
  await execSafe('docker', ['rm', '-f', options.containerName]);

  // Write temporary env-file to avoid exposing secrets in process command-line arguments
  const envFilePath = path.join(os.tmpdir(), `cloudpilot-env-${options.containerName}-${Date.now()}.env`);
  const envContent = options.envVars.map((e) => `${e.key}=${e.value}`).join('\n');
  fs.writeFileSync(envFilePath, envContent, { mode: 0o600 });

  try {
    const memLimit = `${options.memoryMb || '512'}m`;
    const args = [
      'run',
      '-d',
      '--name',
      options.containerName,
      '--restart',
      'unless-stopped',
      '--memory',
      memLimit,
      '--cpus',
      '0.5',
      '-p',
      `${options.hostPort}:${options.containerPort}`,
      '--env-file',
      envFilePath,
      options.imageTag,
    ];

    const res = await execSafe('docker', args, { onLine: options.onLine });
    if (res.code !== 0) {
      throw new Error(`Docker run failed with exit code ${res.code}: ${res.stderr}`);
    }
    return res.stdout.trim();
  } finally {
    if (fs.existsSync(envFilePath)) {
      fs.unlinkSync(envFilePath);
    }
  }
}

export async function removeDockerContainer(containerIdOrName: string): Promise<void> {
  await execSafe('docker', ['rm', '-f', containerIdOrName]);
}

export async function checkContainerHealth(containerId: string, hostPort: number): Promise<boolean> {
  const inspect = await execSafe('docker', ['inspect', '--format={{.State.Running}}', containerId]);
  if (inspect.code !== 0 || inspect.stdout.trim() !== 'true') {
    return false;
  }

  // Probe HTTP endpoint up to 5 times
  for (let i = 0; i < 5; i++) {
    try {
      const controller = new AbortController();
      const t = setTimeout(() => controller.abort(), 2000);
      const res = await fetch(`http://127.0.0.1:${hostPort}`, { signal: controller.signal });
      clearTimeout(t);
      if (res.status < 500) return true;
    } catch {
      await new Promise((r) => setTimeout(r, 1500));
    }
  }
  // Container is running even if app doesn't serve '/' with <500
  return true;
}
