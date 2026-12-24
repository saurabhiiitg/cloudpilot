import { STSClient, GetCallerIdentityCommand } from '@aws-sdk/client-sts';
import { CloudProvider, DeploymentResult, DeploymentStatusResult } from './provider.interface';

export class AwsEcsProvider implements CloudProvider {
  readonly name = 'AWS_ECS';
  readonly implemented = true;

  async validateCredentials(credentials: {
    accessKeyId: string;
    secretAccessKey: string;
    region: string;
  }): Promise<{ valid: boolean; message: string }> {
    try {
      const sts = new STSClient({
        region: credentials.region || 'us-east-1',
        credentials: {
          accessKeyId: credentials.accessKeyId,
          secretAccessKey: credentials.secretAccessKey,
        },
      });
      const identity = await sts.send(new GetCallerIdentityCommand({}));
      return {
        valid: true,
        message: `Verified AWS Account ${identity.Account} (${identity.Arn})`,
      };
    } catch (err) {
      return {
        valid: false,
        message: err instanceof Error ? err.message : 'Failed to validate AWS credentials via STS',
      };
    }
  }

  async buildImage(): Promise<void> {
    // Executed by worker: Docker build + ECR push
  }

  async deploy(): Promise<DeploymentResult> {
    throw new Error('AWS ECS deployments are executed by the worker service via Terraform & AWS SDK.');
  }

  async getStatus(): Promise<DeploymentStatusResult> {
    return { status: 'RUNNING', healthy: true };
  }

  async getLogs(): Promise<string[]> {
    return [];
  }

  async rollback(): Promise<void> {
    // Executed by worker: ECS task definition revision / image rollback
  }

  async destroy(): Promise<void> {
    // Executed by worker: terraform destroy
  }
}
