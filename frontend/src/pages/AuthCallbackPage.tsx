import React, { useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';

export function AuthCallbackPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { setTokenAndRefresh } = useAuth();

  useEffect(() => {
    const token = params.get('token');
    if (token) {
      setTokenAndRefresh(token).then(() => navigate('/'));
    } else {
      navigate('/login');
    }
  }, [params, navigate, setTokenAndRefresh]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#F5F7FA] dark:bg-black text-slate-700 dark:text-slate-200">
      <div className="flex items-center gap-3">
        <Loader2 className="h-5 w-5 animate-spin text-brand-500" />
        <span className="text-sm font-medium">Completing GitHub sign in...</span>
      </div>
    </div>
  );
}
