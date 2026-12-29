import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { AuthNotice, AuthShell } from '@/components/auth/AuthShell';
import { apiRequestJson } from '@/lib/apiClient';
import { haptic } from '@/lib/haptics';

export function ForgotPasswordPage() {
  const location = useLocation();
  const navState = (location.state as { email?: string } | null) ?? null;

  const [email, setEmail] = useState(navState?.email ?? '');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [sentMsg, setSentMsg] = useState('');
  const emailInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    window.setTimeout(() => emailInputRef.current?.focus(), 60);
  }, []);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setErrorMsg('');

    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cleanEmail)) {
      setErrorMsg('Please enter a valid email address.');
      haptic.error();
      return;
    }

    setSubmitting(true);
    try {
      const data = await apiRequestJson<{ ok: true; message: string }>(
        '/api/auth/forgot-password',
        {
          method: 'POST',
          body: JSON.stringify({ email: cleanEmail }),
        }
      );
      setSentMsg(
        data.message ||
          'If an account exists for that email address, we have sent a password reset link.'
      );
      haptic.success();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not send reset email right now.');
      haptic.error();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthShell
      mode="recovery"
      title="Reset your password"
      subtitle="Enter your account email and we will send a reset link."
      footer={
        <Link
          to="/login"
          state={{ email: email.trim().toLowerCase() || undefined }}
          className="font-medium text-[#141413] underline underline-offset-4 hover:opacity-75 transition-opacity"
        >
          Sign in
        </Link>
      }
    >
      {sentMsg ? (
        <div className="space-y-3">
          <AuthNotice tone="success" title="Check your inbox">
            <p>{sentMsg}</p>
            <p className="mt-1.5 text-[12px] text-[#1A4B31]/80">
              Requested for <span className="font-medium">{email.trim().toLowerCase()}</span>.
            </p>
          </AuthNotice>

          <Link
            to="/login"
            state={{ email: email.trim().toLowerCase() || undefined }}
            className="yaadse-btn-dark w-full h-10 rounded-full text-[13px] font-medium inline-flex items-center justify-center"
          >
            Go to sign in
          </Link>

          <button
            type="button"
            onClick={() => setSentMsg('')}
            className="yaadse-btn-soft w-full h-10 rounded-full text-[12.5px] font-medium inline-flex items-center justify-center cursor-pointer"
          >
            Use another email
          </button>
        </div>
      ) : (
        <>
          {errorMsg ? <AuthNotice tone="error">{errorMsg}</AuthNotice> : null}

          <form onSubmit={handleSubmit} className="space-y-3.5" noValidate>
            <div>
              <label
                htmlFor="forgot-email"
                className="block text-[12px] font-medium text-[#141413] mb-1"
              >
                Email address
              </label>
              <input
                ref={emailInputRef}
                id="forgot-email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (errorMsg) setErrorMsg('');
                }}
                placeholder="you@example.com"
                className="yaadse-input w-full h-10 rounded-xl border border-[#141413]/12 bg-[#FAF9F6] px-3 text-[13.5px] text-[#141413] placeholder:text-[#8E8A81]"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="yaadse-btn-dark w-full h-10 mt-1 rounded-full text-[13px] font-medium inline-flex items-center justify-center disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer"
            >
              {submitting ? 'Sending link…' : 'Send reset link'}
            </button>
          </form>
        </>
      )}
    </AuthShell>
  );
}
