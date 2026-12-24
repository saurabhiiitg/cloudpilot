import { Router, Request, Response, NextFunction } from 'express';
import { requireAuth } from '../../middleware/auth.middleware';
import { validateBody } from '../../middleware/validate.middleware';
import { createDeploymentSchema } from './deployments.schema';
import {
  cancelDeployment,
  getDeploymentById,
  listDeployments,
  retryDeployment,
  rollbackDeployment,
  triggerDeploymentForProject,
} from './deployments.service';

const router = Router();
router.use(requireAuth);

router.get('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const projectId = req.query.projectId as string | undefined;
    const deployments = await listDeployments(req.user!.id, projectId);
    res.json({ deployments });
  } catch (err) {
    next(err);
  }
});

router.post('/', validateBody(createDeploymentSchema), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const deployment = await triggerDeploymentForProject({
      ...req.body,
      userId: req.user!.id,
    });
    res.status(201).json({ deployment });
  } catch (err) {
    next(err);
  }
});

router.get('/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const deployment = await getDeploymentById(req.user!.id, String(req.params.id));
    res.json({ deployment });
  } catch (err) {
    next(err);
  }
});

router.post('/:id/retry', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const deployment = await retryDeployment(req.user!.id, String(req.params.id));
    res.status(201).json({ deployment });
  } catch (err) {
    next(err);
  }
});

router.post('/:id/cancel', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const deployment = await cancelDeployment(req.user!.id, String(req.params.id));
    res.json({ deployment });
  } catch (err) {
    next(err);
  }
});

router.post('/:id/rollback', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const deployment = await rollbackDeployment(req.user!.id, String(req.params.id));
    res.status(201).json({ deployment });
  } catch (err) {
    next(err);
  }
});

export default router;
