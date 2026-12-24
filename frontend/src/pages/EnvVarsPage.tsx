import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { KeyRound, Plus, Trash2, Lock } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { useToast } from '../contexts/ToastContext';
import { EmptyState } from '../components/ui/EmptyState';

export function EnvVarsPage() {
  const [searchParams] = useSearchParams();
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const [projectId, setProjectId] = useState(searchParams.get('projectId') || '');
  const [environment, setEnvironment] = useState<'DEVELOPMENT' | 'STAGING' | 'PRODUCTION'>('DEVELOPMENT');
  const [key, setKey] = useState('');
  const [value, setValue] = useState('');
  const [isSecret, setIsSecret] = useState(true);

  const { data: projectsData } = useQuery({
    queryKey: ['projects'],
    queryFn: () => apiFetch<{ projects: any[] }>('/projects'),
  });

  useEffect(() => {
    if (!projectId && projectsData?.projects?.length) {
      setProjectId(projectsData.projects[0].id);
    }
  }, [projectsData, projectId]);

  const { data: envData } = useQuery({
    queryKey: ['env-vars', projectId],
    queryFn: () => apiFetch<{ variables: any[] }>(`/env-vars/${projectId}`),
    enabled: Boolean(projectId),
  });

  const addMutation = useMutation({
    mutationFn: () =>
      apiFetch('/env-vars', {
        method: 'POST',
        body: JSON.stringify({ projectId, environment, key, value, isSecret }),
      }),
    onSuccess: () => {
      setKey('');
      setValue('');
      queryClient.invalidateQueries({ queryKey: ['env-vars', projectId] });
      toast({ title: 'Environment variable saved (AES-256-GCM encrypted)' });
    },
    onError: (err) => {
      toast({ title: 'Error', description: err instanceof Error ? err.message : 'Failed', variant: 'error' });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => apiFetch(`/env-vars/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['env-vars', projectId] });
      toast({ title: 'Variable deleted' });
    },
  });

  const filtered = envData?.variables?.filter((v) => v.environment === environment) || [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-slate-900 dark:text-white">Environment Variables</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Secrets are encrypted at rest with AES-256-GCM and never exposed in logs or API responses.
          </p>
        </div>

        <select
          value={projectId}
          onChange={(e) => setProjectId(e.target.value)}
          className="rounded-xl border bg-white dark:bg-[#0A0A0A] px-3.5 py-2 text-xs font-medium outline-none"
        >
          <option value="">Select Project...</option>
          {projectsData?.projects?.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      </div>

      {/* Environment Tabs */}
      <div className="flex gap-2">
        {(['DEVELOPMENT', 'STAGING', 'PRODUCTION'] as const).map((env) => (
          <button
            key={env}
            onClick={() => setEnvironment(env)}
            className={`rounded-full px-4 py-1.5 text-xs font-semibold transition ${
              environment === env
                ? 'bg-brand-500 text-white'
                : 'bg-white dark:bg-[#0A0A0A] border text-slate-500 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            {env}
          </button>
        ))}
      </div>

      {projectId ? (
        <>
          {/* Add Form */}
          <div className="rounded-2xl border bg-white dark:bg-[#0A0A0A] p-4 flex flex-wrap items-center gap-3">
            <input
              type="text"
              placeholder="DATABASE_URL"
              value={key}
              onChange={(e) => setKey(e.target.value.toUpperCase())}
              className="flex-1 min-w-[160px] rounded-xl border bg-slate-50 dark:bg-black px-3 py-2 text-xs font-mono outline-none"
            />
            <input
              type={isSecret ? 'password' : 'text'}
              placeholder="Value"
              value={value}
              onChange={(e) => setValue(e.target.value)}
              className="flex-[2] min-w-[200px] rounded-xl border bg-slate-50 dark:bg-black px-3 py-2 text-xs outline-none"
            />
            <label className="inline-flex items-center gap-1.5 text-xs text-slate-500">
              <input type="checkbox" checked={isSecret} onChange={(e) => setIsSecret(e.target.checked)} />
              Secret
            </label>
            <button
              onClick={() => addMutation.mutate()}
              disabled={!key || !value || addMutation.isPending}
              className="inline-flex items-center gap-1.5 rounded-full bg-slate-900 dark:bg-white dark:text-black dark:hover:bg-neutral-200 px-4 py-2 text-xs font-semibold text-white disabled:opacity-50"
            >
              <Plus className="h-3.5 w-3.5" /> Save Variable
            </button>
          </div>

          {/* Variables List */}
          {filtered.length === 0 ? (
            <EmptyState
              icon={KeyRound}
              title={`No ${environment} variables`}
              description="Add environment variables above to inject them securely into your containers."
            />
          ) : (
            <div className="rounded-2xl border bg-white dark:bg-[#0A0A0A] divide-y">
              {filtered.map((v) => (
                <div key={v.id} className="flex items-center justify-between px-5 py-3.5">
                  <div className="flex items-center gap-3">
                    <Lock className="h-3.5 w-3.5 text-slate-400" />
                    <span className="font-mono text-xs font-semibold">{v.key}</span>
                  </div>
                  <div className="flex items-center gap-4">
                    <span className="font-mono text-xs text-slate-400">{v.valuePreview}</span>
                    <button
                      onClick={() => deleteMutation.mutate(v.id)}
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-500/10 hover:text-rose-500"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </>
      ) : (
        <EmptyState icon={KeyRound} title="Select a project" description="Create a project first to manage its environment variables." />
      )}
    </div>
  );
}
