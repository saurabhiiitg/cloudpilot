import { CloudProvider, DeploymentResult, DeploymentStatusResult } from './provider.interface';

export class LocalDockerProvider implements CloudProvider {
  readonly name = 'LOCAL_DOCKER';
  readonly implemented = true;

  async validateCredentials(): Promise<{ valid: boolean; message: string }> {
    return { valid: true, message: 'Local Docker Engine ready via worker service.' };
  }

  async buildImage(): Promise<void> {
    // Executed asynchronously by the dedicated worker via BullMQ
  }

  async deploy(): Promise<DeploymentResult> {
    throw new Error('Local Docker deployments are executed by the worker service.');
  }

  async getStatus(): Promise<DeploymentStatusResult> {
    return { status: 'RUNNING', healthy: true };
  }

  async getLogs(): Promise<string[]> {
    return [];
  }

  async rollback(): Promise<void> {
    // Handled by worker rollback pipeline
  }

  async destroy(): Promise<void> {
    // Handled by worker destroy pipeline
  }
}
