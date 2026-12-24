import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Activity, RotateCcw, RefreshCw, XCircle, ExternalLink, Plus } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { useToast } from '../contexts/ToastContext';
import { StatusBadge } from '../components/ui/StatusBadge';
import { EmptyState } from '../components/ui/EmptyState';
import { Skeleton } from '../components/ui/Skeleton';

export function DeploymentsPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const { data, isLoading } = useQuery({
    queryKey: ['deployments'],
    queryFn: () => apiFetch<{ deployments: any[] }>('/deployments'),
    refetchInterval: 5000,
  });

  const retryMutation = useMutation({
    mutationFn: (id: string) => apiFetch<{ deployment: { id: string } }>(`/deployments/${id}/retry`, { method: 'POST' }),
    onSuccess: (res) => {
      toast({ title: 'Retry queued' });
      navigate(`/deployments/${res.deployment.id}`);
    },
  });

  const cancelMutation = useMutation({
    mutationFn: (id: string) => apiFetch(`/deployments/${id}/cancel`, { method: 'POST' }),
    onSuccess: () => {
      toast({ title: 'Deployment cancelled' });
      queryClient.invalidateQueries({ queryKey: ['deployments'] });
    },
  });

  const rollbackMutation = useMutation({
    mutationFn: (id: string) => apiFetch<{ deployment: { id: string } }>(`/deployments/${id}/rollback`, { method: 'POST' }),
    onSuccess: (res) => {
      toast({ title: 'Rollback deployment queued' });
      navigate(`/deployments/${res.deployment.id}`);
    },
    onError: (err) => {
      toast({ title: 'Rollback failed', description: err instanceof Error ? err.message : 'Error', variant: 'error' });
    },
  });

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg font-semibold text-slate-900 dark:text-white">Deployments</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">Monitor build pipelines, live URLs, and versioned rollbacks.</p>
        </div>
        <Link
          to="/deploy"
          className="inline-flex items-center gap-1.5 rounded-full bg-slate-900 dark:bg-white dark:text-black dark:hover:bg-neutral-200 px-4 py-2 text-xs font-semibold text-white"
        >
          <Plus className="h-3.5 w-3.5" />
          New Deployment
        </Link>
      </div>

      {isLoading ? (
        <Skeleton className="h-64 rounded-2xl" />
      ) : !data?.deployments?.length ? (
        <EmptyState
          icon={Activity}
          title="No deployments yet"
          description="Trigger a deployment from a project or the New Deployment Wizard."
        />
      ) : (
        <div className="rounded-2xl border bg-white dark:bg-[#0A0A0A] shadow-sm overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b bg-slate-50/70 dark:bg-black/50 text-xs font-medium text-slate-500">
              <tr>
                <th className="px-4 py-3">ID</th>
                <th className="px-4 py-3">Project</th>
                <th className="px-4 py-3">Commit / Branch</th>
                <th className="px-4 py-3">Provider</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Duration</th>
                <th className="px-4 py-3">URL</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {data.deployments.map((d) => (
                <tr key={d.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/30">
                  <td className="px-4 py-3 font-mono text-xs">
                    <Link to={`/deployments/${d.id}`} className="text-brand-500 hover:underline">
                      {d.id.slice(0, 8)}
                    </Link>
                  </td>
                  <td className="px-4 py-3 font-medium">{d.project?.name}</td>
                  <td className="px-4 py-3 font-mono text-xs text-slate-500">
                    {d.branch} {d.commitSha ? `@ ${d.commitSha.slice(0, 7)}` : ''}
                  </td>
                  <td className="px-4 py-3 text-xs">{d.provider}</td>
                  <td className="px-4 py-3">
                    <StatusBadge status={d.status} />
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-500">
                    {d.buildDurationMs ? `${(d.buildDurationMs / 1000).toFixed(1)}s` : '—'}
                  </td>
                  <td className="px-4 py-3 text-xs">
                    {d.url ? (
                      <a href={d.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-brand-500 hover:underline">
                        Open <ExternalLink className="h-3 w-3" />
                      </a>
                    ) : (
                      '—'
                    )}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="inline-flex items-center gap-1.5">
                      {!['RUNNING', 'FAILED', 'CANCELLED'].includes(d.status) && (
                        <button
                          onClick={() => cancelMutation.mutate(d.id)}
                          title="Cancel"
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-500/10 hover:text-rose-500"
                        >
                          <XCircle className="h-4 w-4" />
                        </button>
                      )}
                      <button
                        onClick={() => retryMutation.mutate(d.id)}
                        title="Retry deployment"
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white"
                      >
                        <RefreshCw className="h-4 w-4" />
                      </button>
                      {d.imageTag && (
                        <button
                          onClick={() => rollbackMutation.mutate(d.id)}
                          title="Rollback to this version"
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-brand-500/10 hover:text-brand-500"
                        >
                          <RotateCcw className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
