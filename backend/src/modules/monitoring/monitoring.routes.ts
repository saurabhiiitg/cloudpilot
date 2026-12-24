import { Router, Request, Response, NextFunction } from 'express';
import { prisma } from '../../config/database';
import { requireAuth } from '../../middleware/auth.middleware';
import { AppError } from '../../utils/errors';
import { deploymentQueue } from '../queues/deployment.queue';

const router = Router();
router.use(requireAuth);

router.get('/overview', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const userId = req.user!.id;

    const [
      totalProjects,
      deployments,
      runningContainers,
      validCloudCredentials,
      recentDeployments,
    ] = await Promise.all([
      prisma.project.count({ where: { userId } }),
      prisma.deployment.findMany({
        where: { userId },
        select: { id: true, status: true, createdAt: true, buildDurationMs: true, provider: true },
        orderBy: { createdAt: 'desc' },
        take: 200,
      }),
      prisma.deployment.count({ where: { userId, status: 'RUNNING' } }),
      prisma.cloudCredential.count({ where: { userId, isValid: true } }),
      prisma.deployment.findMany({
        where: { userId },
        include: {
          project: { select: { id: true, name: true, slug: true, framework: true } },
        },
        orderBy: { createdAt: 'desc' },
        take: 8,
      }),
    ]);

    const activeDeployments = deployments.filter((d) =>
      ['QUEUED', 'CLONING', 'BUILDING', 'PUSHING_IMAGE', 'PROVISIONING', 'DEPLOYING'].includes(d.status)
    ).length;
    const failedDeployments = deployments.filter((d) => d.status === 'FAILED').length;
    const completedDeployments = deployments.filter((d) => ['RUNNING', 'FAILED'].includes(d.status));
    const successCount = deployments.filter((d) => d.status === 'RUNNING').length;
    const successRate =
      completedDeployments.length > 0 ? Math.round((successCount / completedDeployments.length) * 100) : 0;

    // 14-day deployment analytics series from actual database timestamps
    const daysMap = new Map<string, { date: string; successful: number; failed: number; total: number }>();
    for (let i = 13; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const key = d.toISOString().slice(0, 10);
      daysMap.set(key, {
        date: d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
        successful: 0,
        failed: 0,
        total: 0,
      });
    }

    for (const dep of deployments) {
      const key = dep.createdAt.toISOString().slice(0, 10);
      const bucket = daysMap.get(key);
      if (bucket) {
        bucket.total += 1;
        if (dep.status === 'RUNNING') bucket.successful += 1;
        if (dep.status === 'FAILED') bucket.failed += 1;
      }
    }

    res.json({
      metrics: {
        totalProjects,
        activeDeployments,
        failedDeployments,
        runningContainers,
        connectedProviders: 1 + validCloudCredentials, // Local Docker is always available + validated cloud credentials
        successRate,
      },
      analytics: Array.from(daysMap.values()),
      recentDeployments,
    });
  } catch (err) {
    next(err);
  }
});

router.get('/infrastructure', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const resources = await prisma.infrastructureResource.findMany({
      where: {
        project: { userId: req.user!.id },
      },
      include: {
        project: { select: { id: true, name: true, slug: true } },
        deployment: {
          select: { id: true, status: true, url: true, branch: true, commitSha: true, port: true },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    res.json({ resources });
  } catch (err) {
    next(err);
  }
});

router.delete('/infrastructure/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const resource = await prisma.infrastructureResource.findUnique({
      where: { id: String(req.params.id) },
      include: { project: true, deployment: true },
    });

    if (!resource || resource.project.userId !== req.user!.id) {
      throw new AppError('Infrastructure resource not found', 404, 'NOT_FOUND');
    }

    if (resource.deploymentId) {
      await deploymentQueue.add('destroy', {
        deploymentId: resource.deploymentId,
        projectId: resource.projectId,
        userId: req.user!.id,
        action: 'DESTROY',
      });
    }

    await prisma.infrastructureResource.update({
      where: { id: resource.id },
      data: { status: 'TERMINATING' },
    });

    res.json({ queuedDestroy: true, resourceId: resource.id });
  } catch (err) {
    next(err);
  }
});

export default router;
