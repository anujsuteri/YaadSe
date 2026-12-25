import { useState } from 'react';
import { HugeiconsIcon } from '@hugeicons/react';
import { VolumeHighIcon } from '@hugeicons/core-free-icons';
import { LANGUAGES } from '../data/content';

export function LanguagesSection() {
  const [activeId, setActiveId] = useState<string>('hi');
  const active = LANGUAGES.find((lang) => lang.id === activeId) ?? LANGUAGES[0];

  return (
    <section
      id="languages"
      aria-labelledby="languages-heading"
      className="py-14 sm:py-20 bg-[#EAE7DF]/65 border-y border-[#141413]/7"
    >
      <div className="max-w-5xl mx-auto px-4 sm:px-6 text-center">
        <p className="text-[11px] uppercase tracking-[0.08em] font-medium text-[#5E5B54] mb-2">
          Languages
        </p>
        <h2
          id="languages-heading"
          className="text-[28px] sm:text-[36px] font-normal leading-[1.1] tracking-[-0.025em] text-[#141413]"
        >
          Speaks their language
        </h2>
        <p className="mt-2.5 text-[14px] text-[#5E5B54] max-w-md mx-auto leading-relaxed">
          Tap a language below to preview how YaadSe greets your loved one at medicine time.
        </p>

        {/* Compact white tile grid echoing reference's clean icon row */}
        <div
          role="group"
          aria-label="Choose a language to preview"
          className="mt-8 grid grid-cols-2 sm:grid-cols-5 gap-2.5 max-w-3xl mx-auto"
        >
          {LANGUAGES.map((lang) => {
            const isSelected = lang.id === active.id;
            return (
              <button
                key={lang.id}
                type="button"
                onClick={() => setActiveId(lang.id)}
                aria-pressed={isSelected}
                className={`min-h-[54px] rounded-xl px-3 py-2.5 border transition-colors cursor-pointer flex flex-col items-center justify-center ${
                  isSelected
                    ? 'bg-[#141413] text-[#F3F1EB] border-[#141413]'
                    : 'bg-[#FFFFFF] text-[#141413] border-[#141413]/8 hover:border-[#141413]/30'
                }`}
              >
                <span className="text-[14px] font-medium leading-tight">
                  {lang.nativeName}
                </span>
                <span
                  className={`text-[11px] mt-0.5 ${
                    isSelected ? 'text-[#F3F1EB]/75' : 'text-[#5E5B54]'
                  }`}
                >
                  {lang.name}
                </span>
              </button>
            );
          })}
        </div>

        {/* Sleek centered preview note */}
        <div className="mt-6 max-w-xl mx-auto rounded-2xl bg-[#FFFFFF] border border-[#141413]/8 px-5 py-4 text-left sm:text-center">
          <p className="inline-flex items-center gap-1.5 text-[11.5px] font-medium text-[#5E5B54] mb-1.5">
            <HugeiconsIcon icon={VolumeHighIcon} size={13} strokeWidth={1.8} aria-hidden="true" />
            <span>{active.name} sample greeting</span>
          </p>
          <p className="text-[15px] sm:text-[16px] font-normal text-[#141413] leading-snug">
            &ldquo;{active.greeting}&rdquo;
          </p>
          <p className="mt-1.5 text-[12px] text-[#5E5B54]">
            {active.transliteration}
            {active.id !== 'en' ? ` — ${active.meaning}` : ''}
          </p>
        </div>
      </div>
    </section>
  );
}
