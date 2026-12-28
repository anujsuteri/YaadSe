import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'motion/react';
import { HugeiconsIcon } from '@hugeicons/react';
import { Alert02Icon, CheckmarkCircle02Icon } from '@hugeicons/core-free-icons';
import { YaadSeLogo } from '../YaadSeLogo';
import { YAADSE_EASE } from '../Reveal';

export type AuthMode = 'login' | 'signup' | 'recovery';

interface AuthShellProps {
  title: string;
  subtitle: string;
  mode?: AuthMode;
  switchState?: unknown;
  children: ReactNode;
  footer?: ReactNode;
}

export function AuthShell({
  title,
  subtitle,
  mode = 'recovery',
  switchState,
  children,
  footer,
}: AuthShellProps) {
  return (
    <div className="dashboard-theme min-h-screen flex flex-col">
      <header className="sticky top-0 z-40 bg-[#F3F1EB]/88 backdrop-blur-md border-b border-[#141413]/6">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-center sm:justify-start">
          <Link
            to="/"
            className="group inline-flex items-center whitespace-nowrap shrink-0 py-1 transition-transform active:scale-[0.98]"
          >
            <YaadSeLogo size="sm" />
          </Link>
        </div>
      </header>

      <main className="flex-1 flex flex-col items-center justify-center px-4 sm:px-6 py-10 sm:py-14">
        <motion.section
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.24, ease: YAADSE_EASE }}
          className="w-full max-w-[420px] yaadse-card rounded-[20px] p-6 sm:p-7"
        >
          {mode === 'login' || mode === 'signup' ? (
            <nav
              aria-label="Account mode"
              className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#F0EDE6] border border-[#141413]/6 mb-6"
            >
              <Link
                to="/login"
                state={switchState}
                aria-current={mode === 'login' ? 'page' : undefined}
                className={`h-8 rounded-lg text-[12.5px] font-medium inline-flex items-center justify-center transition-colors whitespace-nowrap shrink-0 ${
                  mode === 'login'
                    ? 'bg-white text-[#141413] shadow-[0_1px_2px_rgba(20,20,19,0.06)]'
                    : 'text-[#5E5B54] hover:text-[#141413]'
                }`}
              >
                Sign in
              </Link>
              <Link
                to="/signup"
                state={switchState}
                aria-current={mode === 'signup' ? 'page' : undefined}
                className={`h-8 rounded-lg text-[12.5px] font-medium inline-flex items-center justify-center transition-colors whitespace-nowrap shrink-0 ${
                  mode === 'signup'
                    ? 'bg-white text-[#141413] shadow-[0_1px_2px_rgba(20,20,19,0.06)]'
                    : 'text-[#5E5B54] hover:text-[#141413]'
                }`}
              >
                Create account
              </Link>
            </nav>
          ) : null}

          <h1 className="text-[24px] leading-[1.14] tracking-[-0.028em] text-[#141413] font-normal">
            {title}
          </h1>
          <p className="mt-1.5 text-[13px] text-[#5E5B54] leading-relaxed">{subtitle}</p>

          <div className="mt-5">{children}</div>

          {footer ? (
            <div className="mt-5 pt-4 border-t border-[#141413]/8 text-[12.5px] text-[#5E5B54]">
              {footer}
            </div>
          ) : null}
        </motion.section>

        <footer className="mt-5 flex flex-wrap items-center justify-center gap-x-2.5 gap-y-1 text-[12px] text-[#6A665E]">
          <Link to="/privacy" className="hover:text-[#141413] transition-colors whitespace-nowrap">
            Privacy
          </Link>
          <span aria-hidden="true">·</span>
          <Link to="/terms" className="hover:text-[#141413] transition-colors whitespace-nowrap">
            Terms
          </Link>
          <span aria-hidden="true">·</span>
          <span>12 Indian languages</span>
        </footer>
      </main>
    </div>
  );
}

export function AuthNotice({
  tone,
  title,
  children,
}: {
  tone: 'error' | 'success';
  title?: string;
  children: ReactNode;
}) {
  const isError = tone === 'error';
  return (
    <div
      role={isError ? 'alert' : 'status'}
      className={`mb-4 rounded-xl border px-3.5 py-2.5 text-[12.5px] leading-relaxed flex items-start gap-2.5 ${
        isError
          ? 'border-[#B4342D]/20 bg-[#FDF2F0] text-[#7D1F1A]'
          : 'border-[#2F6F4E]/20 bg-[#ECF6F0] text-[#1A4B31]'
      }`}
    >
      <HugeiconsIcon
        icon={isError ? Alert02Icon : CheckmarkCircle02Icon}
        size={16}
        strokeWidth={1.8}
        aria-hidden="true"
        className={`shrink-0 mt-0.5 ${isError ? 'text-[#B4342D]' : 'text-[#2F6F4E]'}`}
      />
      <div className="min-w-0">
        {title ? (
          <p className={`font-medium ${isError ? 'text-[#6A1814]' : 'text-[#153D28]'}`}>{title}</p>
        ) : null}
        <div className={title ? 'mt-0.5' : ''}>{children}</div>
      </div>
    </div>
  );
}

export function getPasswordStrength(password: string): {
  score: 0 | 1 | 2 | 3 | 4;
  label: string;
  barColor: string;
  textColor: string;
} {
  if (!password) {
    return {
      score: 0,
      label: 'Use at least 8 characters',
      barColor: 'bg-[#141413]/12',
      textColor: 'text-[#6A665E]',
    };
  }
  let score = 0;
  if (password.length >= 8) score++;
  if (password.length >= 12) score++;
  if (/[A-Z]/.test(password) && /[a-z]/.test(password)) score++;
  if (/\d/.test(password) || /[^A-Za-z0-9]/.test(password)) score++;

  if (password.length < 8) {
    return {
      score: 1,
      label: 'Too short — minimum 8 characters',
      barColor: 'bg-[#B4342D]',
      textColor: 'text-[#8E241E]',
    };
  }
  if (score <= 2) {
    return {
      score: 2,
      label: 'Fair — add a number or uppercase letter',
      barColor: 'bg-[#B57B1B]',
      textColor: 'text-[#7A5210]',
    };
  }
  if (score === 3) {
    return {
      score: 3,
      label: 'Good password',
      barColor: 'bg-[#2F6F4E]',
      textColor: 'text-[#1D4F35]',
    };
  }
  return {
    score: 4,
    label: 'Strong password',
    barColor: 'bg-[#225C3E]',
    textColor: 'text-[#1A4B31]',
  };
}

export function PasswordStrengthMeter({ password }: { password: string }) {
  const strength = getPasswordStrength(password);
  return (
    <div className="mt-2" aria-live="polite">
      <div className="grid grid-cols-4 gap-1" aria-hidden="true">
        {[1, 2, 3, 4].map((segment) => (
          <span
            key={segment}
            className={`h-1 rounded-full transition-colors duration-200 ${
              segment <= strength.score ? strength.barColor : 'bg-[#141413]/10'
            }`}
          />
        ))}
      </div>
      <p className={`mt-1 text-[11.5px] ${strength.textColor}`}>{strength.label}</p>
    </div>
  );
}
