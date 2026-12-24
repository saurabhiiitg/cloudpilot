import path from 'path';
import { ECRClient, GetAuthorizationTokenCommand, CreateRepositoryCommand } from '@aws-sdk/client-ecr';
import { execSafe } from '../utils/exec';

export async function deployToAwsEcs(options: {
  projectSlug: string;
  deploymentId: string;
  localImageTag: string;
  port: number;
  cpu: string;
  memory: string;
  credentials: {
    accessKeyId: string;
    secretAccessKey: string;
    region: string;
  };
  onLine: (line: string, isError: boolean) => void;
}): Promise<{ url: string; ecrImageUri: string; terraformMeta: Record<string, unknown> }> {
  const { accessKeyId, secretAccessKey, region } = options.credentials;
  const secrets = [accessKeyId, secretAccessKey];

  const ecr = new ECRClient({
    region,
    credentials: { accessKeyId, secretAccessKey },
  });

  const repoName = `cloudpilot-${options.projectSlug}`.toLowerCase().slice(0, 60);

  options.onLine(`Ensuring AWS ECR repository "${repoName}" exists in ${region}...`, false);
  let repoUri = '';
  try {
    const created = await ecr.send(new CreateRepositoryCommand({ repositoryName: repoName }));
    repoUri = created.repository?.repositoryUri || '';
  } catch (err: any) {
    if (err?.name !== 'RepositoryAlreadyExistsException') {
      throw err;
    }
  }

  options.onLine('Fetching ECR authorization token...', false);
  const authRes = await ecr.send(new GetAuthorizationTokenCommand({}));
  const authData = authRes.authorizationData?.[0];
  if (!authData?.authorizationToken || !authData?.proxyEndpoint) {
    throw new Error('Failed to obtain ECR authorization token');
  }

  const decoded = Buffer.from(authData.authorizationToken, 'base64').toString('utf8');
  const [username, password] = decoded.split(':');
  const registryHost = authData.proxyEndpoint.replace('https://', '');
  if (!repoUri) {
    repoUri = `${registryHost}/${repoName}`;
  }

  const ecrImageUri = `${repoUri}:${options.deploymentId.slice(0, 12)}`;

  const loginRes = await execSafe('docker', ['login', '-u', username, '--password', password, registryHost], {
    secrets: [...secrets, password],
    onLine: options.onLine,
  });
  if (loginRes.code !== 0) {
    throw new Error('Docker login to AWS ECR failed');
  }

  await execSafe('docker', ['tag', options.localImageTag, ecrImageUri], { onLine: options.onLine });

  options.onLine(`Pushing image to ECR: ${ecrImageUri}...`, false);
  const pushRes = await execSafe('docker', ['push', ecrImageUri], {
    onLine: options.onLine,
    secrets,
  });
  if (pushRes.code !== 0) {
    throw new Error('Failed to push Docker image to AWS ECR');
  }

  const tfDir = path.resolve(process.cwd(), '../infrastructure/terraform/aws');
  const tfEnv = {
    AWS_ACCESS_KEY_ID: accessKeyId,
    AWS_SECRET_ACCESS_KEY: secretAccessKey,
    AWS_DEFAULT_REGION: region,
  };

  options.onLine('Initializing Terraform for AWS ECS Fargate...', false);
  const initRes = await execSafe('terraform', ['init', '-input=false'], {
    cwd: tfDir,
    env: tfEnv,
    onLine: options.onLine,
    secrets,
  });
  if (initRes.code !== 0) {
    throw new Error('Terraform init failed. Ensure Terraform CLI is installed on the worker.');
  }

  const tfArgs = [
    'apply',
    '-auto-approve',
    '-input=false',
    `-var=project_name=${options.projectSlug}`,
    `-var=aws_region=${region}`,
    `-var=container_image=${ecrImageUri}`,
    `-var=container_port=${options.port}`,
    `-var=cpu=${options.cpu}`,
    `-var=memory=${options.memory}`,
  ];

  options.onLine('Applying Terraform ECS Fargate infrastructure...', false);
  const applyRes = await execSafe('terraform', tfArgs, {
    cwd: tfDir,
    env: tfEnv,
    onLine: options.onLine,
    secrets,
  });
  if (applyRes.code !== 0) {
    throw new Error('Terraform apply failed');
  }

  const outRes = await execSafe('terraform', ['output', '-json'], {
    cwd: tfDir,
    env: tfEnv,
  });

  let albDns = '';
  try {
    const outputs = JSON.parse(outRes.stdout);
    albDns = outputs.service_url?.value || outputs.alb_dns_name?.value || '';
  } catch {
    // Fallback
  }

  const url = albDns ? (albDns.startsWith('http') ? albDns : `http://${albDns}`) : `https://console.aws.amazon.com/ecs/v2/clusters`;
  return {
    url,
    ecrImageUri,
    terraformMeta: { region, ecrImageUri, tfDir },
  };
}
