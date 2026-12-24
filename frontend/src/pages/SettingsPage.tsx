import React, { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Github, CheckCircle2, Sun, Moon, Save } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useTheme } from '../contexts/ThemeContext';
import { useToast } from '../contexts/ToastContext';
import { apiFetch } from '../lib/api';

export function SettingsPage() {
  const { user, refreshUser } = useAuth();
  const { theme, setTheme } = useTheme();
  const { toast } = useToast();

  const [name, setName] = useState(user?.name || '');
  const [defaultProvider, setDefaultProvider] = useState(user?.defaultProvider || 'LOCAL_DOCKER');

  const { data: ghStatus, refetch: refetchGh } = useQuery({
    queryKey: ['github-status'],
    queryFn: () => apiFetch<{ connected: boolean; oauthConfigured: boolean; account: any }>('/github/status'),
  });

  const updateProfileMutation = useMutation({
    mutationFn: () =>
      apiFetch('/users/profile', {
        method: 'PATCH',
        body: JSON.stringify({ name, themePreference: theme, defaultProvider }),
      }),
    onSuccess: () => {
      refreshUser();
      toast({ title: 'Settings saved' });
    },
  });

  const connectGitHub = async () => {
    try {
      const res = await apiFetch<{ url: string }>('/github/authorize');
      window.location.href = res.url;
    } catch (err) {
      toast({
        title: 'GitHub OAuth not configured',
        description: err instanceof Error ? err.message : 'Set GITHUB_CLIENT_ID and GITHUB_CLIENT_SECRET in .env',
        variant: 'error',
      });
    }
  };

  const disconnectGitHub = async () => {
    await apiFetch('/github/disconnect', { method: 'DELETE' });
    refetchGh();
    refreshUser();
    toast({ title: 'GitHub disconnected' });
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h2 className="text-lg font-semibold text-slate-900 dark:text-white">Settings</h2>
        <p className="text-xs text-slate-500 dark:text-slate-400">Manage your profile, GitHub integration, and preferences.</p>
      </div>

      {/* Profile */}
      <div className="rounded-2xl border bg-white dark:bg-[#0A0A0A] p-6 space-y-4">
        <h3 className="text-sm font-semibold">Profile & Deployment Preferences</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium mb-1.5">Full Name</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded-xl border bg-slate-50 dark:bg-black px-3 py-2 text-sm outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1.5">Default Cloud Provider</label>
            <select
              value={defaultProvider}
              onChange={(e) => setDefaultProvider(e.target.value)}
              className="w-full rounded-xl border bg-slate-50 dark:bg-black px-3 py-2 text-sm outline-none"
            >
              <option value="LOCAL_DOCKER">Local Docker</option>
              <option value="AWS_ECS">AWS ECS Fargate</option>
            </select>
          </div>
        </div>

        <div className="flex items-center justify-between pt-2">
          <div className="flex items-center gap-2">
            <span className="text-xs font-medium text-slate-500">Theme:</span>
            <button
              type="button"
              onClick={() => setTheme('dark')}
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium border ${
                theme === 'dark' ? 'bg-brand-500 text-white border-brand-500' : ''
              }`}
            >
              <Moon className="h-3.5 w-3.5" /> Dark
            </button>
            <button
              type="button"
              onClick={() => setTheme('light')}
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium border ${
                theme === 'light' ? 'bg-brand-500 text-white border-brand-500' : ''
              }`}
            >
              <Sun className="h-3.5 w-3.5" /> Light
            </button>
          </div>

          <button
            onClick={() => updateProfileMutation.mutate()}
            className="inline-flex items-center gap-1.5 rounded-full bg-slate-900 dark:bg-white dark:text-black dark:hover:bg-neutral-200 px-4 py-2 text-xs font-semibold text-white"
          >
            <Save className="h-3.5 w-3.5" /> Save Changes
          </button>
        </div>
      </div>

      {/* GitHub Integration */}
      <div className="rounded-2xl border bg-white dark:bg-[#0A0A0A] p-6 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-100 dark:bg-slate-800">
            <Github className="h-5 w-5" />
          </div>
          <div>
            <h3 className="text-sm font-semibold">GitHub Integration</h3>
            {ghStatus?.connected ? (
              <p className="text-xs text-emerald-500 inline-flex items-center gap-1 mt-0.5">
                <CheckCircle2 className="h-3.5 w-3.5" /> Connected as @{ghStatus.account?.username}
              </p>
            ) : (
              <p className="text-xs text-slate-500 mt-0.5">
                {ghStatus?.oauthConfigured
                  ? 'Connect your GitHub account to import repositories and enable webhooks.'
                  : 'Set GITHUB_CLIENT_ID & GITHUB_CLIENT_SECRET in .env to enable OAuth.'}
              </p>
            )}
          </div>
        </div>

        {ghStatus?.connected ? (
          <button
            onClick={disconnectGitHub}
            className="rounded-full border border-rose-500/30 px-4 py-2 text-xs font-medium text-rose-500 hover:bg-rose-500/10"
          >
            Disconnect
          </button>
        ) : (
          <button
            onClick={connectGitHub}
            className="rounded-full bg-slate-900 dark:bg-white dark:text-black dark:hover:bg-neutral-200 px-4 py-2 text-xs font-semibold text-white"
          >
            Connect GitHub
          </button>
        )}
      </div>
    </div>
  );
}
