import crypto from 'crypto';
import { FrameworkType } from '@prisma/client';
import { prisma } from '../../config/database';
import { env } from '../../config/env';
import { decryptSecret, encryptSecret } from '../../utils/crypto';
import { AppError } from '../../utils/errors';

export interface GitHubRepoItem {
  id: number;
  name: string;
  full_name: string;
  owner: { login: string; avatar_url: string };
  private: boolean;
  default_branch: string;
  clone_url: string;
  html_url: string;
  description: string | null;
  language: string | null;
  updated_at: string;
}

export function getGitHubOAuthUrl(state: string): string {
  if (!env.GITHUB_CLIENT_ID) {
    throw new AppError('GITHUB_CLIENT_ID is not configured on the server', 503, 'GITHUB_NOT_CONFIGURED');
  }
  const params = new URLSearchParams({
    client_id: env.GITHUB_CLIENT_ID,
    redirect_uri: env.GITHUB_CALLBACK_URL,
    scope: 'read:user user:email repo admin:repo_hook',
    state,
  });
  return `https://github.com/login/oauth/authorize?${params.toString()}`;
}

export async function exchangeGitHubCode(code: string): Promise<string> {
  const response = await fetch('https://github.com/login/oauth/access_token', {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      client_id: env.GITHUB_CLIENT_ID,
      client_secret: env.GITHUB_CLIENT_SECRET,
      code,
      redirect_uri: env.GITHUB_CALLBACK_URL,
    }),
  });

  const data = (await response.json()) as { access_token?: string; error?: string; error_description?: string };
  if (!data.access_token) {
    throw new AppError(data.error_description || 'Failed to exchange GitHub OAuth code', 400, 'GITHUB_OAUTH_FAILED');
  }
  return data.access_token;
}

export async function fetchGitHubProfile(accessToken: string) {
  const res = await fetch('https://api.github.com/user', {
    headers: {
      Authorization: `Bearer ${accessToken}`,
      Accept: 'application/vnd.github+json',
      'User-Agent': 'CloudPilot-App',
    },
  });
  if (!res.ok) {
    throw new AppError('Failed to fetch GitHub user profile', 400, 'GITHUB_API_ERROR');
  }
  const profile = (await res.json()) as {
    id: number;
    login: string;
    name: string | null;
    email: string | null;
    avatar_url: string;
  };

  let email = profile.email;
  if (!email) {
    const emailRes = await fetch('https://api.github.com/user/emails', {
      headers: {
        Authorization: `Bearer ${accessToken}`,
        Accept: 'application/vnd.github+json',
        'User-Agent': 'CloudPilot-App',
      },
    });
    if (emailRes.ok) {
      const emails = (await emailRes.json()) as Array<{ email: string; primary: boolean; verified: boolean }>;
      const primary = emails.find((e) => e.primary && e.verified) || emails[0];
      if (primary) email = primary.email;
    }
  }

  return { ...profile, email };
}

export async function getUserGitHubToken(userId: string): Promise<string> {
  const account = await prisma.gitHubAccount.findUnique({ where: { userId } });
  if (!account) {
    throw new AppError('GitHub account is not connected. Connect GitHub in Settings or Repositories.', 400, 'GITHUB_NOT_CONNECTED');
  }
  return decryptSecret(account.accessTokenEncrypted);
}

export async function listUserGitHubRepos(userId: string): Promise<GitHubRepoItem[]> {
  const token = await getUserGitHubToken(userId);
  const res = await fetch('https://api.github.com/user/repos?sort=updated&per_page=100&affiliation=owner,collaborator,organization_member', {
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/vnd.github+json',
      'User-Agent': 'CloudPilot-App',
    },
  });
  if (!res.ok) {
    throw new AppError('Failed to fetch GitHub repositories', 502, 'GITHUB_API_ERROR');
  }
  return (await res.json()) as GitHubRepoItem[];
}

export async function listRepoBranches(userId: string, owner: string, repo: string) {
  const token = await getUserGitHubToken(userId);
  const res = await fetch(`https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/branches?per_page=100`, {
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/vnd.github+json',
      'User-Agent': 'CloudPilot-App',
    },
  });
  if (!res.ok) {
    throw new AppError('Failed to fetch repository branches', 502, 'GITHUB_API_ERROR');
  }
  return (await res.json()) as Array<{ name: string; commit: { sha: string } }>;
}

