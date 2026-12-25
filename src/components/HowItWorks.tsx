import { HugeiconsIcon } from '@hugeicons/react';
import {
  TimeScheduleIcon,
  CallRinging02Icon,
  Chat01Icon,
} from '@hugeicons/core-free-icons';
import { HOW_IT_WORKS_STEPS } from '../data/content';

export function HowItWorks() {
  return (
    <section
      id="how-it-works"
      aria-labelledby="how-it-works-heading"
      className="py-14 sm:py-20 bg-[#EAE7DF] relative overflow-x-clip"
    >
      {/* Subtle flat geometric shapes echoing reference brand sheet */}
      <div
        aria-hidden="true"
        className="hidden sm:block absolute top-10 left-8 w-5 h-5 bg-[#83BEF8] rotate-12 rounded-[2px] opacity-85 pointer-events-none"
      />
      <div
        aria-hidden="true"
        className="hidden sm:block absolute top-16 left-20 w-4 h-4 bg-[#E994B0] rotate-45 rounded-[2px] opacity-85 pointer-events-none"
      />
      <div
        aria-hidden="true"
        className="hidden md:block absolute top-12 right-0 w-40 h-20 ruled-lines-subtle pointer-events-none"
      />

      <div className="max-w-5xl mx-auto px-4 sm:px-6">
        <div className="max-w-md mx-auto text-center mb-8 sm:mb-10">
          <h2
            id="how-it-works-heading"
            className="text-[28px] sm:text-[36px] font-normal leading-[1.1] tracking-[-0.025em] text-[#141413]"
          >
            Three simple steps
          </h2>
          <p className="mt-2.5 text-[14px] text-[#5E5B54] leading-relaxed">
            Set the time once, let YaadSe place the call, and read a clear family summary afterward.
          </p>
        </div>

        {/* Exact reference Sky-to-Coral gradient frame wrapping 3 slim white cards */}
        <div className="ref-frame-gradient rounded-[22px] p-2 sm:p-2.5 shadow-[0_12px_36px_rgba(20,20,19,0.06)]">
          <ol className="grid grid-cols-1 md:grid-cols-3 gap-2 sm:gap-2.5">
            {HOW_IT_WORKS_STEPS.map((step) => (
              <li
                key={step.id}
                className="rounded-2xl bg-[#FFFFFF] px-5 py-7 sm:px-6 sm:py-8 text-center flex flex-col items-center justify-between gap-2"
              >
                <div className="w-8 h-8 rounded-lg bg-[#F3F1EB] border border-[#141413]/7 text-[#141413] inline-flex items-center justify-center mb-2">
                  <HugeiconsIcon
                    icon={
                      step.id === 'set'
                        ? TimeScheduleIcon
                        : step.id === 'call'
                          ? CallRinging02Icon
                          : Chat01Icon
                    }
                    size={16}
                    strokeWidth={1.7}
                    aria-hidden="true"
                  />
                </div>
                <span className="text-[11px] font-medium text-[#5E5B54] tabular-nums">
                  {step.number}
                </span>
                <h3 className="text-[16px] font-medium text-[#141413] leading-snug">
                  {step.title}
                </h3>
                <p className="text-[13px] text-[#5E5B54] leading-relaxed max-w-[26ch]">
                  {step.description}
                </p>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  );
}
