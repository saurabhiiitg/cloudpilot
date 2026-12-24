import { Queue } from 'bullmq';
import { redis } from '../../config/redis';

export interface DeploymentJobPayload {
  deploymentId: string;
  projectId: string;
  userId: string;
  action: 'DEPLOY' | 'ROLLBACK' | 'DESTROY';
}

export const deploymentQueue = new Queue<DeploymentJobPayload>('cloudpilot-deployments', {
  connection: redis,
  defaultJobOptions: {
    attempts: 1,
    removeOnComplete: 100,
    removeOnFail: 100,
  },
});
