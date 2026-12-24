import React, { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { FolderGit2, Plus, Trash2, GitBranch, ExternalLink, Rocket, Github, Loader2, X } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { useToast } from '../contexts/ToastContext';
import { StatusBadge } from '../components/ui/StatusBadge';
import { EmptyState } from '../components/ui/EmptyState';
import { Skeleton } from '../components/ui/Skeleton';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';

interface ProjectItem {
  id: string;
  name: string;
  slug: string;
  framework: string;
  defaultBranch: string;
  defaultProvider: string;
  port: number;
  repository?: { fullName: string; htmlUrl: string } | null;
  deployments?: Array<{ id: string; status: string; url: string | null }>;
  _count: { deployments: number; envVars: number };
}

interface GitHubRepo {
  id: number;
  name: string;
  full_name: string;
  owner: { login: string };
  private: boolean;
  default_branch: string;
  clone_url: string;
  html_url: string;
  description: string | null;
  language: string | null;
}

export function ProjectsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [showCreate, setShowCreate] = useState(searchParams.get('new') === '1');
  const [deleteTarget, setDeleteTarget] = useState<ProjectItem | null>(null);
  const queryClient = useQueryClient();
  const { toast } = useToast();

  // Create form state
  const [name, setName] = useState('');
  const [selectedRepo, setSelectedRepo] = useState<GitHubRepo | null>(null);
  const [branch, setBranch] = useState('main');
  const [framework, setFramework] = useState('NODEJS');
  const [port, setPort] = useState(3000);
  const [buildCommand, setBuildCommand] = useState('');
  const [startCommand, setStartCommand] = useState('');
  const [detecting, setDetecting] = useState(false);

  const { data: projectsData, isLoading } = useQuery({
    queryKey: ['projects'],
    queryFn: () => apiFetch<{ projects: ProjectItem[] }>('/projects'),
  });

  const { data: ghStatus } = useQuery({
    queryKey: ['github-status'],
    queryFn: () => apiFetch<{ connected: boolean }>('/github/status'),
  });

  const { data: reposData, isLoading: reposLoading } = useQuery({
    queryKey: ['github-repos'],
    queryFn: () => apiFetch<{ repos: GitHubRepo[] }>('/github/repos'),
    enabled: Boolean(showCreate && ghStatus?.connected),
  });

  const { data: branchesData } = useQuery({
    queryKey: ['github-branches', selectedRepo?.full_name],
    queryFn: () =>
      apiFetch<{ branches: Array<{ name: string }> }>(
        `/github/repos/${selectedRepo!.owner.login}/${selectedRepo!.name}/branches`
      ),
    enabled: Boolean(selectedRepo),
  });

  const handleSelectRepo = async (repo: GitHubRepo) => {
    setSelectedRepo(repo);
    setBranch(repo.default_branch);
    if (!name) setName(repo.name);
    setDetecting(true);
    try {
      const detected = await apiFetch<{
        framework: string;
        buildCommand: string | null;
        startCommand: string | null;
        port: number;
      }>(`/github/repos/${repo.owner.login}/${repo.name}/detect?branch=${encodeURIComponent(repo.default_branch)}`);
      setFramework(detected.framework);
      setBuildCommand(detected.buildCommand || '');
      setStartCommand(detected.startCommand || '');
      setPort(detected.port || 3000);
    } catch {
      // Keep defaults
    } finally {
      setDetecting(false);
    }
  };

  const createMutation = useMutation({
    mutationFn: () =>
      apiFetch('/projects', {
        method: 'POST',
        body: JSON.stringify({
          name,
          framework,
          defaultBranch: branch,
          port: Number(port),
          buildCommand: buildCommand || null,
          startCommand: startCommand || null,
          repository: selectedRepo
            ? {
                githubRepoId: selectedRepo.id,
                name: selectedRepo.name,
                fullName: selectedRepo.full_name,
                owner: selectedRepo.owner.login,
                private: selectedRepo.private,
                defaultBranch: selectedRepo.default_branch,
                cloneUrl: selectedRepo.clone_url,
                htmlUrl: selectedRepo.html_url,
                description: selectedRepo.description,
                language: selectedRepo.language,
              }
            : undefined,
        }),
      }),
    onSuccess: () => {
      toast({ title: 'Project created', description: `${name} is ready to deploy.` });
      queryClient.invalidateQueries({ queryKey: ['projects'] });
      queryClient.invalidateQueries({ queryKey: ['projects-sidebar'] });
      setShowCreate(false);
      setSearchParams({});
      setName('');
      setSelectedRepo(null);
    },
    onError: (err) => {
      toast({ title: 'Failed to create project', description: err instanceof Error ? err.message : 'Error', variant: 'error' });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => apiFetch(`/projects/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      toast({ title: 'Project deleted' });
      queryClient.invalidateQueries({ queryKey: ['projects'] });
      queryClient.invalidateQueries({ queryKey: ['projects-sidebar'] });
      setDeleteTarget(null);
    },
    onError: (err) => {
      toast({ title: 'Delete failed', description: err instanceof Error ? err.message : 'Error', variant: 'error' });
    },
  });

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg font-semibold text-slate-900 dark:text-white">Projects</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Connect GitHub repositories, detect frameworks, and manage deployment targets.
          </p>
        </div>
        <button
          onClick={() => setShowCreate(true)}
          className="inline-flex items-center gap-1.5 rounded-full bg-slate-900 dark:bg-white dark:text-black dark:hover:bg-neutral-200 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 dark:hover:bg-brand-600 transition"
        >
          <Plus className="h-3.5 w-3.5" />
          New Project
        </button>
      </div>

      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="h-44 rounded-2xl" />
          ))}
        </div>
      ) : !projectsData?.projects?.length ? (
        <EmptyState
          icon={FolderGit2}
          title="No projects configured"
          description="Connect a GitHub repository or create a project to start deploying containers."
          action={
            <button
              onClick={() => setShowCreate(true)}
              className="inline-flex items-center gap-1.5 rounded-full bg-brand-500 px-4 py-2 text-xs font-semibold text-white hover:bg-brand-600 transition"
            >
              <Plus className="h-3.5 w-3.5" />
              Create First Project
            </button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {projectsData.projects.map((p) => {
            const lastDep = p.deployments?.[0];
            return (
              <div
                key={p.id}
                className="flex flex-col justify-between rounded-2xl border bg-white dark:bg-[#0A0A0A] p-5 shadow-sm hover:border-brand-500/40 transition"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <Link to={`/projects/${p.id}`} className="text-base font-semibold text-slate-900 dark:text-white hover:text-brand-500">
                      {p.name}
                    </Link>
                    {lastDep ? <StatusBadge status={lastDep.status} /> : <StatusBadge status="AVAILABLE" />}
                  </div>

                  {p.repository ? (
                    <a
                      href={p.repository.htmlUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="mt-1.5 inline-flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 hover:text-brand-500"
                    >
                      <Github className="h-3.5 w-3.5" />
                      {p.repository.fullName}
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  ) : (
                    <p className="mt-1.5 text-xs text-slate-400">No repository linked</p>
                  )}

                  <div className="mt-4 flex flex-wrap items-center gap-2 text-xs">
                    <span className="rounded-lg bg-slate-100 dark:bg-slate-800 px-2 py-1 font-mono text-[11px]">{p.framework}</span>
                    <span className="inline-flex items-center gap-1 rounded-lg bg-slate-100 dark:bg-slate-800 px-2 py-1 text-[11px]">
                      <GitBranch className="h-3 w-3" /> {p.defaultBranch}
                    </span>
                    <span className="rounded-lg bg-slate-100 dark:bg-slate-800 px-2 py-1 text-[11px]">Port {p.port}</span>
                  </div>
                </div>

                <div className="mt-5 flex items-center justify-between border-t pt-3.5">
                  <span className="text-xs text-slate-500 dark:text-slate-400">{p._count.deployments} deployments</span>
                  <div className="flex items-center gap-2">
                    <Link
                      to={`/deploy?projectId=${p.id}`}
                      className="inline-flex items-center gap-1 rounded-full bg-brand-500/10 px-3 py-1 text-xs font-semibold text-brand-600 dark:text-brand-400 hover:bg-brand-500/20 transition"
                    >
                      <Rocket className="h-3 w-3" />
                      Deploy
                    </Link>
                    <button
                      onClick={() => setDeleteTarget(p)}
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-500/10 hover:text-rose-500 transition"
                      title="Delete project"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Create Project Modal */}
      {showCreate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="w-full max-w-xl rounded-2xl border bg-white dark:bg-[#0A0A0A] p-6 shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-semibold">Create New Project</h3>
              <button onClick={() => setShowCreate(false)} className="text-slate-400 hover:text-slate-600">
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-4">
              {/* GitHub Repo Selector */}
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  GitHub Repository
                </label>
                {!ghStatus?.connected ? (
                  <div className="rounded-xl border border-dashed p-3 text-xs text-slate-500 flex items-center justify-between">
                    <span>Connect GitHub in Settings to import repositories directly.</span>
                    <Link to="/settings" className="font-semibold text-brand-500 hover:underline">
                      Go to Settings
                    </Link>
                  </div>
                ) : reposLoading ? (
                  <Skeleton className="h-10 rounded-xl" />
                ) : (
                  <select
                    value={selectedRepo?.id || ''}
                    onChange={(e) => {
                      const repo = reposData?.repos.find((r) => String(r.id) === e.target.value);
                      if (repo) handleSelectRepo(repo);
                    }}
                    className="w-full rounded-xl border bg-slate-50 dark:bg-black px-3 py-2 text-sm outline-none"
                  >
                    <option value="">Select a GitHub repository...</option>
                    {reposData?.repos.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.full_name} ({r.default_branch})
                      </option>
                    ))}
                  </select>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">Project Name</label>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="my-api-service"
                    className="w-full rounded-xl border bg-slate-50 dark:bg-black px-3 py-2 text-sm outline-none focus:border-brand-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">Default Branch</label>
                  {branchesData?.branches?.length ? (
                    <select
                      value={branch}
                      onChange={(e) => setBranch(e.target.value)}
                      className="w-full rounded-xl border bg-slate-50 dark:bg-black px-3 py-2 text-sm outline-none"
                    >
                      {branchesData.branches.map((b) => (
                        <option key={b.name} value={b.name}>
                          {b.name}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      type="text"
                      value={branch}
                      onChange={(e) => setBranch(e.target.value)}
                      className="w-full rounded-xl border bg-slate-50 dark:bg-black px-3 py-2 text-sm outline-none"
                    />
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Framework {detecting && <span className="text-brand-500">(detecting...)</span>}
                  </label>
                  <select
                    value={framework}
                    onChange={(e) => setFramework(e.target.value)}
                    className="w-full rounded-xl border bg-slate-50 dark:bg-black px-3 py-2 text-sm outline-none"
                  >
                    <option value="NODEJS">Node.js</option>
                    <option value="REACT">React (Vite / SPA)</option>
                    <option value="NEXTJS">Next.js</option>
                    <option value="PYTHON">Python</option>
                    <option value="STATIC">Static Website</option>
                    <option value="DOCKERFILE">Dockerfile</option>
                    <option value="UNKNOWN">Auto-detect on build</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">Container Port</label>
                  <input
                    type="number"
                    value={port}
                    onChange={(e) => setPort(Number(e.target.value))}
                    className="w-full rounded-xl border bg-slate-50 dark:bg-black px-3 py-2 text-sm outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">Build Command (optional)</label>
                  <input
                    type="text"
                    value={buildCommand}
                    onChange={(e) => setBuildCommand(e.target.value)}
                    placeholder="npm run build"
                    className="w-full rounded-xl border bg-slate-50 dark:bg-black px-3 py-2 text-sm font-mono outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">Start Command (optional)</label>
                  <input
                    type="text"
                    value={startCommand}
                    onChange={(e) => setStartCommand(e.target.value)}
                    placeholder="npm start"
                    className="w-full rounded-xl border bg-slate-50 dark:bg-black px-3 py-2 text-sm font-mono outline-none"
                  />
                </div>
              </div>
            </div>

            <div className="mt-6 flex justify-end gap-2">
              <button
                onClick={() => setShowCreate(false)}
                className="rounded-full border px-4 py-2 text-xs font-medium text-slate-600 dark:text-slate-300"
              >
                Cancel
              </button>
              <button
                onClick={() => createMutation.mutate()}
                disabled={!name || createMutation.isPending}
                className="inline-flex items-center gap-1.5 rounded-full bg-brand-500 px-5 py-2 text-xs font-semibold text-white hover:bg-brand-600 disabled:opacity-50"
              >
                {createMutation.isPending && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Create Project
              </button>
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={`Delete ${deleteTarget?.name}?`}
        description="This removes the project, its environment variables, and deployment history from CloudPilot."
        confirmLabel="Delete Project"
        loading={deleteMutation.isPending}
        onConfirm={() => deleteTarget && deleteMutation.mutate(deleteTarget.id)}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
