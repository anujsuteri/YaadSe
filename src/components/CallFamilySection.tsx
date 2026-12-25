import { Link } from 'react-router-dom';
import { HugeiconsIcon } from '@hugeicons/react';
import { ArrowRight01Icon } from '@hugeicons/core-free-icons';
import { FilledIcon } from './dashboard/FilledIcon';
import { ScrollReveal, StaggerGroup, StaggerItem } from './Reveal';

export function CallFamilySection() {
  return (
    <section
      id="call-family-more"
      aria-labelledby="call-family-heading"
      className="py-12 sm:py-16 bg-[#F3F1EB]"
    >
      <div className="max-w-5xl mx-auto px-4 sm:px-6">
        <ScrollReveal>
          <div className="ref-frame-gradient rounded-[24px] p-[6px]">
            <div className="rounded-[18px] yaadse-card px-5 py-7 sm:px-9 sm:py-9">
              <div className="max-w-xl">
                <p className="text-[11.5px] font-medium uppercase tracking-[0.06em] text-[#5E5B54] mb-2">
                  Call Family More
                </p>
                <h2
                  id="call-family-heading"
                  className="text-[24px] sm:text-[32px] font-normal leading-[1.1] tracking-[-0.025em] text-[#141413]"
                >
                  YaadSe tells you when your parents need to hear from you.
                </h2>
                <p className="mt-2.5 text-[13.5px] text-[#5E5B54] leading-relaxed">
                  YaadSe does not replace family calls. It handles the daily medicine reminder and quick check-in, then gives you the right moment — and the exact reason from their summary — to pick up the phone yourself.
                </p>
              </div>

              <StaggerGroup className="mt-6 grid grid-cols-1 md:grid-cols-2 gap-3.5" stagger={0.07}>
                <StaggerItem y={12}>
                  <div className="h-full rounded-2xl bg-[#FAF9F5] border border-[#FF7850]/40 p-4 sm:p-5 flex flex-col justify-between gap-3">
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-2">
                        <span className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[#141413]">
                          <FilledIcon name="alert" size={14} className="text-[#C93B17]" />
                          <span>When something needs attention</span>
                        </span>
                        <span className="text-[11px] text-[#5E5B54]">Sample data</span>
                      </div>
                      <p className="text-[15.5px] font-medium text-[#141413]">
                        Call Amma
                      </p>
                      <p className="mt-1 text-[13px] text-[#35332E] leading-relaxed">
                        &ldquo;Felt dizzy before lunch. Worth a quick check-in call.&rdquo;
                      </p>
                    </div>
                    <p className="text-[11.5px] text-[#5E5B54] pt-2 border-t border-[#141413]/7">
                      Shown directly from the latest call summary — never guessed or invented.
                    </p>
                  </div>
                </StaggerItem>

                <StaggerItem y={12}>
                  <div className="h-full rounded-2xl bg-[#FAF9F5] border border-[#83BEF8]/55 p-4 sm:p-5 flex flex-col justify-between gap-3">
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-2">
                        <span className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[#141413]">
                          <FilledIcon name="heart" size={14} className="text-[#1E5C99]" />
                          <span>When all is well</span>
                        </span>
                        <span className="text-[11px] text-[#5E5B54]">Sample data</span>
                      </div>
                      <p className="text-[15.5px] font-medium text-[#141413]">
                        Call Amma to say hello
                      </p>
                      <p className="mt-1 text-[13px] text-[#35332E] leading-relaxed">
                        From today&apos;s check-in: Calm and rested · Finished lunch (dal and roti).
                      </p>
                    </div>
                    <p className="text-[11.5px] text-[#5E5B54] pt-2 border-t border-[#141413]/7">
                      Even on good days, a real voice from family means the most.
                    </p>
                  </div>
                </StaggerItem>
              </StaggerGroup>

              <div className="mt-5 flex flex-wrap items-center justify-between gap-3 text-[12.5px]">
                <span className="text-[#5E5B54]">
                  No button triggers an AI call — only you decide when to dial your parents.
                </span>
                <Link
                  to="/dashboard"
                  className="inline-flex items-center gap-1.5 font-medium text-[#141413] hover:underline underline-offset-4 whitespace-nowrap"
                >
                  <span>Open Today screen</span>
                  <HugeiconsIcon icon={ArrowRight01Icon} size={13} strokeWidth={2} aria-hidden="true" />
                </Link>
              </div>
            </div>
          </div>
        </ScrollReveal>
      </div>
    </section>
  );
}
