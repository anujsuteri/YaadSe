import { useState, type FormEvent } from 'react';
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { HugeiconsIcon } from '@hugeicons/react';
import { ViewIcon, ViewOffIcon } from '@hugeicons/core-free-icons';
import { AuthNotice, AuthShell } from '@/components/auth/AuthShell';
import { useAuth } from '@/context/AuthContext';
import { getSafeRedirectPath } from '@/lib/authToken';
import { haptic } from '@/lib/haptics';

export function LoginPage() {
  const { login, isAuthenticated, loading } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const verified = searchParams.get('verified') === '1';

  const redirectTo = getSafeRedirectPath(
    (location.state as { from?: string } | null)?.from,
    '/dashboard'
  );

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  if (!loading && isAuthenticated) {
    return <Navigate to={redirectTo} replace />;
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setErrorMsg('');

    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !password) {
      setErrorMsg('Please enter both your email address and password.');
      haptic.error();
      return;
    }

    setSubmitting(true);
    try {
      await login(cleanEmail, password);
      haptic.success();
      navigate(redirectTo, { replace: true });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not sign in right now.');
      haptic.error();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthShell
      mode="login"
      switchState={{ from: redirectTo }}
      title="Sign in to YaadSe"
      subtitle="View your parent’s medicine schedule, call summaries, and alerts."
      footer={
        <div className="flex items-center justify-between gap-2">
          <span>New to YaadSe?</span>
          <Link
            to="/signup"
            state={{ from: redirectTo }}
            className="font-medium text-[#141413] underline underline-offset-4 hover:opacity-75 transition-opacity"
          >
            Create account
          </Link>
        </div>
      }
    >
      {verified ? (
        <AuthNotice tone="success" title="Email verified">
          Sign in below to open your dashboard.
        </AuthNotice>
      ) : null}

      {errorMsg ? <AuthNotice tone="error">{errorMsg}</AuthNotice> : null}

      <form onSubmit={handleSubmit} className="space-y-3.5" noValidate>
        <div>
          <label htmlFor="login-email" className="block text-[12px] font-medium text-[#141413] mb-1">
            Email address
          </label>
          <input
            id="login-email"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            className="yaadse-input w-full h-10 rounded-xl border border-[#141413]/12 bg-[#FAF9F6] px-3 text-[13.5px] text-[#141413] placeholder:text-[#8E8A81]"
          />
        </div>

        <div>
          <div className="flex items-center justify-between gap-2 mb-1">
            <label htmlFor="login-password" className="block text-[12px] font-medium text-[#141413]">
              Password
            </label>
            <Link
              to="/forgot-password"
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
              onChange={(e) => setPassword(e.target.value)}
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
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="yaadse-btn-dark w-full h-10 mt-1 rounded-full text-[13px] font-medium inline-flex items-center justify-center disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer"
        >
          {submitting ? 'Signing in…' : 'Sign in'}
        </button>
      </form>
    </AuthShell>
  );
}
