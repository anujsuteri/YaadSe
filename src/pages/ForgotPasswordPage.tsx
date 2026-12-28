import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { HugeiconsIcon } from '@hugeicons/react';
import { CheckmarkCircle02Icon } from '@hugeicons/core-free-icons';
import { AuthShell } from '@/components/auth/AuthShell';
import { apiRequestJson } from '@/lib/apiClient';
import { haptic } from '@/lib/haptics';

export function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [sentMsg, setSentMsg] = useState('');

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
      title="Reset your password"
      subtitle="Enter your account email and we will send a link to choose a new password."
      footer={
        <Link
          to="/login"
          className="font-medium text-[#141413] underline underline-offset-4 hover:opacity-75 transition-opacity"
        >
          Back to sign in
        </Link>
      }
    >
      {sentMsg ? (
        <div
          role="status"
          className="rounded-2xl border border-[#2F6F4E]/22 bg-[#E7F4EC] p-5 text-[13.5px] leading-relaxed text-[#1D4F35] flex items-start gap-3"
        >
          <HugeiconsIcon
            icon={CheckmarkCircle02Icon}
            size={20}
            strokeWidth={1.8}
            className="shrink-0 mt-0.5"
            aria-hidden="true"
          />
          <div>
            <p className="font-medium text-[#163D29]">Check your inbox</p>
            <p className="mt-1">{sentMsg}</p>
          </div>
        </div>
      ) : (
        <>
          {errorMsg ? (
            <div
              role="alert"
              className="mb-4 rounded-xl border border-[#B4342D]/25 bg-[#FBEBE9] px-4 py-3 text-[13px] text-[#8E241E]"
            >
              {errorMsg}
            </div>
          ) : null}

          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            <div>
              <label
                htmlFor="forgot-email"
                className="block text-[12.5px] font-medium text-[#141413] mb-1.5"
              >
                Email address
              </label>
              <input
                id="forgot-email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="yaadse-input w-full h-11 rounded-xl border border-[#141413]/14 bg-[#FBFBF9] px-3.5 text-[14px] text-[#141413] placeholder:text-[#8E8A81]"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="yaadse-btn-dark w-full h-11 rounded-full text-[13.5px] font-medium inline-flex items-center justify-center disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer"
            >
              {submitting ? 'Sending link…' : 'Send reset link'}
            </button>
          </form>
        </>
      )}
    </AuthShell>
  );
}
