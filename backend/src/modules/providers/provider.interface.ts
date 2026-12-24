export interface DeploymentResult {
  url: string;
  containerId?: string;
  imageTag: string;
  imageDigest?: string;
  infrastructureMeta?: Record<string, unknown>;
}

export interface DeploymentStatusResult {
  status: 'RUNNING' | 'STOPPED' | 'FAILED' | 'PROVISIONING';
  healthy: boolean;
  cpuUsage?: number;
  memoryUsage?: number;
}

export interface CloudProvider {
  readonly name: string;
  readonly implemented: boolean;
  validateCredentials(credentials: Record<string, string>): Promise<{ valid: boolean; message: string }>;
  buildImage(context: Record<string, unknown>): Promise<void>;
  deploy(context: Record<string, unknown>): Promise<DeploymentResult>;
  getStatus(resourceId: string): Promise<DeploymentStatusResult>;
  getLogs(resourceId: string): Promise<string[]>;
  rollback(context: Record<string, unknown>): Promise<void>;
  destroy(resourceId: string): Promise<void>;
}
