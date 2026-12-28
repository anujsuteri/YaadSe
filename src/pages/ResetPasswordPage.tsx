import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { HugeiconsIcon } from '@hugeicons/react';
import { ViewIcon, ViewOffIcon, CheckmarkCircle02Icon } from '@hugeicons/core-free-icons';
import { AuthShell } from '@/components/auth/AuthShell';
import { apiRequestJson } from '@/lib/apiClient';
import { haptic } from '@/lib/haptics';

const MIN_PASSWORD_LENGTH = 8;

function extractRecoveryTokenFromUrl(): string | null {
  if (typeof window === 'undefined') return null;
  const hash = window.location.hash.startsWith('#') ? window.location.hash.slice(1) : '';
  const hashParams = new URLSearchParams(hash);
  const accessToken = hashParams.get('access_token');
  const type = hashParams.get('type');
  if (accessToken && (!type || type === 'recovery')) {
    return accessToken.trim();
  }
  return null;
}

export function ResetPasswordPage() {
  const [recoveryToken, setRecoveryToken] = useState<string | null>(null);
  const [checkedToken, setCheckedToken] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [doneMsg, setDoneMsg] = useState('');

  useEffect(() => {
    const token = extractRecoveryTokenFromUrl();
    setRecoveryToken(token);
    setCheckedToken(true);
    // Remove token fragment immediately from browser URL bar & history.
    if (token && window.history?.replaceState) {
      window.history.replaceState(null, '', window.location.pathname);
    }
  }, []);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setErrorMsg('');

    if (!recoveryToken) {
      setErrorMsg('This reset link is missing or expired. Request a new password reset email.');
      haptic.error();
      return;
    }
    if (newPassword.length < MIN_PASSWORD_LENGTH) {
      setErrorMsg(`New password must be at least ${MIN_PASSWORD_LENGTH} characters long.`);
      haptic.error();
      return;
    }
    if (newPassword !== confirmPassword) {
      setErrorMsg('Passwords do not match.');
      haptic.error();
      return;
    }

    setSubmitting(true);
    try {
      const data = await apiRequestJson<{ ok: true; message: string }>(
        '/api/auth/reset-password',
        {
          method: 'POST',
          body: JSON.stringify({ accessToken: recoveryToken, newPassword }),
        }
      );
      setRecoveryToken(null);
      setDoneMsg(data.message || 'Password updated. You can now sign in with your new password.');
      haptic.success();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not update your password.');
      haptic.error();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthShell
      title="Choose a new password"
      subtitle="Use at least 8 characters to keep your family workspace secure."
      footer={
        <Link
          to="/login"
          className="font-medium text-[#141413] underline underline-offset-4 hover:opacity-75 transition-opacity"
        >
          Back to sign in
        </Link>
      }
    >
      {doneMsg ? (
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
            <p className="font-medium text-[#163D29]">Password updated</p>
            <p className="mt-1">{doneMsg}</p>
            <Link
              to="/login"
              className="mt-3 inline-flex yaadse-btn-dark h-9 px-4 rounded-full text-[12.5px] font-medium items-center"
            >
              Sign in now
            </Link>
          </div>
        </div>
      ) : checkedToken && !recoveryToken ? (
        <div className="space-y-4">
          <div
            role="alert"
            className="rounded-xl border border-[#B4342D]/25 bg-[#FBEBE9] px-4 py-3 text-[13px] text-[#8E241E]"
          >
            This password reset link is missing or has expired. Please request a fresh link.
          </div>
          <Link
            to="/forgot-password"
            className="yaadse-btn-dark h-10 px-5 rounded-full text-[13px] font-medium inline-flex items-center justify-center"
          >
            Request new reset link
          </Link>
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
                htmlFor="reset-password"
                className="block text-[12.5px] font-medium text-[#141413] mb-1.5"
              >
                New password
              </label>
              <div className="relative">
                <input
                  id="reset-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  required
                  minLength={MIN_PASSWORD_LENGTH}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Min 8 characters"
                  className="yaadse-input w-full h-11 rounded-xl border border-[#141413]/14 bg-[#FBFBF9] pl-3.5 pr-11 text-[14px] text-[#141413] placeholder:text-[#8E8A81]"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-lg inline-flex items-center justify-center text-[#5E5B54] hover:text-[#141413] hover:bg-[#ECE9E1] transition-colors cursor-pointer"
                >
                  <HugeiconsIcon
                    icon={showPassword ? ViewOffIcon : ViewIcon}
                    size={16}
                    strokeWidth={1.8}
                    aria-hidden="true"
                  />
                </button>
              </div>
            </div>

            <div>
              <label
                htmlFor="reset-confirm"
                className="block text-[12.5px] font-medium text-[#141413] mb-1.5"
              >
                Confirm new password
              </label>
              <input
                id="reset-confirm"
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                required
                minLength={MIN_PASSWORD_LENGTH}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-enter new password"
                className="yaadse-input w-full h-11 rounded-xl border border-[#141413]/14 bg-[#FBFBF9] px-3.5 text-[14px] text-[#141413] placeholder:text-[#8E8A81]"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="yaadse-btn-dark w-full h-11 rounded-full text-[13.5px] font-medium inline-flex items-center justify-center disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer"
            >
              {submitting ? 'Updating password…' : 'Update password'}
            </button>
          </form>
        </>
      )}
    </AuthShell>
  );
}
