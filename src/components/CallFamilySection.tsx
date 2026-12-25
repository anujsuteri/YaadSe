import { Link } from 'react-router-dom';
import { motion } from 'motion/react';
import { HugeiconsIcon } from '@hugeicons/react';
import { ArrowRight01Icon } from '@hugeicons/core-free-icons';
import { FilledIcon } from './dashboard/FilledIcon';
import { ScrollReveal, StaggerGroup, StaggerItem, YAADSE_EASE } from './Reveal';

export function CallFamilySection() {
  return (
    <section
      id="call-family-more"
      aria-labelledby="call-family-heading"
      className="py-16 sm:py-22 bg-[#F3F1EB] border-y border-[#141413]/[0.06]"
    >
      <div className="max-w-5xl mx-auto px-4 sm:px-6">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
          <ScrollReveal className="lg:col-span-5">
            <div className="inline-flex items-center gap-2 text-[11.5px] font-medium uppercase tracking-[0.08em] text-[#5E5B54] mb-3">
              <span aria-hidden="true" className="w-2 h-2 rounded-full bg-[#FF7850]" />
              <span>Call Family More</span>
            </div>

            <h2
              id="call-family-heading"
              className="text-[28px] sm:text-[36px] font-normal leading-[1.08] tracking-[-0.028em] text-[#141413]"
            >
              YaadSe tells you when your parents need to hear from you.
            </h2>

            <p className="mt-3.5 text-[14.5px] text-[#5E5B54] leading-relaxed max-w-[38ch]">
              It handles the daily reminder and check-in — never replacing your call, just showing you the right moment to pick up the phone.
            </p>

            <div className="mt-6 flex flex-wrap items-center gap-4">
              <Link
                to="/dashboard"
                className="min-h-[40px] px-4.5 rounded-full bg-[#141413] text-[#F3F1EB] hover:bg-[#2A2926] transition-colors text-[12.5px] font-medium inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <span>Open Today screen</span>
                <HugeiconsIcon icon={ArrowRight01Icon} size={13} strokeWidth={2} aria-hidden="true" />
              </Link>
              <span className="text-[12px] text-[#5E5B54]">
                No button triggers an AI call.
              </span>
            </div>
          </ScrollReveal>

          <div className="lg:col-span-7">
            <StaggerGroup className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-3.5" stagger={0.08}>
              <StaggerItem y={12}>
                <motion.article
                  whileHover={{ y: -2 }}
                  transition={{ duration: 0.2, ease: YAADSE_EASE }}
                  className="rounded-2xl bg-[#FFF2EE] border border-[#141413]/[0.08] p-5 sm:px-6 sm:py-5 flex items-start gap-3.5"
                >
                  <span className="mt-0.5 shrink-0">
                    <FilledIcon name="alert" size={18} className="text-[#C93B17]" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11.5px] font-medium text-[#9A2D11]">
                        When something is off
                      </span>
                      <span className="text-[11px] text-[#5E5B54]">Sample data</span>
                    </div>
                    <h3 className="mt-1 text-[17px] font-medium text-[#141413] leading-snug">
                      Call Amma
                    </h3>
                    <p className="mt-0.5 text-[13.5px] text-[#35332E] leading-relaxed">
                      &ldquo;Felt dizzy before lunch. Worth a quick check-in call.&rdquo;
                    </p>
                  </div>
                </motion.article>
              </StaggerItem>

              <StaggerItem y={12}>
                <motion.article
                  whileHover={{ y: -2 }}
                  transition={{ duration: 0.2, ease: YAADSE_EASE }}
                  className="rounded-2xl bg-[#EEF6FE] border border-[#141413]/[0.08] p-5 sm:px-6 sm:py-5 flex items-start gap-3.5"
                >
                  <span className="mt-0.5 shrink-0">
                    <FilledIcon name="heart" size={18} className="text-[#1E5C99]" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11.5px] font-medium text-[#1E5C99]">
                        When all is well
                      </span>
                      <span className="text-[11px] text-[#5E5B54]">Sample data</span>
                    </div>
                    <h3 className="mt-1 text-[17px] font-medium text-[#141413] leading-snug">
                      Call Amma to say hello
                    </h3>
                    <p className="mt-0.5 text-[13.5px] text-[#35332E] leading-relaxed">
                      Calm and rested · Finished lunch (dal and roti)
                    </p>
                  </div>
                </motion.article>
              </StaggerItem>
            </StaggerGroup>

            <p className="mt-3 text-[11.5px] text-[#5E5B54] px-1">
              Details come straight from the call summary — never guessed or invented.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
