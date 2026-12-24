import React from 'react';

const STATUS_STYLES: Record<string, { bg: string; dot: string; label: string }> = {
  RUNNING: {
    bg: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20',
    dot: 'bg-emerald-500',
    label: 'Running',
  },
  ACTIVE: {
    bg: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20',
    dot: 'bg-emerald-500',
    label: 'Active',
  },
  CONNECTED: {
    bg: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20',
    dot: 'bg-emerald-500',
    label: 'Connected',
  },
  QUEUED: {
    bg: 'bg-slate-500/10 text-slate-600 dark:text-slate-300 border-slate-500/20',
    dot: 'bg-slate-400',
    label: 'Queued',
  },
  CLONING: {
    bg: 'bg-sky-500/10 text-sky-600 dark:text-sky-400 border-sky-500/20',
    dot: 'bg-sky-500 animate-pulse',
    label: 'Cloning',
  },
  BUILDING: {
    bg: 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20',
    dot: 'bg-amber-500 animate-pulse',
    label: 'Building',
  },
  PUSHING_IMAGE: {
    bg: 'bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border-indigo-500/20',
    dot: 'bg-indigo-500 animate-pulse',
    label: 'Pushing Image',
  },
  PROVISIONING: {
    bg: 'bg-violet-500/10 text-violet-600 dark:text-violet-400 border-violet-500/20',
    dot: 'bg-violet-500 animate-pulse',
    label: 'Provisioning',
  },
  DEPLOYING: {
    bg: 'bg-brand-500/10 text-brand-600 dark:text-brand-400 border-brand-500/20',
    dot: 'bg-brand-500 animate-pulse',
    label: 'Deploying',
  },
  FAILED: {
    bg: 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/20',
    dot: 'bg-rose-500',
    label: 'Failed',
  },
  CANCELLED: {
    bg: 'bg-slate-500/10 text-slate-500 dark:text-slate-400 border-slate-500/20',
    dot: 'bg-slate-400',
    label: 'Cancelled',
  },
  COMING_SOON: {
    bg: 'bg-slate-500/10 text-slate-500 dark:text-slate-400 border-slate-500/20',
    dot: 'bg-slate-400',
    label: 'Coming Soon',
  },
  AVAILABLE: {
    bg: 'bg-brand-500/10 text-brand-600 dark:text-brand-400 border-brand-500/20',
    dot: 'bg-brand-500',
    label: 'Available',
  },
};

export function StatusBadge({ status }: { status: string }) {
  const cfg = STATUS_STYLES[status] || {
    bg: 'bg-slate-500/10 text-slate-500 border-slate-500/20',
    dot: 'bg-slate-400',
    label: status,
  };

  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium ${cfg.bg}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${cfg.dot}`} />
      {cfg.label}
    </span>
  );
}
