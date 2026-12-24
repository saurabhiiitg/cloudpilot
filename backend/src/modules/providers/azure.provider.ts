import { CloudProvider, DeploymentResult, DeploymentStatusResult } from './provider.interface';

/**
 * Azure Container Apps Adapter Contract (Coming Soon)
 * Implement using @azure/arm-appcontainers and @azure/identity.
 */
export class AzureContainerAppsProvider implements CloudProvider {
  readonly name = 'AZURE_CONTAINER_APPS';
  readonly implemented = false;

  async validateCredentials(): Promise<{ valid: boolean; message: string }> {
    return { valid: false, message: 'Microsoft Azure integration is coming soon.' };
  }

  async buildImage(): Promise<void> {
    throw new Error('Azure Container Apps adapter is not yet implemented.');
  }

  async deploy(): Promise<DeploymentResult> {
    throw new Error('Azure Container Apps adapter is not yet implemented.');
  }

  async getStatus(): Promise<DeploymentStatusResult> {
    throw new Error('Azure Container Apps adapter is not yet implemented.');
  }

  async getLogs(): Promise<string[]> {
    throw new Error('Azure Container Apps adapter is not yet implemented.');
  }

  async rollback(): Promise<void> {
    throw new Error('Azure Container Apps adapter is not yet implemented.');
  }

  async destroy(): Promise<void> {
    throw new Error('Azure Container Apps adapter is not yet implemented.');
  }
}
