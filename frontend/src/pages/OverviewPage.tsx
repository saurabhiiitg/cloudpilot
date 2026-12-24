import React from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  FolderGit2,
  Activity,
  AlertTriangle,
  Box,
  Cloud,
  CheckCircle2,
  ArrowUpRight,
  Rocket,
} from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
import { apiFetch } from '../lib/api';
import { StatusBadge } from '../components/ui/StatusBadge';
import { Skeleton } from '../components/ui/Skeleton';
import { EmptyState } from '../components/ui/EmptyState';

interface OverviewResponse {
  metrics: {
    totalProjects: number;
    activeDeployments: number;
    failedDeployments: number;
    runningContainers: number;
    connectedProviders: number;
    successRate: number;
  };
  analytics: Array<{ date: string; successful: number; failed: number; total: number }>;
  recentDeployments: Array<{
    id: string;
    status: string;
    provider: string;
    branch: string;
    commitSha: string | null;
    url: string | null;
    createdAt: string;
    project: { id: string; name: string; framework: string };
  }>;
}

export function OverviewPage() {
  const { data, isLoading, isError, error } = useQuery({
    queryKey: ['monitoring-overview'],
    queryFn: () => apiFetch<OverviewResponse>('/monitoring/overview'),
    refetchInterval: 10000,
  });

  if (isLoading) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-28 rounded-2xl" />
          ))}
        </div>
        <Skeleton className="h-72 rounded-2xl" />
      </div>
    );
  }

  if (isError) {
    return (
      <div className="rounded-2xl border border-rose-500/30 bg-rose-500/5 p-6 text-sm text-rose-500">
        Failed to load dashboard metrics: {error instanceof Error ? error.message : 'Unknown error'}
      </div>
    );
  }

  const metrics = data?.metrics;
  const kpis = [
    { label: 'Total Projects', value: metrics?.totalProjects ?? 0, icon: FolderGit2, color: 'text-brand-500' },
    { label: 'Active Deployments', value: metrics?.activeDeployments ?? 0, icon: Activity, color: 'text-amber-500' },
    { label: 'Failed Deployments', value: metrics?.failedDeployments ?? 0, icon: AlertTriangle, color: 'text-rose-500' },
    { label: 'Running Containers', value: metrics?.runningContainers ?? 0, icon: Box, color: 'text-emerald-500' },
    { label: 'Connected Providers', value: metrics?.connectedProviders ?? 1, icon: Cloud, color: 'text-sky-500' },
    { label: 'Success Rate', value: `${metrics?.successRate ?? 0}%`, icon: CheckCircle2, color: 'text-emerald-500' },
  ];

  return (
    <div className="space-y-6">
      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
        {kpis.map((kpi) => {
          const Icon = kpi.icon;
          return (
            <div
              key={kpi.label}
              className="rounded-2xl border dark:border-neutral-800 bg-white dark:bg-[#0A0A0A] p-4 shadow-sm transition hover:border-slate-300 dark:hover:border-neutral-700"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-500 dark:text-slate-400">{kpi.label}</span>
                <Icon className={`h-4 w-4 ${kpi.color}`} />
              </div>
              <p className="mt-3 text-2xl font-bold tracking-tight text-slate-900 dark:text-white">{kpi.value}</p>
            </div>
          );
        })}
      </div>

      {/* Deployment Analytics Chart */}
      <div className="rounded-2xl border dark:border-neutral-800 bg-white dark:bg-[#0A0A0A] p-5 shadow-sm">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Deployment Activity (Last 14 Days)</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">Real-time execution metrics from PostgreSQL</p>
          </div>
          <Link
            to="/deploy"
            className="inline-flex items-center gap-1.5 rounded-full bg-brand-500/10 px-3 py-1 text-xs font-semibold text-brand-600 dark:text-brand-400 hover:bg-brand-500/20 transition"
          >
            <Rocket className="h-3.5 w-3.5" />
            New Deployment
          </Link>
        </div>

        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={data?.analytics || []}>
              <defs>
                <linearGradient id="gradSuccess" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#10B981" stopOpacity={0.3} />
                  <stop offset="95%" stopColor="#10B981" stopOpacity={0} />
                </linearGradient>
                <linearGradient id="gradFail" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#F43F5E" stopOpacity={0.3} />
                  <stop offset="95%" stopColor="#F43F5E" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.2} />
              <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#94A3B8' }} axisLine={false} tickLine={false} />
              <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#94A3B8' }} axisLine={false} tickLine={false} />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#111827',
                  borderColor: '#1F2937',
                  borderRadius: '12px',
                  fontSize: '12px',
                  color: '#F8FAFC',
                }}
              />
              <Area type="monotone" dataKey="successful" name="Successful" stroke="#10B981" fill="url(#gradSuccess)" strokeWidth={2} />
              <Area type="monotone" dataKey="failed" name="Failed" stroke="#F43F5E" fill="url(#gradFail)" strokeWidth={2} />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Recent Deployments */}
      <div className="rounded-2xl border dark:border-neutral-800 bg-white dark:bg-[#0A0A0A] shadow-sm overflow-hidden">
        <div className="flex items-center justify-between border-b px-5 py-4">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Recent Deployments</h2>
          <Link to="/deployments" className="text-xs font-medium text-brand-500 hover:underline">
            View all
          </Link>
        </div>

        {!data?.recentDeployments?.length ? (
          <div className="p-6">
            <EmptyState
              icon={Rocket}
              title="No deployments yet"
              description="Create a project and launch your first Docker or AWS ECS deployment."
              action={
                <Link
                  to="/deploy"
                  className="inline-flex items-center gap-1.5 rounded-full bg-brand-500 px-4 py-2 text-xs font-semibold text-white hover:bg-brand-600 transition"
                >
                  Start Deployment
                </Link>
              }
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b bg-slate-50/70 dark:bg-black/50 text-xs font-medium text-slate-500 dark:text-slate-400">
                <tr>
                  <th className="px-5 py-3">Project</th>
                  <th className="px-5 py-3">Branch</th>
                  <th className="px-5 py-3">Provider</th>
                  <th className="px-5 py-3">Status</th>
                  <th className="px-5 py-3">Endpoint</th>
                  <th className="px-5 py-3 text-right">Created</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {data.recentDeployments.map((dep) => (
                  <tr key={dep.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/30 transition">
                    <td className="px-5 py-3.5 font-medium">
                      <Link to={`/deployments/${dep.id}`} className="text-slate-900 dark:text-white hover:text-brand-500">
                        {dep.project.name}
                      </Link>
                    </td>
                    <td className="px-5 py-3.5 font-mono text-xs text-slate-500 dark:text-slate-400">{dep.branch}</td>
                    <td className="px-5 py-3.5 text-xs text-slate-600 dark:text-slate-300">{dep.provider}</td>
                    <td className="px-5 py-3.5">
                      <StatusBadge status={dep.status} />
                    </td>
                    <td className="px-5 py-3.5 text-xs">
                      {dep.url ? (
                        <a
                          href={dep.url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-brand-500 hover:underline"
                        >
                          {dep.url} <ArrowUpRight className="h-3 w-3" />
                        </a>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                    <td className="px-5 py-3.5 text-right text-xs text-slate-500 dark:text-slate-400">
                      {new Date(dep.createdAt).toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
