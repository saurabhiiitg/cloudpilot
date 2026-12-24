import { CloudProvider, DeploymentResult, DeploymentStatusResult } from './provider.interface';

/**
 * Google Cloud Run Adapter Contract (Coming Soon)
 * Implement using @google-cloud/run and Artifact Registry SDK.
 */
export class GcpCloudRunProvider implements CloudProvider {
  readonly name = 'GCP_CLOUD_RUN';
  readonly implemented = false;

  async validateCredentials(): Promise<{ valid: boolean; message: string }> {
    return { valid: false, message: 'Google Cloud Run integration is coming soon.' };
  }

  async buildImage(): Promise<void> {
    throw new Error('Google Cloud Run adapter is not yet implemented.');
  }

  async deploy(): Promise<DeploymentResult> {
    throw new Error('Google Cloud Run adapter is not yet implemented.');
  }

  async getStatus(): Promise<DeploymentStatusResult> {
    throw new Error('Google Cloud Run adapter is not yet implemented.');
  }

  async getLogs(): Promise<string[]> {
    throw new Error('Google Cloud Run adapter is not yet implemented.');
  }

  async rollback(): Promise<void> {
    throw new Error('Google Cloud Run adapter is not yet implemented.');
  }

  async destroy(): Promise<void> {
    throw new Error('Google Cloud Run adapter is not yet implemented.');
  }
}
