import { useState, type FormEvent, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { YaadSeLogo } from '@/components/YaadSeLogo';
import { FilledIcon } from '@/components/dashboard/FilledIcon';
import { useAuth } from './AuthContext';

export function AuthGate({ children }: { children: ReactNode }) {
  const { configured, loading, user, signIn, signUp } = useAuth();
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  if (!configured) {
    return (
      <div className="dashboard-theme min-h-screen flex items-center justify-center px-4 py-12">
        <div className="w-full max-w-md rounded-2xl yaadse-card p-6 sm:p-7 flex flex-col gap-3.5 text-center">
          <div className="flex justify-center">
            <YaadSeLogo size="sm" />
          </div>
          <h1 className="text-[20px] font-medium text-[#141413]">
            Connect Supabase to continue
          </h1>
          <p className="text-[13px] text-[#5E5B54] leading-relaxed">
            Add <code className="text-[#141413] font-medium">VITE_SUPABASE_URL</code> and{' '}
            <code className="text-[#141413] font-medium">VITE_SUPABASE_ANON_KEY</code> to your environment, then apply the migrations and sign in with email to manage your family’s schedules and calls.
          </p>
          <div className="pt-1 flex justify-center">
            <Link
              to="/"
              className="h-9 px-4 rounded-full yaadse-btn-dark text-[12.5px] font-medium inline-flex items-center justify-center"
            >
              Back to home
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="dashboard-theme min-h-screen flex items-center justify-center px-4">
        <p className="text-[13px] text-[#5E5B54]">Checking your session…</p>
      </div>
    );
  }

  if (user) {
    return <>{children}</>;
  }

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError('');
    setNotice('');

    if (!email.trim() || !password) {
      setError('Enter your email and password.');
      return;
    }
    if (mode === 'signup' && password.length < 8) {
      setError('Use a password with at least 8 characters.');
      return;
    }

    setSubmitting(true);
    try {
      if (mode === 'signin') {
        const res = await signIn(email, password);
        if (res.error) setError(res.error);
      } else {
        const res = await signUp(email, password);
        if (res.error) setError(res.error);
        else if (res.needsConfirm) {
          setNotice('Check your email to confirm your account, then sign in.');
          setMode('signin');
        }
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="dashboard-theme min-h-screen flex items-center justify-center px-4 py-10">
      <div className="w-full max-w-sm rounded-2xl yaadse-card p-6 sm:p-7 flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <Link to="/" className="inline-flex items-center">
            <YaadSeLogo size="sm" />
          </Link>
          <span className="text-[11.5px] text-[#5E5B54]">Family dashboard</span>
        </div>

        <div>
          <h1 className="text-[20px] font-medium text-[#141413] leading-snug">
            {mode === 'signin' ? 'Sign in to YaadSe' : 'Create your family account'}
          </h1>
          <p className="mt-1 text-[12.5px] text-[#5E5B54]">
            Each family sees only its own elders, medicines, calls, and alerts.
          </p>
        </div>

        {error ? (
          <p
            role="alert"
            className="rounded-lg bg-[#FF7850]/20 border border-[#FF7850]/80 text-[#141413] px-3 py-2 text-[12px] font-medium flex items-start gap-2"
          >
            <FilledIcon name="alert" size={14} className="text-[#B93A18] mt-0.5 shrink-0" />
            <span>{error}</span>
          </p>
        ) : null}

        {notice ? (
          <p
            role="status"
            className="rounded-lg bg-[#83BEF8]/20 border border-[#83BEF8]/70 text-[#141413] px-3 py-2 text-[12px] font-medium"
          >
            {notice}
          </p>
        ) : null}

        <form onSubmit={handleSubmit} className="flex flex-col gap-3" noValidate>
          <div className="flex flex-col gap-1">
            <label htmlFor="auth-email" className="text-[12px] font-medium text-[#141413]">
              Email
            </label>
            <input
              id="auth-email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="h-10 px-3 rounded-lg yaadse-well text-[13px] text-[#141413] placeholder:text-[#5E5B54]/70"
            />
          </div>

          <div className="flex flex-col gap-1">
            <label htmlFor="auth-password" className="text-[12px] font-medium text-[#141413]">
              Password
            </label>
            <input
              id="auth-password"
              type="password"
              autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={mode === 'signup' ? 'At least 8 characters' : 'Your password'}
              className="h-10 px-3 rounded-lg yaadse-well text-[13px] text-[#141413] placeholder:text-[#5E5B54]/70"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="mt-1 h-10 rounded-full yaadse-btn-dark text-[13px] font-medium cursor-pointer disabled:opacity-65"
          >
            {submitting
              ? 'Please wait…'
              : mode === 'signin'
                ? 'Sign in'
                : 'Create account'}
          </button>
        </form>

        <div className="pt-2 border-t border-[#141413]/8 text-center">
          <button
            type="button"
            onClick={() => {
              setMode((prev) => (prev === 'signin' ? 'signup' : 'signin'));
              setError('');
              setNotice('');
            }}
            className="text-[12px] font-medium text-[#141413] hover:underline underline-offset-4 cursor-pointer"
          >
            {mode === 'signin'
              ? 'Need an account? Create one'
              : 'Already have an account? Sign in'}
          </button>
        </div>
      </div>
    </div>
  );
}
