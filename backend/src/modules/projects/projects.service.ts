import { prisma } from '../../config/database';
import { AppError } from '../../utils/errors';

function toSlug(name: string): string {
  return (
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'project'
  );
}

export async function listProjects(userId: string) {
  return prisma.project.findMany({
    where: { userId },
    include: {
      repository: {
        select: { id: true, fullName: true, htmlUrl: true, private: true, defaultBranch: true, language: true },
      },
      deployments: {
        orderBy: { createdAt: 'desc' },
        take: 1,
        select: { id: true, status: true, url: true, provider: true, createdAt: true, commitSha: true },
      },
      _count: { select: { deployments: true, envVars: true, infrastructure: true } },
    },
    orderBy: { updatedAt: 'desc' },
  });
}

export async function getProjectById(userId: string, projectId: string) {
  const project = await prisma.project.findFirst({
    where: { id: projectId, userId },
    include: {
      repository: true,
      deployments: {
        orderBy: { createdAt: 'desc' },
        take: 20,
      },
      infrastructure: {
        orderBy: { createdAt: 'desc' },
      },
      _count: { select: { deployments: true, envVars: true } },
    },
  });
  if (!project) {
    throw new AppError('Project not found', 404, 'PROJECT_NOT_FOUND');
  }
  return project;
}

export async function createProject(userId: string, input: any) {
  let slug = toSlug(input.name);
  const existing = await prisma.project.findUnique({
    where: { userId_slug: { userId, slug } },
  });
  if (existing) {
    slug = `${slug}-${Date.now().toString(36).slice(-4)}`;
  }

  let repositoryId: string | undefined;
  if (input.repository) {
    const repo = await prisma.repository.upsert({
      where: {
        userId_githubRepoId: {
          userId,
          githubRepoId: input.repository.githubRepoId,
        },
      },
      update: {
        name: input.repository.name,
        fullName: input.repository.fullName,
        owner: input.repository.owner,
        private: input.repository.private,
        defaultBranch: input.repository.defaultBranch,
        cloneUrl: input.repository.cloneUrl,
        htmlUrl: input.repository.htmlUrl,
        description: input.repository.description ?? null,
        language: input.repository.language ?? null,
      },
      create: {
        userId,
        githubRepoId: input.repository.githubRepoId,
        name: input.repository.name,
        fullName: input.repository.fullName,
        owner: input.repository.owner,
        private: input.repository.private,
        defaultBranch: input.repository.defaultBranch,
        cloneUrl: input.repository.cloneUrl,
        htmlUrl: input.repository.htmlUrl,
        description: input.repository.description ?? null,
        language: input.repository.language ?? null,
      },
    });
    repositoryId = repo.id;
  }

  return prisma.project.create({
    data: {
      userId,
      repositoryId,
      name: input.name,
      slug,
      description: input.description,
      framework: input.framework,
      defaultBranch: input.defaultBranch,
      rootDirectory: input.rootDirectory,
      buildCommand: input.buildCommand,
      startCommand: input.startCommand,
      dockerfilePath: input.dockerfilePath,
      port: input.port,
      defaultProvider: input.defaultProvider,
      autoDeploy: input.autoDeploy,
    },
    include: { repository: true },
  });
}

export async function updateProject(userId: string, projectId: string, data: any) {
  const existing = await prisma.project.findFirst({ where: { id: projectId, userId } });
  if (!existing) {
    throw new AppError('Project not found', 404, 'PROJECT_NOT_FOUND');
  }
  const { repository: _repo, ...updateData } = data;
  return prisma.project.update({
    where: { id: projectId },
    data: updateData,
    include: { repository: true },
  });
}

export async function deleteProject(userId: string, projectId: string) {
  const existing = await prisma.project.findFirst({ where: { id: projectId, userId } });
  if (!existing) {
    throw new AppError('Project not found', 404, 'PROJECT_NOT_FOUND');
  }
  await prisma.project.delete({ where: { id: projectId } });
  return { deleted: true };
}
