import { HugeiconsIcon } from '@hugeicons/react';
import {
  Medicine02Icon,
  HeartCheckIcon,
  Alert02Icon,
  CallMissed01Icon,
  Notification02Icon,
  Clock01Icon,
} from '@hugeicons/core-free-icons';
import { FEATURES } from '../data/content';
import { StatusBadge } from './StatusBadge';

export function FeaturesSection() {
  return (
    <section
      id="features"
      aria-labelledby="features-heading"
      className="py-14 sm:py-20 bg-[#F3F1EB] relative overflow-x-clip"
    >
      <div
        aria-hidden="true"
        className="hidden lg:block absolute top-12 right-0 w-44 h-24 ruled-lines-subtle pointer-events-none"
      />

      <div className="max-w-5xl mx-auto px-4 sm:px-6">
        <div className="max-w-md mx-auto text-center mb-10 sm:mb-12">
          <h2
            id="features-heading"
            className="text-[28px] sm:text-[36px] font-normal leading-[1.1] tracking-[-0.025em] text-[#141413]"
          >
            Built around real family routines
          </h2>
          <p className="mt-2.5 text-[14px] text-[#5E5B54] leading-relaxed">
            Calm, specific calls that tell you what was taken and how they feel.
          </p>
        </div>

        {/* Reference-matched 2-up wide + narrow asymmetric rounded bento tiles */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
          {FEATURES.map((feature) => {
            const colSpan =
              feature.size === 'wide' ? 'md:col-span-7' : 'md:col-span-5';

            return (
              <article
                key={feature.id}
                className={`${colSpan} rounded-2xl bg-[#E8E5DC] p-5 sm:p-6 flex flex-col justify-between gap-6`}
              >
                {/* Compact floating visual vignette inside tile */}
                <div className="min-h-[144px] flex items-center justify-center">
                  {feature.id === 'medicine' ? (
                    <div className="w-full max-w-[330px] rounded-xl bg-[#FFFFFF] border border-[#141413]/7 shadow-[0_8px_22px_rgba(20,20,19,0.06)] p-3.5 -rotate-1 flex flex-col gap-2.5">
                      <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#141413]/6">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="w-6 h-6 rounded-md bg-[#FF7850]/18 text-[#9E3213] inline-flex items-center justify-center shrink-0">
                            <HugeiconsIcon icon={Medicine02Icon} size={13} strokeWidth={1.8} aria-hidden="true" />
                          </span>
                          <span className="text-[12.5px] font-medium text-[#141413] truncate">
                            Amlodipine 5 mg · 8:00 AM
                          </span>
                        </div>
                        <StatusBadge status="taken" />
                      </div>
                      <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#141413]/6">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="w-6 h-6 rounded-md bg-[#83BEF8]/25 text-[#1B426E] inline-flex items-center justify-center shrink-0">
                            <HugeiconsIcon icon={Medicine02Icon} size={13} strokeWidth={1.8} aria-hidden="true" />
                          </span>
                          <span className="text-[12.5px] font-medium text-[#141413] truncate">
                            Metformin 500 mg · 1:30 PM
                          </span>
                        </div>
                        <StatusBadge status="scheduled" />
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="w-6 h-6 rounded-md bg-[#CFBD3D]/28 text-[#4D4508] inline-flex items-center justify-center shrink-0">
                            <HugeiconsIcon icon={Medicine02Icon} size={13} strokeWidth={1.8} aria-hidden="true" />
                          </span>
                          <span className="text-[12.5px] font-medium text-[#141413] truncate">
                            Atorvastatin 10 mg · 9:00 PM
                          </span>
                        </div>
                        <StatusBadge status="scheduled" />
                      </div>
                    </div>
                  ) : null}

                  {feature.id === 'wellness' ? (
                    <div className="w-full max-w-[270px] rounded-xl bg-[#FFFFFF] border border-[#141413]/7 shadow-[0_8px_22px_rgba(20,20,19,0.06)] p-3.5 rotate-1 flex flex-col gap-2.5">
                      <div className="flex items-center gap-2 text-[12px] font-medium text-[#141413]">
                        <span className="w-6 h-6 rounded-full bg-[#E994B0]/30 text-[#7A2544] inline-flex items-center justify-center shrink-0">
                          <HugeiconsIcon icon={HeartCheckIcon} size={13} strokeWidth={1.8} aria-hidden="true" />
                        </span>
                        <span>How are you feeling today?</span>
                      </div>
                      <div className="flex flex-wrap gap-1.5 text-[11px] font-medium">
                        <span className="px-2.5 py-1 rounded-full bg-[#E6F4EC] text-[#155233]">
                          Rested
                        </span>
                        <span className="px-2.5 py-1 rounded-full bg-[#F3F1EB] text-[#5E5B54]">
                          Tired
                        </span>
                        <span className="px-2.5 py-1 rounded-full bg-[#FFEBE4] text-[#8F2D14]">
                          Dizzy
                        </span>
                      </div>
                    </div>
                  ) : null}

                  {feature.id === 'problem' ? (
                    <div className="w-full max-w-[270px] rounded-xl bg-[#FFFFFF] border border-[#141413]/7 shadow-[0_8px_22px_rgba(20,20,19,0.06)] p-3.5 -rotate-1 flex flex-col gap-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[#8F2D14]">
                          <HugeiconsIcon icon={Notification02Icon} size={13} strokeWidth={1.9} aria-hidden="true" />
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
                    <div className="w-full max-w-[330px] rounded-xl bg-[#FFFFFF] border border-[#141413]/7 shadow-[0_8px_22px_rgba(20,20,19,0.06)] p-3.5 rotate-1 flex flex-col gap-2.5">
                      <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#141413]/6">
                        <span className="inline-flex items-center gap-1.5 text-[12px] text-[#141413]">
                          <HugeiconsIcon icon={Clock01Icon} size={13} strokeWidth={1.8} aria-hidden="true" />
                          <span className="tabular-nums">5:00 PM · First call</span>
                        </span>
                        <StatusBadge status="no_answer" />
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 text-[12px] text-[#141413]">
                          <HugeiconsIcon icon={CallMissed01Icon} size={13} strokeWidth={1.8} aria-hidden="true" />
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
                    <HugeiconsIcon
                      icon={
                        feature.id === 'medicine'
                          ? Medicine02Icon
                          : feature.id === 'wellness'
                            ? HeartCheckIcon
                            : feature.id === 'problem'
                              ? Alert02Icon
                              : CallMissed01Icon
                      }
                      size={15}
                      strokeWidth={1.7}
                      className="text-[#141413] shrink-0"
                      aria-hidden="true"
                    />
                    <h3 className="text-[16px] font-medium text-[#141413] leading-snug">
                      {feature.title}
                    </h3>
                  </div>
                  <p className="text-[13px] text-[#5E5B54] leading-relaxed max-w-[46ch]">
                    {feature.description}
                  </p>
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}
