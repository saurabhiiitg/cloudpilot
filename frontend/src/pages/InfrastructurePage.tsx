import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Server, Trash2, Cpu, HardDrive } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { useToast } from '../contexts/ToastContext';
import { StatusBadge } from '../components/ui/StatusBadge';
import { EmptyState } from '../components/ui/EmptyState';
import { Skeleton } from '../components/ui/Skeleton';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';

export function InfrastructurePage() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [destroyTarget, setDestroyTarget] = useState<any>(null);

  const { data, isLoading } = useQuery({
    queryKey: ['infrastructure'],
    queryFn: () => apiFetch<{ resources: any[] }>('/monitoring/infrastructure'),
    refetchInterval: 8000,
  });

  const destroyMutation = useMutation({
    mutationFn: (id: string) => apiFetch(`/monitoring/infrastructure/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      toast({ title: 'Infrastructure termination queued' });
      queryClient.invalidateQueries({ queryKey: ['infrastructure'] });
      setDestroyTarget(null);
    },
    onError: (err) => {
      toast({ title: 'Failed to destroy resource', description: err instanceof Error ? err.message : 'Error', variant: 'error' });
    },
  });

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-semibold text-slate-900 dark:text-white">Infrastructure Management</h2>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Inspect running containers, ECS services, CPU/memory metrics, and manage resource lifecycle.
        </p>
      </div>

      {isLoading ? (
        <Skeleton className="h-64 rounded-2xl" />
      ) : !data?.resources?.length ? (
        <EmptyState
          icon={Server}
          title="No active infrastructure resources"
          description="Provisioned Docker containers and AWS ECS services will appear here once deployed."
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {data.resources.map((r) => (
            <div key={r.id} className="rounded-2xl border bg-white dark:bg-[#0A0A0A] p-5 shadow-sm space-y-4">
              <div className="flex items-start justify-between">
                <div>
                  <p className="text-sm font-semibold">{r.name}</p>
                  <p className="text-xs font-mono text-slate-400 mt-0.5">
                    {r.provider} · {r.resourceType} · {r.region}
                  </p>
                </div>
                <StatusBadge status={r.status} />
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="flex items-center gap-2 rounded-xl bg-slate-50 dark:bg-black p-3">
                  <Cpu className="h-4 w-4 text-brand-500" />
                  <div>
                    <span className="text-slate-400 block">CPU Usage</span>
                    <span className="font-semibold">{r.cpuUsage != null ? `${r.cpuUsage.toFixed(1)}%` : 'N/A'}</span>
                  </div>
                </div>
                <div className="flex items-center gap-2 rounded-xl bg-slate-50 dark:bg-black p-3">
                  <HardDrive className="h-4 w-4 text-emerald-500" />
                  <div>
                    <span className="text-slate-400 block">Memory</span>
                    <span className="font-semibold">{r.memoryUsage != null ? `${r.memoryUsage.toFixed(1)} MB` : 'N/A'}</span>
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between border-t pt-3 text-xs">
                <span className="font-mono text-slate-400 truncate max-w-[200px]">{r.resourceId}</span>
                <button
                  onClick={() => setDestroyTarget(r)}
                  className="inline-flex items-center gap-1 rounded-full border border-rose-500/30 px-3 py-1 text-xs font-medium text-rose-500 hover:bg-rose-500/10"
                >
                  <Trash2 className="h-3.5 w-3.5" /> Destroy
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(destroyTarget)}
        title={`Destroy ${destroyTarget?.name}?`}
        description="This will stop and remove the running container or run Terraform destroy for cloud resources. This action cannot be undone."
        confirmLabel="Destroy Resource"
        loading={destroyMutation.isPending}
        onConfirm={() => destroyTarget && destroyMutation.mutate(destroyTarget.id)}
        onCancel={() => setDestroyTarget(null)}
      />
    </div>
  );
}
