import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { HugeiconsIcon } from '@hugeicons/react';
import { ViewIcon, ViewOffIcon } from '@hugeicons/core-free-icons';
import { AuthNotice, AuthShell, PasswordStrengthMeter } from '@/components/auth/AuthShell';
import { apiRequestJson } from '@/lib/apiClient';
import { haptic } from '@/lib/haptics';

const MIN_PASSWORD_LENGTH = 8;

interface RecoveryParams {
  accessToken: string | null;
  tokenHash: string | null;
  errorMessage: string | null;
}

function extractRecoveryFromUrl(): RecoveryParams {
  if (typeof window === 'undefined') {
    return { accessToken: null, tokenHash: null, errorMessage: null };
  }
  const hash = window.location.hash.startsWith('#') ? window.location.hash.slice(1) : '';
  const hashParams = new URLSearchParams(hash);
  const queryParams = new URLSearchParams(window.location.search);

  const errorMessage =
    hashParams.get('error_description')?.trim() ||
    queryParams.get('error_description')?.trim() ||
    null;
  const accessToken = hashParams.get('access_token')?.trim() || null;
  const hashType = hashParams.get('type');
  const queryTokenHash = queryParams.get('token_hash')?.trim() || null;
  const queryType = queryParams.get('type');

  return {
    accessToken: accessToken && (!hashType || hashType === 'recovery') ? accessToken : null,
    tokenHash: queryTokenHash && (!queryType || queryType === 'recovery') ? queryTokenHash : null,
    errorMessage,
  };
}

export function ResetPasswordPage() {
  const [recoveryToken, setRecoveryToken] = useState<string | null>(null);
  const [tokenHash, setTokenHash] = useState<string | null>(null);
  const [checkedToken, setCheckedToken] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [doneMsg, setDoneMsg] = useState('');

  useEffect(() => {
    const parsed = extractRecoveryFromUrl();
    setRecoveryToken(parsed.accessToken);
    setTokenHash(parsed.tokenHash);
    if (parsed.errorMessage) {
      setErrorMsg(parsed.errorMessage);
    }
    setCheckedToken(true);
    // Remove sensitive token fragments/query params immediately from browser URL bar & history.
    if ((parsed.accessToken || parsed.tokenHash || parsed.errorMessage) && window.history?.replaceState) {
      window.history.replaceState(null, '', window.location.pathname);
    }
  }, []);

  const passwordsMatch = confirmPassword.length > 0 && newPassword === confirmPassword;
  const passwordsMismatch = confirmPassword.length > 0 && newPassword !== confirmPassword;
  const hasValidToken = Boolean(recoveryToken || tokenHash);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setErrorMsg('');

    if (!hasValidToken) {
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
          body: JSON.stringify({
            ...(recoveryToken ? { accessToken: recoveryToken } : {}),
            ...(tokenHash ? { tokenHash } : {}),
            newPassword,
          }),
        }
      );
      setRecoveryToken(null);
      setTokenHash(null);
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
      mode="recovery"
      title="Choose a new password"
      subtitle="Use at least 8 characters to keep your account secure."
      footer={
        <Link
          to="/login"
          className="font-medium text-[#141413] underline underline-offset-4 hover:opacity-75 transition-opacity"
        >
          Sign in
        </Link>
      }
    >
      {doneMsg ? (
        <div className="space-y-3.5">
          <AuthNotice tone="success" title="Password updated">
            {doneMsg}
          </AuthNotice>
          <Link
            to="/login"
            className="yaadse-btn-dark w-full h-10 rounded-full text-[13px] font-medium inline-flex items-center justify-center"
          >
            Sign in now
          </Link>
        </div>
      ) : checkedToken && !hasValidToken ? (
        <div className="space-y-3.5">
          <AuthNotice tone="error" title="Reset link unavailable">
            {errorMsg || 'This password reset link is missing or has expired. Please request a fresh link.'}
          </AuthNotice>
          <Link
            to="/forgot-password"
            className="yaadse-btn-dark w-full h-10 rounded-full text-[13px] font-medium inline-flex items-center justify-center"
          >
            Request new reset link
          </Link>
        </div>
      ) : (
        <>
          {errorMsg ? <AuthNotice tone="error">{errorMsg}</AuthNotice> : null}

          <form onSubmit={handleSubmit} className="space-y-3.5" noValidate>
            <div>
              <label
                htmlFor="reset-password"
                className="block text-[12px] font-medium text-[#141413] mb-1"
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
                  className="yaadse-input w-full h-10 rounded-xl border border-[#141413]/12 bg-[#FAF9F6] pl-3 pr-10 text-[13.5px] text-[#141413] placeholder:text-[#8E8A81]"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-1 top-1/2 -translate-y-1/2 w-8 h-8 rounded-lg inline-flex items-center justify-center text-[#5E5B54] hover:text-[#141413] hover:bg-[#ECE9E1] transition-colors cursor-pointer"
                >
                  <HugeiconsIcon
                    icon={showPassword ? ViewOffIcon : ViewIcon}
                    size={15}
                    strokeWidth={1.8}
                    aria-hidden="true"
                  />
                </button>
              </div>
              <PasswordStrengthMeter password={newPassword} />
            </div>

            <div>
              <label
                htmlFor="reset-confirm"
                className="block text-[12px] font-medium text-[#141413] mb-1"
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
                placeholder="Re-enter password"
                className={`yaadse-input w-full h-10 rounded-xl border bg-[#FAF9F6] px-3 text-[13.5px] text-[#141413] placeholder:text-[#8E8A81] ${
                  passwordsMismatch
                    ? 'border-[#B4342D]/50'
                    : passwordsMatch
                      ? 'border-[#2F6F4E]/45'
                      : 'border-[#141413]/12'
                }`}
              />
              {passwordsMismatch ? (
                <p className="mt-1 text-[11.5px] text-[#8E241E]">Passwords do not match yet.</p>
              ) : passwordsMatch ? (
                <p className="mt-1 text-[11.5px] text-[#1D4F35]">Passwords match.</p>
              ) : null}
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="yaadse-btn-dark w-full h-10 mt-1 rounded-full text-[13px] font-medium inline-flex items-center justify-center disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer"
            >
              {submitting ? 'Updating password…' : 'Update password'}
            </button>
          </form>
        </>
      )}
    </AuthShell>
  );
}
