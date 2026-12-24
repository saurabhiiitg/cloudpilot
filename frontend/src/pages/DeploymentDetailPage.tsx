import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, ExternalLink, RefreshCw, RotateCcw, Terminal, XCircle } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { getSocket } from '../lib/socket';
import { useToast } from '../contexts/ToastContext';
import { StatusBadge } from '../components/ui/StatusBadge';
import { Skeleton } from '../components/ui/Skeleton';

interface LogEntry {
  id?: string;
  level: string;
  stage: string;
  message: string;
  timestamp: string;
}

export function DeploymentDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const logEndRef = useRef<HTMLDivElement | null>(null);
  const [liveLogs, setLiveLogs] = useState<LogEntry[]>([]);

  const { data, isLoading } = useQuery({
    queryKey: ['deployment', id],
    queryFn: () => apiFetch<{ deployment: any }>(`/deployments/${id}`),
    refetchInterval: 4000,
  });

  useEffect(() => {
    if (data?.deployment?.logs) {
      setLiveLogs(data.deployment.logs);
    }
  }, [data?.deployment?.logs]);

  useEffect(() => {
    if (!id) return;
    const socket = getSocket();
    socket.emit('subscribe:deployment', id);

    const onLog = (entry: LogEntry) => {
      setLiveLogs((prev) => [...prev, entry]);
    };

    const onStatus = () => {
      queryClient.invalidateQueries({ queryKey: ['deployment', id] });
    };

    socket.on('deployment:log', onLog);
    socket.on('deployment:status', onStatus);

    return () => {
      socket.emit('unsubscribe:deployment', id);
      socket.off('deployment:log', onLog);
      socket.off('deployment:status', onStatus);
    };
  }, [id, queryClient]);

  useEffect(() => {
    logEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [liveLogs]);

  const retryMutation = useMutation({
    mutationFn: () => apiFetch<{ deployment: { id: string } }>(`/deployments/${id}/retry`, { method: 'POST' }),
    onSuccess: (res) => {
      toast({ title: 'Retry queued' });
      navigate(`/deployments/${res.deployment.id}`);
    },
  });

  const cancelMutation = useMutation({
    mutationFn: () => apiFetch(`/deployments/${id}/cancel`, { method: 'POST' }),
    onSuccess: () => {
      toast({ title: 'Deployment cancelled' });
      queryClient.invalidateQueries({ queryKey: ['deployment', id] });
    },
  });

  const rollbackMutation = useMutation({
    mutationFn: () => apiFetch<{ deployment: { id: string } }>(`/deployments/${id}/rollback`, { method: 'POST' }),
    onSuccess: (res) => {
      toast({ title: 'Rollback queued' });
      navigate(`/deployments/${res.deployment.id}`);
    },
  });

  if (isLoading) return <Skeleton className="h-96 rounded-2xl" />;
  const dep = data?.deployment;
  if (!dep) return <div className="text-sm text-rose-500">Deployment not found.</div>;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Link to="/deployments" className="rounded-xl border p-2 hover:bg-slate-100 dark:hover:bg-slate-800">
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <div>
            <div className="flex items-center gap-2.5">
              <h2 className="text-lg font-semibold">{dep.project?.name}</h2>
              <StatusBadge status={dep.status} />
            </div>
            <p className="text-xs font-mono text-slate-500 mt-0.5">
              ID: {dep.id} · {dep.provider} · {dep.branch} {dep.commitSha ? `@ ${dep.commitSha.slice(0, 7)}` : ''}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {dep.url && (
            <a
              href={dep.url}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 rounded-full bg-emerald-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
            >
              Visit App <ExternalLink className="h-3.5 w-3.5" />
            </a>
          )}
          {!['RUNNING', 'FAILED', 'CANCELLED'].includes(dep.status) && (
            <button
              onClick={() => cancelMutation.mutate()}
              className="inline-flex items-center gap-1.5 rounded-full border border-rose-500/30 px-3.5 py-1.5 text-xs font-medium text-rose-500 hover:bg-rose-500/10"
            >
              <XCircle className="h-3.5 w-3.5" /> Cancel
            </button>
          )}
          <button
            onClick={() => retryMutation.mutate()}
            className="inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <RefreshCw className="h-3.5 w-3.5" /> Retry
          </button>
          {dep.imageTag && (
            <button
              onClick={() => rollbackMutation.mutate()}
              className="inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <RotateCcw className="h-3.5 w-3.5" /> Rollback to This
            </button>
          )}
        </div>
      </div>

      {/* Metadata Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="rounded-2xl border bg-white dark:bg-[#0A0A0A] p-4">
          <span className="text-xs text-slate-400">Image Tag</span>
          <p className="mt-1 font-mono text-xs truncate">{dep.imageTag || 'Pending build'}</p>
        </div>
        <div className="rounded-2xl border bg-white dark:bg-[#0A0A0A] p-4">
          <span className="text-xs text-slate-400">Environment</span>
          <p className="mt-1 text-xs font-semibold">{dep.environment}</p>
        </div>
        <div className="rounded-2xl border bg-white dark:bg-[#0A0A0A] p-4">
          <span className="text-xs text-slate-400">Build Duration</span>
          <p className="mt-1 text-xs font-semibold">{dep.buildDurationMs ? `${(dep.buildDurationMs / 1000).toFixed(1)}s` : 'In progress'}</p>
        </div>
        <div className="rounded-2xl border bg-white dark:bg-[#0A0A0A] p-4">
          <span className="text-xs text-slate-400">Config Version</span>
          <p className="mt-1 text-xs font-semibold">v{dep.configuration?.version ?? 1}</p>
        </div>
      </div>

      {/* Live Logs Console */}
      <div className="rounded-2xl border bg-black text-slate-200 overflow-hidden shadow-lg">
        <div className="flex items-center justify-between border-b border-slate-800 px-4 py-3">
          <div className="flex items-center gap-2 text-xs font-semibold">
            <Terminal className="h-4 w-4 text-brand-400" />
            Live Deployment Logs
          </div>
          <span className="text-[11px] text-slate-400">Secrets & tokens automatically redacted</span>
        </div>
        <div className="h-[420px] overflow-y-auto p-4 font-mono text-xs space-y-1.5">
          {liveLogs.length === 0 ? (
            <div className="text-slate-500">Waiting for worker logs...</div>
          ) : (
            liveLogs.map((log, idx) => (
              <div key={log.id || idx} className="flex items-start gap-2.5 leading-relaxed">
                <span className="text-slate-500 shrink-0">{new Date(log.timestamp).toLocaleTimeString()}</span>
                <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] text-brand-300 shrink-0">{log.stage}</span>
                <span
                  className={
                    log.level === 'ERROR'
                      ? 'text-rose-400'
                      : log.level === 'SUCCESS'
                      ? 'text-emerald-400'
                      : log.level === 'WARN'
                      ? 'text-amber-400'
                      : 'text-slate-200'
                  }
                >
                  {log.message}
                </span>
              </div>
            ))
          )}
          <div ref={logEndRef} />
        </div>
      </div>
    </div>
  );
}
