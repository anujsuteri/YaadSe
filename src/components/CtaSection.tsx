import { motion } from 'motion/react';
import { HugeiconsIcon } from '@hugeicons/react';
import { Call02Icon, HeartCheckIcon } from '@hugeicons/core-free-icons';
import { Sticker } from './Sticker';
import { ParallaxFloat, ScrollReveal } from './Reveal';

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
          <ParallaxFloat offset={10} rotateOffset={3}>
            <Sticker
              label="YaadSe"
              tone="coral"
              rotation="left"
              icon={Call02Icon}
              className="text-[13px] px-3.5 py-1.5"
            />
          </ParallaxFloat>
        </div>

        <ScrollReveal>
          <div className="relative yaadse-card-elevated rounded-[26px] px-6 py-10 sm:px-12 sm:py-14 text-center overflow-hidden">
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
            <p className="mt-3 text-[13.5px] text-[#5E5B54] max-w-sm mx-auto leading-relaxed">
              Set up a gentle reminder call in their language and get a clear summary after every dose.
            </p>

            <div className="mt-6 flex justify-center">
              <motion.button
                type="button"
                whileHover={{ y: -1 }}
                whileTap={{ scale: 0.97 }}
                onClick={onOpenReminder}
                className="min-h-[38px] px-5 rounded-full yaadse-btn-dark text-[12.5px] font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <HugeiconsIcon icon={Call02Icon} size={13} strokeWidth={2} aria-hidden="true" />
                <span>Set a reminder</span>
              </motion.button>
            </div>
          </div>
        </ScrollReveal>

        {/* Exact reference small round accent sticker peeking bottom-right */}
        <div className="hidden sm:block absolute -bottom-3 right-6 md:right-12 z-10 pointer-events-none">
          <ParallaxFloat offset={-10} rotateOffset={-3}>
            <Sticker
              label="Peace of mind"
              tone="mustard"
              rotation="right"
              icon={HeartCheckIcon}
            />
          </ParallaxFloat>
        </div>
      </div>
    </section>
  );
}
