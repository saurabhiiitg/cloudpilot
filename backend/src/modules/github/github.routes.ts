import { Router, Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { prisma } from '../../config/database';
import { env } from '../../config/env';
import { requireAuth } from '../../middleware/auth.middleware';
import { signToken } from '../auth/auth.service';
import {
  detectRepoFramework,
  exchangeGitHubCode,
  getGitHubOAuthUrl,
  linkOrLoginWithGitHub,
  listRepoBranches,
  listUserGitHubRepos,
  verifyGitHubWebhookSignature,
} from './github.service';
import { triggerDeploymentForProject } from '../deployments/deployments.service';

const router = Router();

router.get('/status', requireAuth, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const account = await prisma.gitHubAccount.findUnique({
      where: { userId: req.user!.id },
      select: { id: true, username: true, avatarUrl: true, email: true, createdAt: true },
    });
    res.json({
      connected: Boolean(account),
      oauthConfigured: Boolean(env.GITHUB_CLIENT_ID && env.GITHUB_CLIENT_SECRET),
      account,
    });
  } catch (err) {
    next(err);
  }
});

router.get('/authorize', (req: Request, res: Response, next: NextFunction) => {
  try {
    const authHeader = req.headers.authorization;
    const cookieToken = req.cookies?.cloudpilot_token as string | undefined;
    const queryToken = req.query.token as string | undefined;
    const token = authHeader?.startsWith('Bearer ') ? authHeader.slice(7) : cookieToken || queryToken;

    let userId: string | undefined;
    if (token) {
      try {
        const decoded = jwt.verify(token, env.JWT_SECRET) as { userId: string };
        userId = decoded.userId;
      } catch {
        // Ignore invalid token for fresh OAuth login
      }
    }

    const state = jwt.sign({ userId, ts: Date.now() }, env.JWT_SECRET, { expiresIn: '10m' });
    const url = getGitHubOAuthUrl(state);
    res.json({ url });
  } catch (err) {
    next(err);
  }
});

router.get('/callback', async (req: Request, res: Response) => {
  try {
    const code = req.query.code as string | undefined;
    const state = req.query.state as string | undefined;
    if (!code || !state) {
      res.redirect(`${env.FRONTEND_URL}/login?error=missing_oauth_params`);
      return;
    }

    const decodedState = jwt.verify(state, env.JWT_SECRET) as { userId?: string };
    const accessToken = await exchangeGitHubCode(code);
    const result = await linkOrLoginWithGitHub(accessToken, decodedState.userId);

    if (!decodedState.userId && result.email) {
      const token = signToken(result.userId, result.email);
      res.cookie('cloudpilot_token', token, {
        httpOnly: true,
        sameSite: 'lax',
        secure: process.env.NODE_ENV === 'production',
        maxAge: 7 * 24 * 60 * 60 * 1000,
      });
      res.redirect(`${env.FRONTEND_URL}/auth/callback?token=${encodeURIComponent(token)}`);
      return;
    }

    res.redirect(`${env.FRONTEND_URL}/settings?github=connected`);
  } catch (err) {
    console.error('[GitHubCallbackError]', err);
    res.redirect(`${env.FRONTEND_URL}/settings?github=error`);
  }
});

router.delete('/disconnect', requireAuth, async (req: Request, res: Response, next: NextFunction) => {
  try {
    await prisma.gitHubAccount.deleteMany({ where: { userId: req.user!.id } });
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
});

router.get('/repos', requireAuth, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const repos = await listUserGitHubRepos(req.user!.id);
    res.json({ repos });
  } catch (err) {
    next(err);
  }
});

router.get('/repos/:owner/:repo/branches', requireAuth, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const branches = await listRepoBranches(req.user!.id, String(req.params.owner), String(req.params.repo));
    res.json({ branches });
  } catch (err) {
    next(err);
  }
});

router.get('/repos/:owner/:repo/detect', requireAuth, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const branch = (req.query.branch as string) || 'main';
    const detection = await detectRepoFramework(req.user!.id, String(req.params.owner), String(req.params.repo), branch);
    res.json(detection);
  } catch (err) {
    next(err);
  }
});

router.post('/webhook', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const signature = req.headers['x-hub-signature-256'] as string | undefined;
    const rawBody = JSON.stringify(req.body);
    const valid = verifyGitHubWebhookSignature(rawBody, signature, env.GITHUB_WEBHOOK_SECRET);

    if (!valid) {
      res.status(401).json({ error: 'Invalid webhook signature' });
      return;
    }

    const event = req.headers['x-github-event'] as string;
    if (event !== 'push') {
      res.json({ ignored: true, event });
      return;
    }

    const ref = req.body?.ref as string | undefined;
    const repoFullName = req.body?.repository?.full_name as string | undefined;
    const commitSha = req.body?.after as string | undefined;
    const commitMessage = req.body?.head_commit?.message as string | undefined;
    const commitAuthor = req.body?.head_commit?.author?.name as string | undefined;

    if (!ref || !repoFullName) {
      res.status(400).json({ error: 'Missing ref or repository.full_name' });
      return;
    }

    const branch = ref.replace('refs/heads/', '');
    const matchingProjects = await prisma.project.findMany({
      where: {
        autoDeploy: true,
        defaultBranch: branch,
        repository: { fullName: repoFullName },
      },
    });

    const triggeredIds: string[] = [];
    for (const project of matchingProjects) {
      const deployment = await triggerDeploymentForProject({
        projectId: project.id,
        userId: project.userId,
        branch,
        commitSha,
        commitMessage,
        commitAuthor,
        provider: project.defaultProvider,
        environment: 'PRODUCTION',
      });
      triggeredIds.push(deployment.id);
    }

    res.json({ received: true, triggeredDeployments: triggeredIds });
  } catch (err) {
    next(err);
  }
});

export default router;
