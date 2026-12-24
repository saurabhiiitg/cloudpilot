import React, { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Check, ChevronLeft, ChevronRight, Rocket, Loader2, Cloud, KeyRound, FileCode2 } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { useToast } from '../contexts/ToastContext';

const STEPS = [
  'Project & Repo',
  'Branch',
  'Environment',
  'Build Settings',
  'Cloud Provider',
  'Env Variables',
  'Review',
  'Launch',
];

export function DeployWizardPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { toast } = useToast();

  const [step, setStep] = useState(0);
  const [projectId, setProjectId] = useState(searchParams.get('projectId') || '');
  const [branch, setBranch] = useState('main');
  const [environment, setEnvironment] = useState<'DEVELOPMENT' | 'STAGING' | 'PRODUCTION'>('PRODUCTION');
  const [buildCommand, setBuildCommand] = useState('');
  const [startCommand, setStartCommand] = useState('');
  const [dockerfilePath, setDockerfilePath] = useState('Dockerfile');
  const [port, setPort] = useState(3000);
  const [provider, setProvider] = useState<'LOCAL_DOCKER' | 'AWS_ECS' | 'AZURE_CONTAINER_APPS' | 'GCP_CLOUD_RUN'>('LOCAL_DOCKER');
  const [region, setRegion] = useState('local');
  const [cpu, setCpu] = useState('256');
  const [memory, setMemory] = useState('512');

  const [newEnvKey, setNewEnvKey] = useState('');
  const [newEnvVal, setNewEnvVal] = useState('');

  const { data: projectsData } = useQuery({
    queryKey: ['projects'],
    queryFn: () => apiFetch<{ projects: any[] }>('/projects'),
  });

  const selectedProject = projectsData?.projects?.find((p) => p.id === projectId);

  const { data: branchesData } = useQuery({
    queryKey: ['wizard-branches', selectedProject?.repository?.fullName],
    queryFn: () => {
      const [owner, repo] = selectedProject.repository.fullName.split('/');
      return apiFetch<{ branches: Array<{ name: string }> }>(`/github/repos/${owner}/${repo}/branches`);
    },
    enabled: Boolean(selectedProject?.repository?.fullName),
  });

  const { data: envVarsData, refetch: refetchEnvVars } = useQuery({
    queryKey: ['wizard-env', projectId],
    queryFn: () => apiFetch<{ variables: any[] }>(`/env-vars/${projectId}`),
    enabled: Boolean(projectId),
  });

  const addEnvMutation = useMutation({
    mutationFn: () =>
      apiFetch('/env-vars', {
        method: 'POST',
        body: JSON.stringify({ projectId, environment, key: newEnvKey, value: newEnvVal, isSecret: true }),
      }),
    onSuccess: () => {
      setNewEnvKey('');
      setNewEnvVal('');
      refetchEnvVars();
      toast({ title: 'Environment variable saved (encrypted)' });
    },
    onError: (err) => {
      toast({ title: 'Failed to save variable', description: err instanceof Error ? err.message : 'Error', variant: 'error' });
    },
  });

  const deployMutation = useMutation({
    mutationFn: () =>
      apiFetch<{ deployment: { id: string } }>('/deployments', {
        method: 'POST',
        body: JSON.stringify({
          projectId,
          branch,
          environment,
          provider,
          buildCommand: buildCommand || null,
          startCommand: startCommand || null,
          dockerfilePath,
          port: Number(port),
          cpu,
          memory,
          region: provider === 'LOCAL_DOCKER' ? 'local' : region,
        }),
      }),
    onSuccess: (data) => {
      toast({ title: 'Deployment queued!', description: 'Streaming live build & runtime logs.' });
      navigate(`/deployments/${data.deployment.id}`);
    },
    onError: (err) => {
      toast({ title: 'Deployment failed to start', description: err instanceof Error ? err.message : 'Error', variant: 'error' });
    },
  });

  const handleProjectSelect = (id: string) => {
    setProjectId(id);
    const p = projectsData?.projects?.find((item) => item.id === id);
    if (p) {
      setBranch(p.defaultBranch || 'main');
      setPort(p.port || 3000);
      setBuildCommand(p.buildCommand || '');
      setStartCommand(p.startCommand || '');
      setDockerfilePath(p.dockerfilePath || 'Dockerfile');
    }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <h2 className="text-lg font-semibold text-slate-900 dark:text-white">New Deployment Wizard</h2>
        <p className="text-xs text-slate-500 dark:text-slate-400">Configure and launch a containerized deployment.</p>
      </div>

      {/* Stepper */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-2">
        {STEPS.map((label, idx) => (
          <button
            key={label}
            onClick={() => idx <= step && setStep(idx)}
            className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium whitespace-nowrap transition ${
              idx === step
                ? 'bg-brand-500 text-white shadow-sm'
                : idx < step
                ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                : 'bg-white dark:bg-[#0A0A0A] border text-slate-400'
            }`}
          >
            {idx < step ? <Check className="h-3 w-3" /> : <span>{idx + 1}.</span>}
            {label}
          </button>
        ))}
      </div>

      {/* Step Card */}
      <div className="rounded-2xl border bg-white dark:bg-[#0A0A0A] p-6 shadow-sm space-y-5">
        {step === 0 && (
          <div className="space-y-3">
            <h3 className="text-sm font-semibold">Step 1: Select Project & Repository</h3>
            <select
              value={projectId}
              onChange={(e) => handleProjectSelect(e.target.value)}
              className="w-full rounded-xl border bg-slate-50 dark:bg-black px-3.5 py-2.5 text-sm outline-none"
            >
              <option value="">Choose a project...</option>
              {projectsData?.projects?.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} {p.repository ? `(${p.repository.fullName})` : ''}
                </option>
              ))}
            </select>
          </div>
        )}

        {step === 1 && (
          <div className="space-y-3">
            <h3 className="text-sm font-semibold">Step 2: Select Git Branch</h3>
            {branchesData?.branches?.length ? (
              <select
                value={branch}
                onChange={(e) => setBranch(e.target.value)}
                className="w-full rounded-xl border bg-slate-50 dark:bg-black px-3.5 py-2.5 text-sm outline-none"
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
                className="w-full rounded-xl border bg-slate-50 dark:bg-black px-3.5 py-2.5 text-sm font-mono outline-none"
              />
            )}
          </div>
        )}

        {step === 2 && (
          <div className="space-y-3">
            <h3 className="text-sm font-semibold">Step 3: Select Deployment Environment</h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {(['DEVELOPMENT', 'STAGING', 'PRODUCTION'] as const).map((envOption) => (
                <button
                  key={envOption}
                  type="button"
                  onClick={() => setEnvironment(envOption)}
                  className={`rounded-xl border p-4 text-left transition ${
                    environment === envOption ? 'border-brand-500 bg-brand-500/10' : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                  }`}
                >
                  <p className="text-sm font-semibold">{envOption}</p>
                  <p className="text-xs text-slate-500 mt-1">
                    {envOption === 'PRODUCTION' ? 'Live customer traffic' : 'Isolated test environment'}
                  </p>
                </button>
              ))}
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="space-y-4">
            <h3 className="text-sm font-semibold flex items-center gap-2">
              <FileCode2 className="h-4 w-4 text-brand-500" />
              Step 4: Configure Build & Container Settings
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium mb-1">Dockerfile Path</label>
                <input
                  type="text"
                  value={dockerfilePath}
                  onChange={(e) => setDockerfilePath(e.target.value)}
                  className="w-full rounded-xl border bg-slate-50 dark:bg-black px-3 py-2 text-sm font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Exposed Container Port</label>
                <input
                  type="number"
                  value={port}
                  onChange={(e) => setPort(Number(e.target.value))}
                  className="w-full rounded-xl border bg-slate-50 dark:bg-black px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Build Command (if generating Dockerfile)</label>
                <input
                  type="text"
                  value={buildCommand}
                  onChange={(e) => setBuildCommand(e.target.value)}
                  placeholder="npm run build"
                  className="w-full rounded-xl border bg-slate-50 dark:bg-black px-3 py-2 text-sm font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Start Command</label>
                <input
                  type="text"
                  value={startCommand}
                  onChange={(e) => setStartCommand(e.target.value)}
                  placeholder="npm start"
                  className="w-full rounded-xl border bg-slate-50 dark:bg-black px-3 py-2 text-sm font-mono"
                />
              </div>
            </div>
          </div>
        )}

        {step === 4 && (
          <div className="space-y-4">
            <h3 className="text-sm font-semibold flex items-center gap-2">
              <Cloud className="h-4 w-4 text-brand-500" />
              Step 5: Select Cloud Provider
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {[
                { id: 'LOCAL_DOCKER', name: 'Local Docker Engine', desc: 'Zero-cost local container build & run', ready: true },
                { id: 'AWS_ECS', name: 'AWS ECS Fargate', desc: 'ECR + ECS Fargate via Terraform (requires AWS credentials)', ready: true },
                { id: 'AZURE_CONTAINER_APPS', name: 'Azure Container Apps', desc: 'Coming Soon (Adapter contract)', ready: false },
                { id: 'GCP_CLOUD_RUN', name: 'Google Cloud Run', desc: 'Coming Soon (Adapter contract)', ready: false },
              ].map((p) => (
                <button
                  key={p.id}
                  type="button"
                  disabled={!p.ready}
                  onClick={() => {
                    setProvider(p.id as any);
                    setRegion(p.id === 'LOCAL_DOCKER' ? 'local' : 'us-east-1');
                  }}
                  className={`rounded-xl border p-4 text-left transition ${
                    !p.ready
                      ? 'opacity-50 cursor-not-allowed'
                      : provider === p.id
                      ? 'border-brand-500 bg-brand-500/10'
                      : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                  }`}
                >
                  <p className="text-sm font-semibold">{p.name}</p>
                  <p className="text-xs text-slate-500 mt-1">{p.desc}</p>
                </button>
              ))}
            </div>

            {provider === 'AWS_ECS' && (
              <div className="grid grid-cols-3 gap-3 pt-2">
                <div>
                  <label className="block text-xs font-medium mb-1">AWS Region</label>
                  <input
                    type="text"
                    value={region}
                    onChange={(e) => setRegion(e.target.value)}
                    className="w-full rounded-xl border bg-slate-50 dark:bg-black px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">CPU Units</label>
                  <select value={cpu} onChange={(e) => setCpu(e.target.value)} className="w-full rounded-xl border bg-slate-50 dark:bg-black px-3 py-2 text-sm">
                    <option value="256">256 (0.25 vCPU)</option>
                    <option value="512">512 (0.5 vCPU)</option>
                    <option value="1024">1024 (1 vCPU)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Memory (MB)</label>
                  <select value={memory} onChange={(e) => setMemory(e.target.value)} className="w-full rounded-xl border bg-slate-50 dark:bg-black px-3 py-2 text-sm">
                    <option value="512">512 MB</option>
                    <option value="1024">1024 MB</option>
                    <option value="2048">2048 MB</option>
                  </select>
                </div>
              </div>
            )}
          </div>
        )}

        {step === 5 && (
          <div className="space-y-4">
            <h3 className="text-sm font-semibold flex items-center gap-2">
              <KeyRound className="h-4 w-4 text-brand-500" />
              Step 6: Environment Variables ({environment})
            </h3>
            <div className="flex gap-2">
              <input
                type="text"
                placeholder="KEY_NAME"
                value={newEnvKey}
                onChange={(e) => setNewEnvKey(e.target.value.toUpperCase())}
                className="flex-1 rounded-xl border bg-slate-50 dark:bg-black px-3 py-2 text-xs font-mono"
              />
              <input
                type="password"
                placeholder="Secret value"
                value={newEnvVal}
                onChange={(e) => setNewEnvVal(e.target.value)}
                className="flex-1 rounded-xl border bg-slate-50 dark:bg-black px-3 py-2 text-xs"
              />
              <button
                type="button"
                disabled={!newEnvKey || !projectId || addEnvMutation.isPending}
                onClick={() => addEnvMutation.mutate()}
                className="rounded-xl bg-brand-500 px-4 py-2 text-xs font-semibold text-white hover:bg-brand-600 disabled:opacity-50"
              >
                Add
              </button>
            </div>
            <div className="space-y-1.5">
              {envVarsData?.variables
                ?.filter((v) => v.environment === environment)
                .map((v) => (
                  <div key={v.id} className="flex items-center justify-between rounded-xl border px-3 py-2 text-xs">
                    <span className="font-mono font-semibold">{v.key}</span>
                    <span className="text-slate-400">{v.valuePreview}</span>
                  </div>
                ))}
            </div>
          </div>
        )}

        {(step === 6 || step === 7) && (
          <div className="space-y-4">
            <h3 className="text-sm font-semibold">
              {step === 6 ? 'Step 7: Review Deployment Configuration' : 'Step 8: Ready to Launch'}
            </h3>
            <div className="grid grid-cols-2 gap-3 rounded-xl border bg-slate-50 dark:bg-black p-4 text-xs">
              <div>
                <span className="text-slate-400">Project</span>
                <p className="font-semibold mt-0.5">{selectedProject?.name || projectId}</p>
              </div>
              <div>
                <span className="text-slate-400">Branch</span>
                <p className="font-mono font-semibold mt-0.5">{branch}</p>
              </div>
              <div>
                <span className="text-slate-400">Environment</span>
                <p className="font-semibold mt-0.5">{environment}</p>
              </div>
              <div>
                <span className="text-slate-400">Cloud Provider</span>
                <p className="font-semibold mt-0.5">{provider}</p>
              </div>
              <div>
                <span className="text-slate-400">Port</span>
                <p className="font-mono font-semibold mt-0.5">{port}</p>
              </div>
              <div>
                <span className="text-slate-400">Dockerfile</span>
                <p className="font-mono font-semibold mt-0.5">{dockerfilePath}</p>
              </div>
            </div>
          </div>
        )}

        {/* Navigation Footer */}
        <div className="flex items-center justify-between border-t pt-4">
          <button
            type="button"
            disabled={step === 0}
            onClick={() => setStep((s) => Math.max(0, s - 1))}
            className="inline-flex items-center gap-1 rounded-full border px-4 py-2 text-xs font-medium disabled:opacity-40"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
            Back
          </button>

          {step < 7 ? (
            <button
              type="button"
              disabled={step === 0 && !projectId}
              onClick={() => setStep((s) => Math.min(7, s + 1))}
              className="inline-flex items-center gap-1 rounded-full bg-slate-900 dark:bg-white dark:text-black dark:hover:bg-neutral-200 px-5 py-2 text-xs font-semibold text-white disabled:opacity-40"
            >
              Continue
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          ) : (
            <button
              type="button"
              disabled={!projectId || deployMutation.isPending}
              onClick={() => deployMutation.mutate()}
              className="inline-flex items-center gap-2 rounded-full bg-emerald-600 px-6 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
            >
              {deployMutation.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Rocket className="h-3.5 w-3.5" />}
              Start Deployment
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
