import { Router, Request, Response, NextFunction } from 'express';
import { requireAuth } from '../../middleware/auth.middleware';
import { validateBody } from '../../middleware/validate.middleware';
import { createProjectSchema, updateProjectSchema } from './projects.schema';
import { createProject, deleteProject, getProjectById, listProjects, updateProject } from './projects.service';

const router = Router();
router.use(requireAuth);

router.get('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const projects = await listProjects(req.user!.id);
    res.json({ projects });
  } catch (err) {
    next(err);
  }
});

router.post('/', validateBody(createProjectSchema), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const project = await createProject(req.user!.id, req.body);
    res.status(201).json({ project });
  } catch (err) {
    next(err);
  }
});

router.get('/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const project = await getProjectById(req.user!.id, String(req.params.id));
    res.json({ project });
  } catch (err) {
    next(err);
  }
});

router.patch('/:id', validateBody(updateProjectSchema), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const project = await updateProject(req.user!.id, String(req.params.id), req.body);
    res.json({ project });
  } catch (err) {
    next(err);
  }
});

router.delete('/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const result = await deleteProject(req.user!.id, String(req.params.id));
    res.json(result);
  } catch (err) {
    next(err);
  }
});

export default router;
