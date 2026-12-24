import { Router, Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { CloudProviderType } from '@prisma/client';
import { prisma } from '../../config/database';
import { requireAuth } from '../../middleware/auth.middleware';
import { validateBody } from '../../middleware/validate.middleware';

const router = Router();

const updateProfileSchema = z.object({
  name: z.string().min(2).max(80).optional(),
  themePreference: z.enum(['dark', 'light']).optional(),
  defaultProvider: z.nativeEnum(CloudProviderType).optional(),
});

router.patch('/profile', requireAuth, validateBody(updateProfileSchema), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const updated = await prisma.user.update({
      where: { id: req.user!.id },
      data: req.body,
      select: {
        id: true,
        email: true,
        name: true,
        avatarUrl: true,
        themePreference: true,
        defaultProvider: true,
      },
    });
    res.json({ user: updated });
  } catch (err) {
    next(err);
  }
});

export default router;
