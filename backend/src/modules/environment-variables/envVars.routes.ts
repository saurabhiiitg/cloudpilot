import { Router, Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { EnvironmentType } from '@prisma/client';
import { prisma } from '../../config/database';
import { requireAuth } from '../../middleware/auth.middleware';
import { validateBody } from '../../middleware/validate.middleware';
import { decryptSecret, encryptSecret } from '../../utils/crypto';
import { AppError } from '../../utils/errors';

const router = Router();
router.use(requireAuth);

const upsertEnvSchema = z.object({
  projectId: z.string().min(1),
  environment: z.nativeEnum(EnvironmentType),
  key: z
    .string()
    .min(1)
    .max(120)
    .regex(/^[A-Z0-9_]+$/i, 'Key must contain only letters, numbers, and underscores'),
  value: z.string(),
  isSecret: z.boolean().default(true),
});

router.get('/:projectId', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const project = await prisma.project.findFirst({
      where: { id: String(req.params.projectId), userId: req.user!.id },
    });
    if (!project) {
      throw new AppError('Project not found', 404, 'PROJECT_NOT_FOUND');
    }

    const vars = await prisma.environmentVariable.findMany({
      where: { projectId: project.id },
      orderBy: [{ environment: 'asc' }, { key: 'asc' }],
    });

    // Never expose secret values in API responses
    const masked = vars.map((v) => ({
      id: v.id,
      projectId: v.projectId,
      environment: v.environment,
      key: v.key,
      isSecret: v.isSecret,
      valuePreview: v.isSecret ? '••••••••••••' : decryptSecret(v.valueEncrypted),
      createdAt: v.createdAt,
      updatedAt: v.updatedAt,
    }));

    res.json({ variables: masked });
  } catch (err) {
    next(err);
  }
});

router.post('/', validateBody(upsertEnvSchema), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { projectId, environment, key, value, isSecret } = req.body;
    const project = await prisma.project.findFirst({
      where: { id: projectId, userId: req.user!.id },
    });
    if (!project) {
      throw new AppError('Project not found', 404, 'PROJECT_NOT_FOUND');
    }

    const normalizedKey = key.toUpperCase();
    const variable = await prisma.environmentVariable.upsert({
      where: {
        projectId_environment_key: {
          projectId,
          environment,
          key: normalizedKey,
        },
      },
      update: {
        valueEncrypted: encryptSecret(value),
        isSecret,
      },
      create: {
        projectId,
        environment,
        key: normalizedKey,
        valueEncrypted: encryptSecret(value),
        isSecret,
      },
    });

    res.status(201).json({
      variable: {
        id: variable.id,
        projectId: variable.projectId,
        environment: variable.environment,
        key: variable.key,
        isSecret: variable.isSecret,
        valuePreview: variable.isSecret ? '••••••••••••' : value,
        createdAt: variable.createdAt,
        updatedAt: variable.updatedAt,
      },
    });
  } catch (err) {
    next(err);
  }
});

router.delete('/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const variable = await prisma.environmentVariable.findUnique({
      where: { id: String(req.params.id) },
      include: { project: true },
    });
    if (!variable || variable.project.userId !== req.user!.id) {
      throw new AppError('Environment variable not found', 404, 'NOT_FOUND');
    }
    await prisma.environmentVariable.delete({ where: { id: variable.id } });
    res.json({ deleted: true });
  } catch (err) {
    next(err);
  }
});

export default router;
