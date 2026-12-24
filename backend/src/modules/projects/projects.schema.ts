import { z } from 'zod';
import { CloudProviderType, FrameworkType } from '@prisma/client';

export const createProjectSchema = z.object({
  name: z.string().min(2).max(60),
  description: z.string().max(300).optional(),
  framework: z.nativeEnum(FrameworkType).default('UNKNOWN'),
  defaultBranch: z.string().min(1).default('main'),
  rootDirectory: z.string().default('.'),
  buildCommand: z.string().nullable().optional(),
  startCommand: z.string().nullable().optional(),
  dockerfilePath: z.string().default('Dockerfile'),
  port: z.coerce.number().int().min(1).max(65535).default(3000),
  defaultProvider: z.nativeEnum(CloudProviderType).default('LOCAL_DOCKER'),
  autoDeploy: z.boolean().default(false),
  repository: z
    .object({
      githubRepoId: z.number(),
      name: z.string(),
      fullName: z.string(),
      owner: z.string(),
      private: z.boolean(),
      defaultBranch: z.string(),
      cloneUrl: z.string().url(),
      htmlUrl: z.string().url(),
      description: z.string().nullable().optional(),
      language: z.string().nullable().optional(),
    })
    .optional(),
});

export const updateProjectSchema = createProjectSchema.partial();
