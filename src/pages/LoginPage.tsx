import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { HugeiconsIcon } from '@hugeicons/react';
import { Mail01Icon, ViewIcon, ViewOffIcon } from '@hugeicons/core-free-icons';
import { AuthNotice, AuthShell } from '@/components/auth/AuthShell';
import { useAuth } from '@/context/AuthContext';
import { ApiRequestError } from '@/lib/apiClient';
import { getSafeRedirectPath } from '@/lib/authToken';
import { haptic } from '@/lib/haptics';

type LoginMethod = 'password' | 'magic_link';

function parseAuthCallbackHash(): {
  accessToken: string | null;
  refreshToken: string | null;
  errorDescription: string | null;
} {
  if (typeof window === 'undefined') {
    return { accessToken: null, refreshToken: null, errorDescription: null };
  }
  const hash = window.location.hash.startsWith('#') ? window.location.hash.slice(1) : '';
  if (!hash) return { accessToken: null, refreshToken: null, errorDescription: null };
  const params = new URLSearchParams(hash);
  const accessToken = params.get('access_token')?.trim() || null;
  const refreshToken = params.get('refresh_token')?.trim() || null;
  const errorDescription = params.get('error_description')?.trim() || null;
  return { accessToken, refreshToken, errorDescription };
}

export function LoginPage() {
  const {
    login,
    loginAsDemo,
    sendMagicLink,
    resendVerification,
    exchangeSessionFromLink,
    isAuthenticated,
    loading,
  } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const verified = searchParams.get('verified') === '1';

  const navState = (location.state as { from?: string; email?: string } | null) ?? null;
  const redirectTo = getSafeRedirectPath(navState?.from, '/dashboard');

  const [method, setMethod] = useState<LoginMethod>('password');
  const [email, setEmail] = useState(navState?.email ?? '');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [capsLockOn, setCapsLockOn] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [demoBusy, setDemoBusy] = useState(false);
  const [completingLink, setCompletingLink] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [needsVerificationEmail, setNeedsVerificationEmail] = useState<string | null>(null);
  const [resendingVerification, setResendingVerification] = useState(false);
  const [resendCooldownSec, setResendCooldownSec] = useState(0);
  const [statusNotice, setStatusNotice] = useState('');

  const emailInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const callback = parseAuthCallbackHash();
    if (!callback.accessToken && !callback.errorDescription) {
      window.setTimeout(() => emailInputRef.current?.focus(), 60);
      return;
    }

    if (window.history?.replaceState) {
      window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}`);
    }

    if (callback.errorDescription) {
      setErrorMsg(callback.errorDescription);
      return;
    }

    if (callback.accessToken) {
      setCompletingLink(true);
      void exchangeSessionFromLink({
        accessToken: callback.accessToken,
        refreshToken: callback.refreshToken ?? undefined,
        rememberMe: true,
      })
        .then(() => {
          haptic.success();
          navigate(redirectTo, { replace: true });
        })
        .catch((err) => {
          setErrorMsg(
            err instanceof Error
              ? err.message
              : 'That sign-in link has expired. Please sign in or request a new link.'
          );
          haptic.error();
        })
        .finally(() => {
          setCompletingLink(false);
        });
    }
  }, [exchangeSessionFromLink, navigate, redirectTo]);

  useEffect(() => {
    if (resendCooldownSec <= 0) return;
    const id = window.setInterval(() => {
      setResendCooldownSec((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(id);
  }, [resendCooldownSec]);

  if (!loading && isAuthenticated) {
    return <Navigate to={redirectTo} replace />;
  }

  const handleCapsLockCheck = (event: KeyboardEvent<HTMLInputElement>) => {
    setCapsLockOn(event.getModifierState('CapsLock'));
  };

  const handleResendVerification = async () => {
    const targetEmail = (needsVerificationEmail || email).trim().toLowerCase();
    if (!targetEmail || resendCooldownSec > 0 || resendingVerification) return;
    setResendingVerification(true);
    setStatusNotice('');
    try {
      const msg = await resendVerification(targetEmail);
      setStatusNotice(msg);
      setResendCooldownSec(30);
      haptic.success();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not resend verification email.');
      haptic.error();
    } finally {
      setResendingVerification(false);
    }
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setErrorMsg('');
    setStatusNotice('');
    setNeedsVerificationEmail(null);

    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cleanEmail)) {
      setErrorMsg('Please enter a valid email address.');
      haptic.error();
      return;
    }

    if (method === 'magic_link') {
      setSubmitting(true);
      try {
        const msg = await sendMagicLink(cleanEmail);
        setStatusNotice(msg);
        haptic.success();
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Could not send sign-in link right now.');
        haptic.error();
      } finally {
        setSubmitting(false);
      }
      return;
    }

    if (!password) {
      setErrorMsg('Please enter your password, or switch to Email sign-in link.');
      haptic.error();
      return;
    }

    setSubmitting(true);
    try {
      await login(cleanEmail, password, rememberMe);
      haptic.success();
      navigate(redirectTo, { replace: true });
    } catch (err) {
      if (err instanceof ApiRequestError && err.code === 'email_not_confirmed') {
        setNeedsVerificationEmail(cleanEmail);
      }
      setErrorMsg(err instanceof Error ? err.message : 'Could not sign in right now.');
      haptic.error();
    } finally {
      setSubmitting(false);
    }
  };

  const handleDemoLogin = async () => {
    setErrorMsg('');
    setStatusNotice('');
    setDemoBusy(true);
    try {
      await loginAsDemo();
      haptic.success();
      navigate(redirectTo, { replace: true });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not open demo account right now.');
      haptic.error();
    } finally {
      setDemoBusy(false);
    }
  };

  const preservedState = { from: redirectTo, email: email.trim().toLowerCase() || undefined };

  return (
    <AuthShell
      mode="login"
      switchState={preservedState}
      title="Sign in to YaadSe"
      subtitle="View your parent’s medicine schedule, call summaries, and alerts."
      footer={
        <div className="flex items-center justify-between gap-2">
          <span>New to YaadSe?</span>
          <Link
            to="/signup"
            state={preservedState}
            className="font-medium text-[#141413] underline underline-offset-4 hover:opacity-75 transition-opacity"
          >
            Create account
          </Link>
        </div>
      }
    >
      {completingLink ? (
        <AuthNotice tone="success" title="Signing you in…">
          Completing secure sign-in from your email link.
        </AuthNotice>
      ) : null}

      {verified && !completingLink ? (
        <AuthNotice tone="success" title="Email verified">
          Sign in below to open your dashboard.
        </AuthNotice>
      ) : null}

      {statusNotice ? (
        <AuthNotice tone="success" title={method === 'magic_link' ? 'Check your email' : 'Email sent'}>
          {statusNotice}
        </AuthNotice>
      ) : null}

      {errorMsg ? (
        <AuthNotice tone="error">
          <p>{errorMsg}</p>
          {needsVerificationEmail ? (
            <button
              type="button"
              disabled={resendingVerification || resendCooldownSec > 0}
              onClick={() => void handleResendVerification()}
              className="mt-2 inline-flex items-center text-[12px] font-medium text-[#6A1814] underline underline-offset-4 hover:opacity-75 disabled:opacity-50 cursor-pointer"
            >
              {resendingVerification
                ? 'Sending confirmation…'
                : resendCooldownSec > 0
                  ? `Resend confirmation in ${resendCooldownSec}s`
                  : 'Resend confirmation email'}
            </button>
          ) : null}
        </AuthNotice>
      ) : null}

      {/* One-click Demo Account Access */}
      <div className="mb-4 rounded-2xl border border-[#141413]/12 bg-[#FAF8F3] p-3.5">
        <div className="flex flex-col gap-2.5">
          <div>
            <p className="text-[12.5px] font-medium text-[#141413]">
              Have demo access?
            </p>
            <p className="mt-0.5 text-[11.5px] text-[#5E5B54] leading-snug">
              Sign straight into the real demo account with full dashboard access and live outbound calling.
            </p>
          </div>
          <button
            type="button"
            disabled={demoBusy || submitting || completingLink}
            onClick={() => void handleDemoLogin()}
            className="yaadse-btn-dark w-full h-9.5 rounded-full text-[12.5px] font-medium inline-flex items-center justify-center cursor-pointer disabled:opacity-60"
          >
            {demoBusy ? 'Signing into demo account…' : 'Continue as Demo User'}
          </button>
        </div>
      </div>

      <div className="relative mb-3.5 flex items-center gap-2.5">
        <span className="h-px flex-1 bg-[#141413]/10" aria-hidden="true" />
        <span className="text-[11px] text-[#5E5B54]">or sign in with email</span>
        <span className="h-px flex-1 bg-[#141413]/10" aria-hidden="true" />
      </div>

      {/* Method toggle: Password vs One-click Email Link */}
      <div
        role="tablist"
        aria-label="Sign in method"
        className="mb-3.5 inline-flex items-center gap-1 rounded-full bg-[#F0EDE6] p-0.5 text-[11.5px]"
      >
        <button
          type="button"
          role="tab"
          aria-selected={method === 'password'}
          onClick={() => {
            setMethod('password');
            setErrorMsg('');
            setStatusNotice('');
          }}
          className={`px-3 py-1 rounded-full font-medium transition-colors cursor-pointer ${
            method === 'password'
              ? 'bg-white text-[#141413] shadow-[0_1px_2px_rgba(20,20,19,0.06)]'
              : 'text-[#5E5B54] hover:text-[#141413]'
          }`}
        >
          With password
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={method === 'magic_link'}
          onClick={() => {
            setMethod('magic_link');
            setErrorMsg('');
            setStatusNotice('');
            setNeedsVerificationEmail(null);
          }}
          className={`px-3 py-1 rounded-full font-medium inline-flex items-center gap-1 transition-colors cursor-pointer ${
            method === 'magic_link'
              ? 'bg-white text-[#141413] shadow-[0_1px_2px_rgba(20,20,19,0.06)]'
              : 'text-[#5E5B54] hover:text-[#141413]'
          }`}
        >
          <HugeiconsIcon icon={Mail01Icon} size={12} strokeWidth={1.9} aria-hidden="true" />
          <span>Email link</span>
        </button>
      </div>

      <form onSubmit={handleSubmit} className="space-y-3.5" noValidate>
        <div>
          <label htmlFor="login-email" className="block text-[12px] font-medium text-[#141413] mb-1">
            Email address
          </label>
          <input
            ref={emailInputRef}
            id="login-email"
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

        {method === 'password' ? (
          <>
            <div>
              <div className="flex items-center justify-between gap-2 mb-1">
                <label htmlFor="login-password" className="block text-[12px] font-medium text-[#141413]">
                  Password
                </label>
                <Link
                  to="/forgot-password"
                  state={{ email: email.trim().toLowerCase() || undefined }}
                  className="text-[12px] text-[#5E5B54] hover:text-[#141413] underline underline-offset-4 transition-colors"
                >
                  Forgot password?
                </Link>
              </div>
              <div className="relative">
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  required
                  value={password}
                  onKeyUp={handleCapsLockCheck}
                  onKeyDown={handleCapsLockCheck}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (errorMsg) setErrorMsg('');
                  }}
                  placeholder="Enter your password"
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
              {capsLockOn ? (
                <p className="mt-1 text-[11.5px] text-[#7A5210]">Caps Lock is on.</p>
              ) : null}
            </div>

            <label className="flex items-center gap-2 text-[12px] text-[#5E5B54] cursor-pointer select-none">
              <input
                type="checkbox"
                checked={rememberMe}
                onChange={(e) => setRememberMe(e.target.checked)}
                className="h-3.5 w-3.5 rounded border-[#141413]/30 accent-[#141413] shrink-0"
              />
              <span>Keep me signed in on this browser</span>
            </label>
          </>
        ) : (
          <p className="text-[12.5px] text-[#5E5B54] leading-relaxed">
            We will send a secure one-click sign-in link to your email — no password needed.
          </p>
        )}

        <button
          type="submit"
          disabled={submitting || completingLink}
          className="yaadse-btn-dark w-full h-10 mt-1 rounded-full text-[13px] font-medium inline-flex items-center justify-center disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer"
        >
          {submitting
            ? method === 'magic_link'
              ? 'Sending link…'
              : 'Signing in…'
            : method === 'magic_link'
              ? 'Send sign-in link'
              : 'Sign in'}
        </button>
      </form>
    </AuthShell>
  );
}
