import { useState, type FormEvent } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { HugeiconsIcon } from '@hugeicons/react';
import { ViewIcon, ViewOffIcon } from '@hugeicons/core-free-icons';
import { AuthNotice, AuthShell, PasswordStrengthMeter } from '@/components/auth/AuthShell';
import { useAuth } from '@/context/AuthContext';
import { getSafeRedirectPath } from '@/lib/authToken';
import { haptic } from '@/lib/haptics';

const MIN_PASSWORD_LENGTH = 8;

export function SignupPage() {
  const { signup, isAuthenticated, loading } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const redirectTo = getSafeRedirectPath(
    (location.state as { from?: string } | null)?.from,
    '/dashboard'
  );

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [verificationMsg, setVerificationMsg] = useState('');

  if (!loading && isAuthenticated) {
    return <Navigate to={redirectTo} replace />;
  }

  const passwordsMatch =
    confirmPassword.length > 0 && password === confirmPassword;
  const passwordsMismatch =
    confirmPassword.length > 0 && password !== confirmPassword;

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setErrorMsg('');

    const cleanName = fullName.trim();
    const cleanEmail = email.trim().toLowerCase();

    if (cleanName.length < 2) {
      setErrorMsg('Please enter your full name.');
      haptic.error();
      return;
    }
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cleanEmail)) {
      setErrorMsg('Please enter a valid email address.');
      haptic.error();
      return;
    }
    if (password.length < MIN_PASSWORD_LENGTH) {
      setErrorMsg(`Password must be at least ${MIN_PASSWORD_LENGTH} characters long.`);
      haptic.error();
      return;
    }
    if (password !== confirmPassword) {
      setErrorMsg('Passwords do not match.');
      haptic.error();
      return;
    }
    if (!acceptedTerms) {
      setErrorMsg('Please agree to the Terms of Service and Privacy Policy.');
      haptic.error();
      return;
    }

    setSubmitting(true);
    try {
      const result = await signup({
        fullName: cleanName,
        email: cleanEmail,
        password,
        acceptedTerms,
      });
      haptic.success();
      if (result.needsEmailVerification) {
        setVerificationMsg(
          result.message || 'Check your email inbox to confirm your address before signing in.'
        );
      } else {
        navigate(redirectTo, { replace: true });
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not create your account right now.');
      haptic.error();
    } finally {
      setSubmitting(false);
    }
  };

  if (verificationMsg) {
    return (
      <AuthShell
        mode="recovery"
        title="Check your email"
        subtitle="One quick confirmation before you start scheduling calls."
        footer={
          <Link
            to="/login"
            className="font-medium text-[#141413] underline underline-offset-4 hover:opacity-75 transition-opacity"
          >
            Go to sign in
          </Link>
        }
      >
        <AuthNotice tone="success" title="Verification link sent">
          <p>{verificationMsg}</p>
          <p className="mt-1.5 text-[12px] text-[#1A4B31]/80">
            Sent to <span className="font-medium">{email.trim().toLowerCase()}</span>.
          </p>
        </AuthNotice>

        <Link
          to="/login"
          className="yaadse-btn-dark w-full h-10 rounded-full text-[13px] font-medium inline-flex items-center justify-center"
        >
          Continue to sign in
        </Link>
      </AuthShell>
    );
  }

  return (
    <AuthShell
      mode="signup"
      switchState={{ from: redirectTo }}
      title="Create your account"
      subtitle="Set up medicine reminder calls and summaries in minutes."
      footer={
        <div className="flex items-center justify-between gap-2">
          <span>Already have an account?</span>
          <Link
            to="/login"
            state={{ from: redirectTo }}
            className="font-medium text-[#141413] underline underline-offset-4 hover:opacity-75 transition-opacity"
          >
            Sign in
          </Link>
        </div>
      }
    >
      {errorMsg ? <AuthNotice tone="error">{errorMsg}</AuthNotice> : null}

      <form onSubmit={handleSubmit} className="space-y-3.5" noValidate>
        <div>
          <label htmlFor="signup-name" className="block text-[12px] font-medium text-[#141413] mb-1">
            Full name
          </label>
          <input
            id="signup-name"
            type="text"
            autoComplete="name"
            required
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            placeholder="Your full name"
            className="yaadse-input w-full h-10 rounded-xl border border-[#141413]/12 bg-[#FAF9F6] px-3 text-[13.5px] text-[#141413] placeholder:text-[#8E8A81]"
          />
        </div>

        <div>
          <label htmlFor="signup-email" className="block text-[12px] font-medium text-[#141413] mb-1">
            Email address
          </label>
          <input
            id="signup-email"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            className="yaadse-input w-full h-10 rounded-xl border border-[#141413]/12 bg-[#FAF9F6] px-3 text-[13.5px] text-[#141413] placeholder:text-[#8E8A81]"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-start">
          <div>
            <label htmlFor="signup-password" className="block text-[12px] font-medium text-[#141413] mb-1">
              Password
            </label>
            <div className="relative">
              <input
                id="signup-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                required
                minLength={MIN_PASSWORD_LENGTH}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Min 8 chars"
                className="yaadse-input w-full h-10 rounded-xl border border-[#141413]/12 bg-[#FAF9F6] pl-3 pr-9 text-[13.5px] text-[#141413] placeholder:text-[#8E8A81]"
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
          </div>

          <div>
            <label htmlFor="signup-confirm" className="block text-[12px] font-medium text-[#141413] mb-1">
              Confirm password
            </label>
            <input
              id="signup-confirm"
              type={showPassword ? 'text' : 'password'}
              autoComplete="new-password"
              required
              minLength={MIN_PASSWORD_LENGTH}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Re-enter"
              className={`yaadse-input w-full h-10 rounded-xl border bg-[#FAF9F6] px-3 text-[13.5px] text-[#141413] placeholder:text-[#8E8A81] ${
                passwordsMismatch
                  ? 'border-[#B4342D]/50'
                  : passwordsMatch
                    ? 'border-[#2F6F4E]/45'
                    : 'border-[#141413]/12'
              }`}
            />
          </div>
        </div>

        <div className="-mt-1.5">
          <PasswordStrengthMeter password={password} />
          {passwordsMismatch ? (
            <p className="mt-1 text-[11.5px] text-[#8E241E]">Passwords do not match yet.</p>
          ) : passwordsMatch ? (
            <p className="mt-1 text-[11.5px] text-[#1D4F35]">Passwords match.</p>
          ) : null}
        </div>

        <label className="flex items-start gap-2 pt-0.5 text-[12px] leading-relaxed text-[#5E5B54] cursor-pointer select-none">
          <input
            type="checkbox"
            checked={acceptedTerms}
            onChange={(e) => setAcceptedTerms(e.target.checked)}
            className="mt-0.5 h-3.5 w-3.5 rounded border-[#141413]/30 accent-[#141413] shrink-0"
          />
          <span>
            I agree to the{' '}
            <Link to="/terms" className="text-[#141413] underline underline-offset-4">
              Terms of Service
            </Link>{' '}
            and{' '}
            <Link to="/privacy" className="text-[#141413] underline underline-offset-4">
              Privacy Policy
            </Link>
            .
          </span>
        </label>

        <button
          type="submit"
          disabled={submitting}
          className="yaadse-btn-dark w-full h-10 rounded-full text-[13px] font-medium inline-flex items-center justify-center disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer"
        >
          {submitting ? 'Creating account…' : 'Create account'}
        </button>
      </form>
    </AuthShell>
  );
}
