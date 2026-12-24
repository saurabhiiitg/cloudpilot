import { Router, Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { CloudProviderType } from '@prisma/client';
import { prisma } from '../../config/database';
import { requireAuth } from '../../middleware/auth.middleware';
import { validateBody } from '../../middleware/validate.middleware';
import { encryptSecret } from '../../utils/crypto';
import { AppError } from '../../utils/errors';
import { AwsEcsProvider } from './aws.provider';

const router = Router();
router.use(requireAuth);

const awsCredsSchema = z.object({
  name: z.string().min(2).max(80).default('AWS Production'),
  region: z.string().min(2).default('us-east-1'),
  accessKeyId: z.string().min(10),
  secretAccessKey: z.string().min(10),
});

router.get('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const credentials = await prisma.cloudCredential.findMany({
      where: { userId: req.user!.id },
      select: {
        id: true,
        provider: true,
        name: true,
        region: true,
        isValid: true,
        lastValidatedAt: true,
        validationMessage: true,
        createdAt: true,
      },
      orderBy: { createdAt: 'desc' },
    });

    const providers = [
      {
        id: 'LOCAL_DOCKER',
        name: 'Local Docker',
        description: 'Build and run containers directly on the local Docker Engine via the dedicated worker.',
        status: 'ACTIVE',
        implemented: true,
        connected: true,
        credentialsCount: 1,
      },
      {
        id: 'AWS_ECS',
        name: 'Amazon Web Services (ECS Fargate)',
        description: 'Provision VPC, ECR, IAM, and ECS Fargate services using Terraform and AWS SDK.',
        status: credentials.some((c) => c.provider === 'AWS_ECS' && c.isValid) ? 'CONNECTED' : 'AVAILABLE',
        implemented: true,
        connected: credentials.some((c) => c.provider === 'AWS_ECS' && c.isValid),
        credentialsCount: credentials.filter((c) => c.provider === 'AWS_ECS').length,
      },
      {
        id: 'AZURE_CONTAINER_APPS',
        name: 'Microsoft Azure (Container Apps)',
        description: 'Serverless containers on Azure. Adapter contract defined; live provisioning coming soon.',
        status: 'COMING_SOON',
        implemented: false,
        connected: false,
        credentialsCount: 0,
      },
      {
        id: 'GCP_CLOUD_RUN',
        name: 'Google Cloud (Cloud Run)',
        description: 'Managed containers on GCP Artifact Registry & Cloud Run. Adapter contract defined; coming soon.',
        status: 'COMING_SOON',
        implemented: false,
        connected: false,
        credentialsCount: 0,
      },
    ];

    res.json({ providers, credentials });
  } catch (err) {
    next(err);
  }
});

router.post('/aws/validate', validateBody(awsCredsSchema), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { name, region, accessKeyId, secretAccessKey } = req.body;
    const awsProvider = new AwsEcsProvider();
    const validation = await awsProvider.validateCredentials({ accessKeyId, secretAccessKey, region });

    const encrypted = encryptSecret(JSON.stringify({ accessKeyId, secretAccessKey, region }));
    const saved = await prisma.cloudCredential.create({
      data: {
        userId: req.user!.id,
        provider: CloudProviderType.AWS_ECS,
        name,
        region,
        encryptedCredentials: encrypted,
        isValid: validation.valid,
        lastValidatedAt: new Date(),
        validationMessage: validation.message,
      },
      select: {
        id: true,
        provider: true,
        name: true,
        region: true,
        isValid: true,
        lastValidatedAt: true,
        validationMessage: true,
      },
    });

    res.status(validation.valid ? 201 : 400).json({ credential: saved, validation });
  } catch (err) {
    next(err);
  }
});

router.delete('/credentials/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const cred = await prisma.cloudCredential.findFirst({
      where: { id: String(req.params.id), userId: req.user!.id },
    });
    if (!cred) {
      throw new AppError('Credential not found', 404, 'NOT_FOUND');
    }
    await prisma.cloudCredential.delete({ where: { id: cred.id } });
    res.json({ deleted: true });
  } catch (err) {
    next(err);
  }
});

export default router;
