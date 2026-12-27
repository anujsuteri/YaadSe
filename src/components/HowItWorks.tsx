import { Link } from 'react-router-dom';
import { motion } from 'motion/react';
import { HugeiconsIcon } from '@hugeicons/react';
import { ArrowRight01Icon } from '@hugeicons/core-free-icons';
import { HOW_IT_WORKS_STEPS } from '../data/content';
import { FilledIcon } from './dashboard/FilledIcon';
import { ParallaxFloat, ScrollReveal, StaggerGroup, StaggerItem, YAADSE_EASE } from './Reveal';

export function HowItWorks() {
  return (
    <section
      id="how-it-works"
      aria-labelledby="how-it-works-heading"
      className="py-10 sm:py-20 bg-[#EAE7DF] relative overflow-x-clip"
    >
      {/* Subtle geometric accents */}
      <div
        aria-hidden="true"
        className="hidden sm:block absolute top-10 left-8 pointer-events-none"
      >
        <ParallaxFloat offset={14} rotateOffset={8}>
          <div className="w-5 h-5 bg-[#83BEF8] rotate-12 rounded-[2px] opacity-85" />
        </ParallaxFloat>
      </div>
      <div
        aria-hidden="true"
        className="hidden sm:block absolute top-16 left-20 pointer-events-none"
      >
        <ParallaxFloat offset={-10} rotateOffset={-10}>
          <div className="w-4 h-4 bg-[#E994B0] rotate-45 rounded-[2px] opacity-85" />
        </ParallaxFloat>
      </div>
      <div
        aria-hidden="true"
        className="hidden md:block absolute top-12 right-0 w-40 h-20 ruled-lines-subtle pointer-events-none"
      />

      <div className="max-w-5xl mx-auto px-4 sm:px-6">
        <ScrollReveal className="max-w-md mx-auto text-center mb-6 sm:mb-10">
          <h2
            id="how-it-works-heading"
            className="text-[24px] sm:text-[36px] font-normal leading-[1.1] tracking-[-0.025em] text-[#141413]"
          >
            Three simple steps
          </h2>
          <p className="mt-2 sm:mt-2.5 text-[13px] sm:text-[14px] text-[#5E5B54] leading-relaxed">
            Set the time once, let YaadSe place the call, and read a clear family summary afterward.
          </p>
        </ScrollReveal>

        {/* Matte sky-to-coral gradient frame wrapping three step cards */}
        <ScrollReveal delay={0.05}>
          <div className="ref-frame-gradient rounded-[22px] p-2 sm:p-2.5">
            <StaggerGroup className="grid grid-cols-1 md:grid-cols-3 gap-2 sm:gap-2.5">
              {HOW_IT_WORKS_STEPS.map((step) => (
                <StaggerItem key={step.id}>
                  <motion.div
                    whileHover={{ y: -2 }}
                    transition={{ duration: 0.22, ease: YAADSE_EASE }}
                    className="group h-full rounded-2xl yaadse-card px-4 py-5 sm:px-6 sm:py-7 text-center flex flex-col items-center justify-between gap-2"
                  >
                    <span className="yaadse-icon-pop text-[#141413] mb-1.5 inline-flex items-center justify-center">
                      <FilledIcon
                        name={
                          step.id === 'set'
                            ? 'clock'
                            : step.id === 'call'
                              ? 'callRinging'
                              : 'chat'
                        }
                        size={22}
                      />
                    </span>
                    <span className="text-[11px] font-medium text-[#5E5B54] tabular-nums">
                      {step.number}
                    </span>
                    <h3 className="text-[15.5px] font-medium text-[#141413] leading-snug">
                      {step.title}
                    </h3>
                    <p className="text-[12.5px] text-[#5E5B54] leading-relaxed max-w-[26ch]">
                      {step.description}
                    </p>
                  </motion.div>
                </StaggerItem>
              ))}
            </StaggerGroup>
          </div>
        </ScrollReveal>

        <ScrollReveal delay={0.08} className="mt-6 text-center">
          <Link
            to="/how-it-works"
            className="yaadse-arrow-link yaadse-underline inline-flex items-center gap-1.5 text-[12.5px] font-medium text-[#141413] transition-colors"
          >
            <span>See how every call works</span>
            <HugeiconsIcon
              icon={ArrowRight01Icon}
              size={13}
              strokeWidth={2}
              aria-hidden="true"
              className="yaadse-arrow"
            />
          </Link>
        </ScrollReveal>
      </div>
    </section>
  );
}
