import { Link } from 'react-router-dom';
import { motion } from 'motion/react';
import { HugeiconsIcon } from '@hugeicons/react';
import { ArrowRight01Icon } from '@hugeicons/core-free-icons';
import { FEATURES } from '../data/content';
import { StatusBadge } from './StatusBadge';
import { FilledIcon } from './dashboard/FilledIcon';
import { ScrollReveal, StaggerGroup, StaggerItem, YAADSE_EASE } from './Reveal';

export function FeaturesSection() {
  return (
    <section
      id="features"
      aria-labelledby="features-heading"
      className="py-10 sm:py-20 bg-[#F3F1EB] relative overflow-x-clip"
    >
      <div
        aria-hidden="true"
        className="hidden lg:block absolute top-12 right-0 w-44 h-24 ruled-lines-subtle pointer-events-none"
      />

      <div className="max-w-5xl mx-auto px-4 sm:px-6">
        <ScrollReveal className="max-w-md mx-auto text-center mb-7 sm:mb-12">
          <h2
            id="features-heading"
            className="text-[24px] sm:text-[36px] font-normal leading-[1.1] tracking-[-0.025em] text-[#141413]"
          >
            Built around real family routines
          </h2>
          <p className="mt-2 sm:mt-2.5 text-[13px] sm:text-[13.5px] text-[#5E5B54] leading-relaxed">
            Calm, specific calls that tell you what was taken and how they feel.
          </p>
        </ScrollReveal>

        {/* Asymmetric 2-up rounded bento tiles */}
        <StaggerGroup className="grid grid-cols-1 md:grid-cols-12 gap-4">
          {FEATURES.map((feature) => {
            const colSpan =
              feature.size === 'wide' ? 'md:col-span-7' : 'md:col-span-5';

            return (
              <StaggerItem key={feature.id} className={colSpan}>
                <motion.article
                  whileHover={{ y: -2 }}
                  transition={{ duration: 0.22, ease: YAADSE_EASE }}
                  className="h-full rounded-2xl yaadse-card-sand p-4 sm:p-6 flex flex-col justify-between gap-4 sm:gap-6 group"
                >
                  {/* Compact floating visual vignette inside tile */}
                  <div className="min-h-[126px] sm:min-h-[144px] flex items-center justify-center">
                    {feature.id === 'medicine' ? (
                      <div className="w-full max-w-[330px] rounded-xl yaadse-card p-3.5 -rotate-1 group-hover:rotate-0 transition-transform duration-300 flex flex-col gap-2.5">
                        <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#141413]/7">
                          <div className="flex items-center gap-2 min-w-0">
                            <FilledIcon name="medicine" size={14} className="text-[#D94E2A]" />
                            <span className="text-[12px] font-medium text-[#141413] truncate">
                              Amlodipine 5 mg · 8:00 AM
                            </span>
                          </div>
                          <StatusBadge status="taken" />
                        </div>
                        <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#141413]/7">
                          <div className="flex items-center gap-2 min-w-0">
                            <FilledIcon name="medicine" size={14} className="text-[#2669AE]" />
                            <span className="text-[12px] font-medium text-[#141413] truncate">
                              Metformin 500 mg · 1:30 PM
                            </span>
                          </div>
                          <StatusBadge status="scheduled" />
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <FilledIcon name="medicine" size={14} className="text-[#917F08]" />
                            <span className="text-[12px] font-medium text-[#141413] truncate">
                              Atorvastatin 10 mg · 9:00 PM
                            </span>
                          </div>
                          <StatusBadge status="scheduled" />
                        </div>
                      </div>
                    ) : null}

                    {feature.id === 'wellness' ? (
                      <div className="w-full max-w-[270px] rounded-xl yaadse-card p-3.5 rotate-1 group-hover:rotate-0 transition-transform duration-300 flex flex-col gap-2.5">
                        <div className="flex items-center gap-2 text-[12px] font-medium text-[#141413]">
                          <FilledIcon name="heart" size={14} className="text-[#C84E79]" />
                          <span>How are you feeling today?</span>
                        </div>
                        <div className="flex flex-wrap gap-1.5 text-[11px] font-medium">
                          <span className="px-2.5 py-1 rounded-full bg-[#83BEF8]/28 text-[#141413]">
                            Rested
                          </span>
                          <span className="px-2.5 py-1 rounded-full bg-[#F3F1EB] text-[#5E5B54]">
                            Tired
                          </span>
                          <span className="px-2.5 py-1 rounded-full bg-[#FF7850]/24 text-[#141413]">
                            Dizzy
                          </span>
                        </div>
                      </div>
                    ) : null}

                    {feature.id === 'problem' ? (
                      <div className="w-full max-w-[270px] rounded-xl yaadse-card p-3.5 -rotate-1 group-hover:rotate-0 transition-transform duration-300 flex flex-col gap-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[#141413]">
                            <FilledIcon name="bell" size={13} className="text-[#D94E2A]" />
                            <span>Problem alert</span>
                          </span>
                          <StatusBadge status="not_taken" />
                        </div>
                        <p className="text-[11.5px] text-[#5E5B54] leading-snug">
                          Skipped lunch dose and felt light-headed. Family notified to check in.
                        </p>
                      </div>
                    ) : null}

                    {feature.id === 'missed' ? (
                      <div className="w-full max-w-[330px] rounded-xl yaadse-card p-3.5 rotate-1 group-hover:rotate-0 transition-transform duration-300 flex flex-col gap-2.5">
                        <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#141413]/7">
                          <span className="inline-flex items-center gap-1.5 text-[12px] text-[#141413]">
                            <FilledIcon name="clock" size={13} className="text-[#5E5B54]" />
                            <span className="tabular-nums">5:00 PM · First call</span>
                          </span>
                          <StatusBadge status="no_answer" />
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 text-[12px] text-[#141413]">
                            <FilledIcon name="callMissed" size={13} className="text-[#C76512]" />
                            <span className="tabular-nums">5:15 PM · Retry &amp; alert</span>
                          </span>
                          <StatusBadge status="no_answer" />
                        </div>
                      </div>
                    ) : null}
                  </div>

                  {/* Bottom left compact title & copy */}
                  <div>
                    <div className="flex items-center gap-2 mb-1">
                      <span className="yaadse-icon-pop inline-flex">
                        <FilledIcon
                          name={
                            feature.id === 'medicine'
                              ? 'medicine'
                              : feature.id === 'wellness'
                                ? 'heart'
                                : feature.id === 'problem'
                                  ? 'alert'
                                  : 'callMissed'
                          }
                          size={15}
                          className="text-[#141413]"
                        />
                      </span>
                      <h3 className="text-[15.5px] font-medium text-[#141413] leading-snug">
                        {feature.title}
                      </h3>
                    </div>
                    <p className="text-[12.5px] text-[#5E5B54] leading-relaxed max-w-[46ch]">
                      {feature.description}
                    </p>
                  </div>
                </motion.article>
              </StaggerItem>
            );
          })}
        </StaggerGroup>

        <ScrollReveal delay={0.08} className="mt-7 text-center">
          <Link
            to="/features"
            className="yaadse-arrow-link yaadse-underline inline-flex items-center gap-1.5 text-[12.5px] font-medium text-[#141413] transition-colors"
          >
            <span>Explore all features</span>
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
