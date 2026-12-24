import React from 'react';
import { Link, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Rocket, GitBranch, ExternalLink, ArrowLeft, KeyRound, RefreshCw } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { useToast } from '../contexts/ToastContext';
import { StatusBadge } from '../components/ui/StatusBadge';
import { Skeleton } from '../components/ui/Skeleton';

export function ProjectDetailPage() {
  const { id } = useParams<{ id: string }>();
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const { data, isLoading } = useQuery({
    queryKey: ['project', id],
    queryFn: () => apiFetch<{ project: any }>(`/projects/${id}`),
  });

  const toggleAutoDeploy = useMutation({
    mutationFn: (autoDeploy: boolean) =>
      apiFetch(`/projects/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ autoDeploy }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['project', id] });
      toast({ title: 'Auto-deploy preference updated' });
    },
  });

  if (isLoading) return <Skeleton className="h-96 rounded-2xl" />;
  const project = data?.project;
  if (!project) return <div className="text-sm text-rose-500">Project not found.</div>;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Link to="/projects" className="rounded-xl border p-2 hover:bg-slate-100 dark:hover:bg-slate-800">
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <div>
            <h2 className="text-lg font-semibold text-slate-900 dark:text-white">{project.name}</h2>
            <div className="flex items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
              <span className="font-mono">{project.framework}</span>
              <span className="inline-flex items-center gap-1">
                <GitBranch className="h-3 w-3" /> {project.defaultBranch}
              </span>
              <span>Port {project.port}</span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            onClick={() => toggleAutoDeploy.mutate(!project.autoDeploy)}
            className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-medium transition ${
              project.autoDeploy
                ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-500'
                : 'text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Webhook Auto-Deploy: {project.autoDeploy ? 'ON' : 'OFF'}
          </button>

          <Link
            to={`/env-vars?projectId=${project.id}`}
            className="inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <KeyRound className="h-3.5 w-3.5" />
            Env Vars
          </Link>

          <Link
            to={`/deploy?projectId=${project.id}`}
            className="inline-flex items-center gap-1.5 rounded-full bg-brand-500 px-4 py-1.5 text-xs font-semibold text-white hover:bg-brand-600"
          >
            <Rocket className="h-3.5 w-3.5" />
            Deploy Now
          </Link>
        </div>
      </div>

      {/* Deployments for this project */}
      <div className="rounded-2xl border bg-white dark:bg-[#0A0A0A] overflow-hidden">
        <div className="border-b px-5 py-3.5">
          <h3 className="text-sm font-semibold">Deployment History</h3>
        </div>
        {!project.deployments?.length ? (
          <div className="p-8 text-center text-xs text-slate-500">No deployments triggered for this project yet.</div>
        ) : (
          <table className="w-full text-left text-sm">
            <thead className="border-b bg-slate-50/70 dark:bg-black/50 text-xs text-slate-500">
              <tr>
                <th className="px-5 py-3">Deployment</th>
                <th className="px-5 py-3">Branch</th>
                <th className="px-5 py-3">Provider</th>
                <th className="px-5 py-3">Status</th>
                <th className="px-5 py-3">URL</th>
                <th className="px-5 py-3 text-right">Date</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {project.deployments.map((d: any) => (
                <tr key={d.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/30">
                  <td className="px-5 py-3 font-mono text-xs">
                    <Link to={`/deployments/${d.id}`} className="text-brand-500 hover:underline">
                      {d.id.slice(0, 10)}...
                    </Link>
                  </td>
                  <td className="px-5 py-3 font-mono text-xs">{d.branch}</td>
                  <td className="px-5 py-3 text-xs">{d.provider}</td>
                  <td className="px-5 py-3">
                    <StatusBadge status={d.status} />
                  </td>
                  <td className="px-5 py-3 text-xs">
                    {d.url ? (
                      <a href={d.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-brand-500 hover:underline">
                        Open <ExternalLink className="h-3 w-3" />
                      </a>
                    ) : (
                      '—'
                    )}
                  </td>
                  <td className="px-5 py-3 text-right text-xs text-slate-500">{new Date(d.createdAt).toLocaleString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