export async function detectRepoFramework(
  userId: string,
  owner: string,
  repo: string,
  branch = 'main'
): Promise<{
  framework: FrameworkType;
  hasDockerfile: boolean;
  buildCommand: string | null;
  startCommand: string | null;
  port: number;
}> {
  const token = await getUserGitHubToken(userId);
  const res = await fetch(
    `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contents?ref=${encodeURIComponent(branch)}`,
    {
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/vnd.github+json',
        'User-Agent': 'CloudPilot-App',
      },
    }
  );

  if (!res.ok) {
    return { framework: 'UNKNOWN', hasDockerfile: false, buildCommand: null, startCommand: null, port: 3000 };
  }

  const files = (await res.json()) as Array<{ name: string; type: string }>;
  const fileNames = new Set(files.map((f) => f.name.toLowerCase()));
  const hasDockerfile = fileNames.has('dockerfile');

  if (fileNames.has('package.json')) {
    const pkgRes = await fetch(
      `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contents/package.json?ref=${encodeURIComponent(branch)}`,
      {
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: 'application/vnd.github.raw+json',
          'User-Agent': 'CloudPilot-App',
        },
      }
    );
    if (pkgRes.ok) {
      try {
        const pkg = (await pkgRes.json()) as {
          dependencies?: Record<string, string>;
          devDependencies?: Record<string, string>;
          scripts?: Record<string, string>;
        };
        const deps = { ...pkg.dependencies, ...pkg.devDependencies };
        if (deps['next']) {
          return {
            framework: 'NEXTJS',
            hasDockerfile,
            buildCommand: 'npm run build',
            startCommand: 'npm start',
            port: 3000,
          };
        }
        if (deps['react'] || deps['vite']) {
          return {
            framework: 'REACT',
            hasDockerfile,
            buildCommand: 'npm run build',
            startCommand: 'npx serve -s dist -l 3000',
            port: 3000,
          };
        }
        return {
          framework: 'NODEJS',
          hasDockerfile,
          buildCommand: pkg.scripts?.build ? 'npm run build' : null,
          startCommand: pkg.scripts?.start ? 'npm start' : 'node index.js',
          port: 3000,
        };
      } catch {
        // Fallback to Node.js
      }
    }
    return { framework: 'NODEJS', hasDockerfile, buildCommand: null, startCommand: 'npm start', port: 3000 };
  }

  if (fileNames.has('requirements.txt') || fileNames.has('pyproject.toml') || fileNames.has('app.py')) {
    return {
      framework: 'PYTHON',
      hasDockerfile,
      buildCommand: 'pip install -r requirements.txt',
      startCommand: 'python app.py',
      port: 8000,
    };
  }

  if (fileNames.has('index.html')) {
    return {
      framework: 'STATIC',
      hasDockerfile,
      buildCommand: null,
      startCommand: null,
      port: 80,
    };
  }

  if (hasDockerfile) {
    return {
      framework: 'DOCKERFILE',
      hasDockerfile: true,
      buildCommand: null,
      startCommand: null,
      port: 3000,
    };
  }

  return { framework: 'UNKNOWN', hasDockerfile: false, buildCommand: null, startCommand: null, port: 3000 };
}

export function verifyGitHubWebhookSignature(payloadBody: string, signatureHeader: string | undefined, secret: string): boolean {
  if (!signatureHeader || !signatureHeader.startsWith('sha256=')) {
    return false;
  }
  const hmac = crypto.createHmac('sha256', secret);
  const digest = 'sha256=' + hmac.update(payloadBody).digest('hex');
  try {
    return crypto.timingSafeEqual(Buffer.from(digest), Buffer.from(signatureHeader));
  } catch {
    return false;
  }
}

export async function linkOrLoginWithGitHub(accessToken: string, existingUserId?: string) {
  const profile = await fetchGitHubProfile(accessToken);
  const encryptedToken = encryptSecret(accessToken);

  if (existingUserId) {
    await prisma.gitHubAccount.upsert({
      where: { userId: existingUserId },
      update: {
        githubId: String(profile.id),
        username: profile.login,
        email: profile.email,
        avatarUrl: profile.avatar_url,
        accessTokenEncrypted: encryptedToken,
      },
      create: {
        userId: existingUserId,
        githubId: String(profile.id),
        username: profile.login,
        email: profile.email,
        avatarUrl: profile.avatar_url,
        accessTokenEncrypted: encryptedToken,
      },
    });
    return { userId: existingUserId, username: profile.login };
  }

  // OAuth Login/Register flow
  const existingGh = await prisma.gitHubAccount.findUnique({
    where: { githubId: String(profile.id) },
    include: { user: true },
  });

  if (existingGh) {
    await prisma.gitHubAccount.update({
      where: { id: existingGh.id },
      data: { accessTokenEncrypted: encryptedToken, avatarUrl: profile.avatar_url },
    });
    return { userId: existingGh.userId, email: existingGh.user.email, username: profile.login };
  }

  const email = profile.email || `${profile.login}@users.noreply.github.com`;
  let user = await prisma.user.findUnique({ where: { email } });
  if (!user) {
    user = await prisma.user.create({
      data: {
        email,
        name: profile.name || profile.login,
        avatarUrl: profile.avatar_url,
      },
    });
  }

  await prisma.gitHubAccount.create({
    data: {
      userId: user.id,
      githubId: String(profile.id),
      username: profile.login,
      email: profile.email,
      avatarUrl: profile.avatar_url,
      accessTokenEncrypted: encryptedToken,
    },
  });

  return { userId: user.id, email: user.email, username: profile.login };
}
