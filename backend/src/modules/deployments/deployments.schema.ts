import { z } from 'zod';
import { CloudProviderType, EnvironmentType } from '@prisma/client';

export const createDeploymentSchema = z.object({
  projectId: z.string().min(1),
  branch: z.string().min(1).optional(),
  environment: z.nativeEnum(EnvironmentType).default('PRODUCTION'),
  provider: z.nativeEnum(CloudProviderType).default('LOCAL_DOCKER'),
  buildCommand: z.string().nullable().optional(),
  startCommand: z.string().nullable().optional(),
  dockerfilePath: z.string().default('Dockerfile'),
  generatedDockerfile: z.string().nullable().optional(),
  port: z.coerce.number().int().min(1).max(65535).default(3000),
  cpu: z.string().default('256'),
  memory: z.string().default('512'),
  region: z.string().default('local'),
  commitSha: z.string().optional(),
  commitMessage: z.string().optional(),
  commitAuthor: z.string().optional(),
});
