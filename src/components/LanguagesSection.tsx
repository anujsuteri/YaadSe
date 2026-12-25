import { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { HugeiconsIcon } from '@hugeicons/react';
import { VolumeHighIcon } from '@hugeicons/core-free-icons';
import { LANGUAGES } from '../data/content';
import { ScrollReveal, YAADSE_EASE } from './Reveal';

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
        <ScrollReveal>
          <p className="text-[12px] font-medium text-[#5E5B54] mb-2">
            Languages
          </p>
          <h2
            id="languages-heading"
            className="text-[28px] sm:text-[36px] font-normal leading-[1.1] tracking-[-0.025em] text-[#141413]"
          >
            Speaks their language
          </h2>
          <p className="mt-2.5 text-[13.5px] text-[#5E5B54] max-w-md mx-auto leading-relaxed">
            Tap a language below to preview how YaadSe greets your loved one at medicine time.
          </p>
        </ScrollReveal>

        {/* Compact white tile grid echoing reference's clean icon row */}
        <ScrollReveal delay={0.06}>
          <div
            role="group"
            aria-label="Choose a language to preview"
            className="mt-8 grid grid-cols-2 sm:grid-cols-5 gap-2.5 max-w-3xl mx-auto"
          >
            {LANGUAGES.map((lang) => {
              const isSelected = lang.id === active.id;
              return (
                <motion.button
                  key={lang.id}
                  type="button"
                  whileTap={{ scale: 0.97 }}
                  onClick={() => setActiveId(lang.id)}
                  aria-pressed={isSelected}
                  className={`relative min-h-[54px] rounded-xl px-3 py-2.5 transition-colors cursor-pointer flex flex-col items-center justify-center ${
                    isSelected
                      ? 'text-[#F3F1EB]'
                      : 'yaadse-card hover:-translate-y-[1px]'
                  }`}
                >
                  {isSelected ? (
                    <motion.span
                      layoutId="active-language-tile"
                      transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                      className="absolute inset-0 rounded-xl yaadse-btn-dark"
                    />
                  ) : null}
                  <span className="relative z-10 text-[13.5px] font-medium leading-tight">
                    {lang.nativeName}
                  </span>
                  <span
                    className={`relative z-10 text-[11px] mt-0.5 ${
                      isSelected ? 'text-[#F3F1EB]/75' : 'text-[#5E5B54]'
                    }`}
                  >
                    {lang.name}
                  </span>
                </motion.button>
              );
            })}
          </div>
        </ScrollReveal>

        {/* Sleek centered preview note */}
        <ScrollReveal delay={0.1}>
          <div className="mt-6 max-w-xl mx-auto rounded-2xl yaadse-card px-5 py-4 text-left sm:text-center min-h-[108px] flex flex-col justify-center">
            <AnimatePresence mode="wait">
              <motion.div
                key={active.id}
                initial={{ opacity: 0, y: 5 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.2, ease: YAADSE_EASE }}
              >
                <p className="inline-flex items-center gap-1.5 text-[11.5px] font-medium text-[#5E5B54] mb-1.5">
                  <HugeiconsIcon icon={VolumeHighIcon} size={13} strokeWidth={1.8} aria-hidden="true" />
                  <span>{active.name} sample greeting</span>
                </p>
                <p className="text-[14.5px] sm:text-[15.5px] font-normal text-[#141413] leading-snug">
                  &ldquo;{active.greeting}&rdquo;
                </p>
                <p className="mt-1.5 text-[12px] text-[#5E5B54]">
                  {active.transliteration}
                  {active.id !== 'en' ? ` — ${active.meaning}` : ''}
                </p>
              </motion.div>
            </AnimatePresence>
          </div>
        </ScrollReveal>
      </div>
    </section>
  );
}
