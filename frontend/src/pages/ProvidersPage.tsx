import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Cloud, CheckCircle2, Trash2, AlertCircle, X, Loader2 } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { useToast } from '../contexts/ToastContext';
import { StatusBadge } from '../components/ui/StatusBadge';

export function ProvidersPage() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [showAwsModal, setShowAwsModal] = useState(false);
  const [name, setName] = useState('AWS Production');
  const [region, setRegion] = useState('us-east-1');
  const [accessKeyId, setAccessKeyId] = useState('');
  const [secretAccessKey, setSecretAccessKey] = useState('');

  const { data } = useQuery({
    queryKey: ['providers'],
    queryFn: () => apiFetch<{ providers: any[]; credentials: any[] }>('/providers'),
  });

  const validateAwsMutation = useMutation({
    mutationFn: () =>
      apiFetch<{ validation: { valid: boolean; message: string } }>('/providers/aws/validate', {
        method: 'POST',
        body: JSON.stringify({ name, region, accessKeyId, secretAccessKey }),
      }),
    onSuccess: (res) => {
      toast({
        title: res.validation.valid ? 'AWS Credentials Verified' : 'AWS Validation Failed',
        description: res.validation.message,
        variant: res.validation.valid ? 'success' : 'error',
      });
      queryClient.invalidateQueries({ queryKey: ['providers'] });
      setShowAwsModal(false);
      setAccessKeyId('');
      setSecretAccessKey('');
    },
    onError: (err) => {
      toast({ title: 'AWS Validation Failed', description: err instanceof Error ? err.message : 'Invalid credentials', variant: 'error' });
    },
  });

  const deleteCredMutation = useMutation({
    mutationFn: (id: string) => apiFetch(`/providers/credentials/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      toast({ title: 'Cloud credential removed' });
      queryClient.invalidateQueries({ queryKey: ['providers'] });
    },
  });

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-semibold text-slate-900 dark:text-white">Cloud Providers</h2>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Manage deployment targets. Note: AWS ECS Fargate deployments incur standard AWS infrastructure charges on your account.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {data?.providers?.map((p) => (
          <div key={p.id} className="flex flex-col justify-between rounded-2xl border bg-white dark:bg-[#0A0A0A] p-5 shadow-sm">
            <div>
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-500/10 text-brand-500">
                    <Cloud className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className="text-sm font-semibold">{p.name}</h3>
                    <span className="text-[11px] font-mono text-slate-400">{p.id}</span>
                  </div>
                </div>
                <StatusBadge status={p.status} />
              </div>
              <p className="mt-3 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">{p.description}</p>
            </div>

            <div className="mt-5 flex items-center justify-between border-t pt-3.5">
              {p.id === 'AWS_ECS' ? (
                <button
                  onClick={() => setShowAwsModal(true)}
                  className="rounded-full bg-brand-500 px-4 py-1.5 text-xs font-semibold text-white hover:bg-brand-600 transition"
                >
                  Configure AWS Credentials
                </button>
              ) : p.implemented ? (
                <span className="inline-flex items-center gap-1.5 text-xs text-emerald-500 font-medium">
                  <CheckCircle2 className="h-4 w-4" /> Ready for Local Deployments
                </span>
              ) : (
                <span className="text-xs text-slate-400">Adapter interface documented — Coming Soon</span>
              )}
            </div>
          </div>
        ))}
      </div>

      {/* Saved Cloud Credentials */}
      {Boolean(data?.credentials?.length) && (
        <div className="rounded-2xl border bg-white dark:bg-[#0A0A0A] overflow-hidden">
          <div className="border-b px-5 py-3.5">
            <h3 className="text-sm font-semibold">Saved Cloud Credentials (Encrypted at Rest)</h3>
          </div>
          <div className="divide-y">
            {data?.credentials.map((c) => (
              <div key={c.id} className="flex items-center justify-between px-5 py-3.5 text-xs">
                <div>
                  <p className="font-semibold">{c.name}</p>
                  <p className="text-slate-400 mt-0.5">
                    {c.provider} · {c.region} · {c.validationMessage}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  {c.isValid ? (
                    <span className="inline-flex items-center gap-1 text-emerald-500 font-medium">
                      <CheckCircle2 className="h-3.5 w-3.5" /> Validated
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-rose-500 font-medium">
                      <AlertCircle className="h-3.5 w-3.5" /> Invalid
                    </span>
                  )}
                  <button
                    onClick={() => deleteCredMutation.mutate(c.id)}
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-500/10 hover:text-rose-500"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* AWS Credentials Modal */}
      {showAwsModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-2xl border bg-white dark:bg-[#0A0A0A] p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold">Connect AWS Account</h3>
              <button onClick={() => setShowAwsModal(false)} className="text-slate-400">
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="text-xs text-amber-500 bg-amber-500/10 border border-amber-500/20 rounded-xl p-3">
              AWS ECS Fargate, ECR, and VPC NAT/ALB resources provisioned by Terraform may incur AWS charges. Credentials are validated via AWS STS and encrypted with AES-256-GCM.
            </p>
            <div className="space-y-3">
              <input
                type="text"
                placeholder="Label (e.g., AWS Production)"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full rounded-xl border bg-slate-50 dark:bg-black px-3 py-2 text-sm"
              />
              <input
                type="text"
                placeholder="Region (e.g., us-east-1)"
                value={region}
                onChange={(e) => setRegion(e.target.value)}
                className="w-full rounded-xl border bg-slate-50 dark:bg-black px-3 py-2 text-sm"
              />
              <input
                type="text"
                placeholder="AWS Access Key ID"
                value={accessKeyId}
                onChange={(e) => setAccessKeyId(e.target.value)}
                className="w-full rounded-xl border bg-slate-50 dark:bg-black px-3 py-2 text-sm font-mono"
              />
              <input
                type="password"
                placeholder="AWS Secret Access Key"
                value={secretAccessKey}
                onChange={(e) => setSecretAccessKey(e.target.value)}
                className="w-full rounded-xl border bg-slate-50 dark:bg-black px-3 py-2 text-sm font-mono"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button onClick={() => setShowAwsModal(false)} className="rounded-full border px-4 py-2 text-xs">
                Cancel
              </button>
              <button
                onClick={() => validateAwsMutation.mutate()}
                disabled={!accessKeyId || !secretAccessKey || validateAwsMutation.isPending}
                className="inline-flex items-center gap-1.5 rounded-full bg-brand-500 px-5 py-2 text-xs font-semibold text-white disabled:opacity-50"
              >
                {validateAwsMutation.isPending && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Validate & Save
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
