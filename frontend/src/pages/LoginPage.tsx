import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Layers, Github, ArrowRight, Loader2 } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { apiFetch } from '../lib/api';

export function LoginPage() {
  const { login, register } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();

  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      if (mode === 'login') {
        await login(email, password);
      } else {
        await register(name, email, password);
      }
      navigate('/');
    } catch (err) {
      toast({
        title: mode === 'login' ? 'Sign in failed' : 'Registration failed',
        description: err instanceof Error ? err.message : 'Please check your credentials',
        variant: 'error',
      });
    } finally {
      setLoading(false);
    }
  };

  const handleGitHubOAuth = async () => {
    try {
      const data = await apiFetch<{ url: string }>('/github/authorize');
      window.location.href = data.url;
    } catch (err) {
      toast({
        title: 'GitHub OAuth unavailable',
        description: err instanceof Error ? err.message : 'Configure GITHUB_CLIENT_ID in .env',
        variant: 'error',
      });
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#F8FAFC] dark:bg-black p-4">
      <div className="w-full max-w-md rounded-2xl border dark:border-neutral-800 bg-white dark:bg-[#0A0A0A] p-8 shadow-xl">
        <div className="flex items-center gap-3 mb-6">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-500 text-white shadow-md shadow-brand-500/30">
            <Layers className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-slate-900 dark:text-white">CloudPilot</h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">Multi-Cloud Deployment Platform</p>
          </div>
        </div>

        <div className="flex rounded-xl bg-slate-100 dark:bg-slate-800/70 p-1 mb-6">
          <button
            type="button"
            onClick={() => setMode('login')}
            className={`flex-1 rounded-lg py-1.5 text-xs font-semibold transition ${
              mode === 'login'
                ? 'bg-white dark:bg-[#0A0A0A] text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => setMode('register')}
            className={`flex-1 rounded-lg py-1.5 text-xs font-semibold transition ${
              mode === 'register'
                ? 'bg-white dark:bg-[#0A0A0A] text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            Create Account
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === 'register' && (
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">Full Name</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Alex Rivera"
                className="w-full rounded-xl border bg-slate-50 dark:bg-black px-3.5 py-2.5 text-sm outline-none focus:border-brand-500 transition"
              />
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">Email Address</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="developer@company.com"
              className="w-full rounded-xl border bg-slate-50 dark:bg-black px-3.5 py-2.5 text-sm outline-none focus:border-brand-500 transition"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">Password</label>
            <input
              type="password"
              required
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full rounded-xl border bg-slate-50 dark:bg-black px-3.5 py-2.5 text-sm outline-none focus:border-brand-500 transition"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="flex w-full items-center justify-center gap-2 rounded-full bg-slate-900 dark:bg-white py-2.5 text-sm font-semibold text-white dark:text-black hover:bg-slate-800 dark:hover:bg-neutral-200 transition disabled:opacity-50"
          >
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <ArrowRight className="h-4 w-4" />}
            {mode === 'login' ? 'Sign In' : 'Create Account'}
          </button>
        </form>

        <div className="my-5 flex items-center gap-3">
          <div className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
          <span className="text-[11px] uppercase tracking-wider text-slate-400">or</span>
          <div className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
        </div>

        <button
          type="button"
          onClick={handleGitHubOAuth}
          className="flex w-full items-center justify-center gap-2 rounded-full border bg-white dark:bg-black py-2.5 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition"
        >
          <Github className="h-4 w-4" />
          Continue with GitHub
        </button>
      </div>
    </div>
  );
}
