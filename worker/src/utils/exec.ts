import { spawn } from 'child_process';

export interface ExecResult {
  code: number;
  stdout: string;
  stderr: string;
}

export function redactSecrets(message: string, secrets: string[] = []): string {
  let sanitized = message;
  for (const s of secrets) {
    if (s && s.length >= 4) {
      sanitized = sanitized.split(s).join('***REDACTED***');
    }
  }
  return sanitized
    .replace(/(https?:\/\/)([^:@\s]+):([^@\s]+)@/gi, '$1***:***@')
    .replace(/(ghp_|gho_|ghu_|ghs_|ghr_)[A-Za-z0-9_]+/g, '***GITHUB_TOKEN***')
    .replace(/(AKIA|ASIA)[A-Z0-9]{16}/g, '***AWS_ACCESS_KEY***');
}

/**
 * Safely executes a binary with explicit argument array (shell: false) to prevent command injection.
 */
export function execSafe(
  command: string,
  args: string[],
  options: {
    cwd?: string;
    env?: NodeJS.ProcessEnv;
    timeoutMs?: number;
    onLine?: (line: string, isError: boolean) => void;
    secrets?: string[];
  } = {}
): Promise<ExecResult> {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      cwd: options.cwd,
      env: { ...process.env, ...options.env },
      shell: false,
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    let stdout = '';
    let stderr = '';
    let timedOut = false;

    const timer = options.timeoutMs
      ? setTimeout(() => {
          timedOut = true;
          child.kill('SIGKILL');
        }, options.timeoutMs)
      : null;

    const handleChunk = (chunk: Buffer, isError: boolean) => {
      const text = chunk.toString('utf8');
      if (isError) stderr += text;
      else stdout += text;

      if (options.onLine) {
        const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
        for (const line of lines) {
          options.onLine(redactSecrets(line, options.secrets), isError);
        }
      }
    };

    child.stdout.on('data', (d) => handleChunk(d, false));
    child.stderr.on('data', (d) => handleChunk(d, true));

    child.on('error', (err) => {
      if (timer) clearTimeout(timer);
      reject(err);
    });

    child.on('close', (code) => {
      if (timer) clearTimeout(timer);
      if (timedOut) {
        reject(new Error(`Command "${command}" timed out after ${options.timeoutMs}ms`));
        return;
      }
      resolve({ code: code ?? 1, stdout, stderr });
    });
  });
}
