import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'motion/react';
import { HugeiconsIcon } from '@hugeicons/react';
import { ArrowLeft01Icon } from '@hugeicons/core-free-icons';
import { YaadSeLogo } from '../YaadSeLogo';
import { YAADSE_EASE } from '../Reveal';

interface AuthShellProps {
  title: string;
  subtitle: string;
  children: ReactNode;
  footer?: ReactNode;
}

export function AuthShell({ title, subtitle, children, footer }: AuthShellProps) {
  return (
    <div className="min-h-screen bg-[#F3F1EB] text-[#141413] flex flex-col">
      <header className="w-full max-w-5xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
        <Link
          to="/"
          className="inline-flex items-center whitespace-nowrap shrink-0 py-1 transition-transform active:scale-[0.98]"
        >
          <YaadSeLogo size="sm" />
        </Link>

        <Link
          to="/"
          className="yaadse-arrow-back inline-flex items-center gap-1.5 text-[12.5px] font-medium text-[#5E5B54] hover:text-[#141413] transition-colors whitespace-nowrap shrink-0"
        >
          <HugeiconsIcon
            icon={ArrowLeft01Icon}
            size={14}
            strokeWidth={2}
            aria-hidden="true"
            className="yaadse-arrow-back-icon"
          />
          <span>Back to home</span>
        </Link>
      </header>

      <main className="flex-1 flex items-center justify-center px-4 sm:px-6 py-8 sm:py-12">
        <div className="w-full max-w-[920px] grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-10 items-stretch">
          <aside className="hidden lg:flex lg:col-span-5 ref-hero-gradient rounded-[26px] border border-[#141413]/10 p-8 flex-col justify-between relative overflow-hidden">
            <div
              aria-hidden="true"
              className="absolute inset-0 glass-ribs opacity-40 pointer-events-none"
            />
            <div className="relative z-10">
              <p className="text-[12px] text-[#141413]/75 tracking-[0.01em]">
                Family care workspace
              </p>
              <h2 className="mt-3 text-[30px] leading-[1.08] tracking-[-0.03em] text-[#141413] font-normal">
                Calm reminders for your parents. Clarity for you.
              </h2>
              <p className="mt-3 text-[13.5px] leading-relaxed text-[#141413]/75">
                Manage medicine call times, preferred languages, missed-call retries, and family check-in summaries in one private place.
              </p>
            </div>

            <div className="relative z-10 pt-6 border-t border-[#141413]/12 text-[12px] text-[#141413]/75 space-y-1.5">
              <p>12 Indian languages · Mobile &amp; landline calls</p>
              <p>Private per-family records · Pause anytime</p>
            </div>
          </aside>

          <motion.section
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.32, ease: YAADSE_EASE }}
            className="lg:col-span-7 yaadse-card rounded-[24px] p-6 sm:p-9 flex flex-col justify-center"
          >
            <h1 className="text-[26px] sm:text-[32px] leading-[1.1] tracking-[-0.03em] text-[#141413] font-normal">
              {title}
            </h1>
            <p className="mt-2 text-[13.5px] text-[#5E5B54] leading-relaxed">{subtitle}</p>

            <div className="mt-6">{children}</div>

            {footer ? (
              <div className="mt-6 pt-5 border-t border-[#141413]/8 text-[13px] text-[#5E5B54]">
                {footer}
              </div>
            ) : null}
          </motion.section>
        </div>
      </main>
    </div>
  );
}
