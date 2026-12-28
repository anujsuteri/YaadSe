import { useState } from 'react';
import { Link } from 'react-router-dom';
import { LayoutGroup, motion, AnimatePresence } from 'motion/react';
import { HugeiconsIcon } from '@hugeicons/react';
import { ArrowRight01Icon, VolumeHighIcon } from '@hugeicons/core-free-icons';
import { LANGUAGES } from '../data/content';
import { ScrollReveal, YAADSE_EASE } from './Reveal';

export function LanguagesSection() {
  const [activeId, setActiveId] = useState<string>('hi');
  const active = LANGUAGES.find((lang) => lang.id === activeId) ?? LANGUAGES[0];

  return (
    <section
      id="languages"
      aria-labelledby="languages-heading"
      className="py-10 sm:py-20 bg-[#EAE7DF]/65 border-y border-[#141413]/7"
    >
      <div className="max-w-5xl mx-auto px-4 sm:px-6 text-center">
        <ScrollReveal>
          <p className="text-[11.5px] sm:text-[12px] font-medium text-[#5E5B54] mb-1.5 sm:mb-2">
            Languages
          </p>
          <h2
            id="languages-heading"
            className="text-[24px] sm:text-[36px] font-normal leading-[1.1] tracking-[-0.025em] text-[#141413]"
          >
            Speaks their language
          </h2>
          <p className="mt-2 sm:mt-2.5 text-[13px] sm:text-[13.5px] text-[#5E5B54] max-w-md mx-auto leading-relaxed">
            Tap a language below to preview how YaadSe greets your loved one at medicine time.
          </p>
        </ScrollReveal>

        {/* Compact language selector grid */}
        <ScrollReveal delay={0.06}>
          <LayoutGroup id="languages-grid">
            <div
              role="group"
              aria-label="Choose a language to preview"
              className="mt-6 sm:mt-8 grid grid-cols-2 sm:grid-cols-3 gap-2 sm:gap-2.5 max-w-2xl mx-auto"
            >
              {LANGUAGES.map((lang) => {
                const isSelected = lang.id === active.id;
                return (
                  <motion.button
                    key={lang.id}
                    type="button"
                    whileHover={!isSelected ? { y: -1.5 } : undefined}
                    whileTap={{ scale: 0.97 }}
                    transition={{ duration: 0.14, ease: YAADSE_EASE }}
                    onClick={() => setActiveId(lang.id)}
                    aria-pressed={isSelected}
                    className="relative min-h-[48px] sm:min-h-[56px] rounded-xl px-2.5 sm:px-3 py-2 sm:py-2.5 cursor-pointer flex flex-col items-center justify-center bg-[#FFFFFF] border border-[#141413]/9 shadow-[inset_0_1px_0_rgba(255,255,255,0.95),0_1px_2px_rgba(20,20,19,0.05)] hover:border-[#141413]/22 transition-colors duration-150"
                  >
                    {isSelected ? (
                      <motion.span
                        layoutId="active-language-tile"
                        aria-hidden="true"
                        transition={{ type: 'spring', stiffness: 460, damping: 36, mass: 0.7 }}
                        className="absolute -inset-[1px] rounded-xl bg-[#141413] shadow-[0_8px_18px_-10px_rgba(20,20,19,0.45)] pointer-events-none"
                      />
                    ) : null}
                    <span
                      className={`relative z-10 text-[13.5px] font-medium leading-tight transition-colors duration-150 ${
                        isSelected ? 'text-[#F3F1EB]' : 'text-[#141413]'
                      }`}
                    >
                      {lang.nativeName}
                    </span>
                    <span
                      className={`relative z-10 text-[11px] mt-0.5 transition-colors duration-150 ${
                        isSelected ? 'text-[#F3F1EB]/75' : 'text-[#5E5B54]'
                      }`}
                    >
                      {lang.name}
                    </span>
                  </motion.button>
                );
              })}
            </div>
          </LayoutGroup>
        </ScrollReveal>

        {/* Sleek centered preview note */}
        <ScrollReveal delay={0.1}>
          <div className="mt-5 sm:mt-6 max-w-xl mx-auto rounded-2xl yaadse-card px-4 py-3.5 sm:px-5 sm:py-4 text-left sm:text-center min-h-[96px] sm:min-h-[108px] flex flex-col justify-center">
            <AnimatePresence mode="wait">
              <motion.div
                key={active.id}
                initial={{ opacity: 0, y: 5 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.2, ease: YAADSE_EASE }}
              >
                <p className="inline-flex items-center gap-1.5 text-[11.5px] font-medium text-[#5E5B54] mb-1.5">
                  <motion.span
                    initial={{ scale: 0.75, rotate: -10 }}
                    animate={{ scale: 1, rotate: 0 }}
                    transition={{ duration: 0.22, ease: YAADSE_EASE }}
                    className="inline-flex"
                  >
                    <HugeiconsIcon icon={VolumeHighIcon} size={13} strokeWidth={1.8} aria-hidden="true" />
                  </motion.span>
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

          <div className="mt-5 flex justify-center">
            <Link
              to="/languages"
              className="yaadse-arrow-link yaadse-underline inline-flex items-center gap-1.5 text-[12.5px] font-medium text-[#141413]"
            >
              <span>Explore all 12 Indian languages &amp; voice greetings</span>
              <HugeiconsIcon
                icon={ArrowRight01Icon}
                size={13}
                strokeWidth={2}
                aria-hidden="true"
                className="yaadse-arrow"
              />
            </Link>
          </div>
        </ScrollReveal>
      </div>
    </section>
  );
}
