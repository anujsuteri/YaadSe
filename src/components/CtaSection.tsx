import { HugeiconsIcon } from '@hugeicons/react';
import { Call02Icon, HeartCheckIcon } from '@hugeicons/core-free-icons';
import { Sticker } from './Sticker';

interface CtaSectionProps {
  onOpenReminder: () => void;
}

export function CtaSection({ onOpenReminder }: CtaSectionProps) {
  return (
    <section
      aria-labelledby="cta-heading"
      className="pt-12 pb-10 sm:pt-16 sm:pb-14 ref-cta-gradient px-4 sm:px-6 overflow-x-clip"
    >
      <div className="max-w-4xl mx-auto relative">
        {/* Exact reference floating tilted brand badge peeking top-left */}
        <div className="hidden sm:block absolute -top-4 left-4 md:left-10 z-10 pointer-events-none">
          <Sticker
            label="YaadSe"
            tone="coral"
            rotation="left"
            icon={Call02Icon}
            className="text-[13px] px-3.5 py-1.5"
          />
        </div>

        <div className="relative bg-[#FFFFFF] rounded-[28px] px-6 py-11 sm:px-12 sm:py-14 text-center shadow-[0_18px_48px_rgba(20,20,19,0.08)] overflow-hidden">
          <div
            aria-hidden="true"
            className="hidden sm:block absolute bottom-4 left-0 w-36 h-16 ruled-lines-subtle pointer-events-none"
          />
          <div
            aria-hidden="true"
            className="hidden sm:block absolute top-4 right-0 w-32 h-14 ruled-lines-subtle pointer-events-none"
          />

          <p className="text-[12px] font-medium text-[#5E5B54] mb-2">
            Timely calls. Peace of mind.
          </p>
          <h2
            id="cta-heading"
            className="text-[28px] sm:text-[40px] lg:text-[44px] font-normal leading-[1.08] tracking-[-0.03em] text-[#141413] max-w-md mx-auto"
          >
            Care for them, even when you&apos;re away.
          </h2>
          <p className="mt-3 text-[14px] text-[#5E5B54] max-w-sm mx-auto leading-relaxed">
            Set up a gentle reminder call in their language and get a clear summary after every dose.
          </p>

          <div className="mt-6 flex justify-center">
            <button
              type="button"
              onClick={onOpenReminder}
              className="min-h-[42px] px-5 rounded-full bg-[#141413] text-[#F3F1EB] text-[13px] font-medium inline-flex items-center justify-center gap-1.5 hover:bg-[#2E2D2A] active:scale-[0.98] transition-[background-color,transform] cursor-pointer whitespace-nowrap"
            >
              <HugeiconsIcon icon={Call02Icon} size={13} strokeWidth={2} aria-hidden="true" />
              <span>Set a reminder</span>
            </button>
          </div>
        </div>

        {/* Exact reference small round accent sticker peeking bottom-right */}
        <div className="hidden sm:block absolute -bottom-3 right-6 md:right-12 z-10 pointer-events-none">
          <Sticker
            label="Peace of mind"
            tone="mustard"
            rotation="right"
            icon={HeartCheckIcon}
          />
        </div>
      </div>
    </section>
  );
}
