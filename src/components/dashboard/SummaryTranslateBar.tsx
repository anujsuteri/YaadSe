import { useEffect, useState } from 'react';
import { HugeiconsIcon } from '@hugeicons/react';
import { TranslateIcon, Loading03Icon } from '@hugeicons/core-free-icons';
import { AnimatePresence, motion } from 'motion/react';
import { YAADSE_EASE } from '@/components/Reveal';
import {
  SUPPORTED_LANGUAGE_NAMES,
  getSavedSummaryLanguage,
  saveSummaryLanguage,
  translateCallSummary,
  type SupportedLanguageName,
} from '@/lib/sarvamExtras';

// In-memory cache across view switches: `${cacheKey}::${targetLanguage}` -> translated text
const translationCache = new Map<string, string>();

interface SummaryTranslateBarProps {
  cacheKey: string;
  originalText: string;
  sourceLanguage?: string;
}

export function SummaryTranslateBar({
  cacheKey,
  originalText,
  sourceLanguage,
}: SummaryTranslateBarProps) {
  const [targetLang, setTargetLang] = useState<SupportedLanguageName>(() =>
    getSavedSummaryLanguage()
  );
  const [showTranslated, setShowTranslated] = useState(false);
  const [translatedText, setTranslatedText] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    setErrorMsg('');
    const cached = translationCache.get(`${cacheKey}::${targetLang}`);
    if (cached) {
      setTranslatedText(cached);
    } else {
      setTranslatedText(null);
      setShowTranslated(false);
    }
  }, [cacheKey, targetLang]);

  const runTranslate = async (lang: SupportedLanguageName) => {
    const clean = originalText.trim();
    if (!clean) return;
    if (lang === 'English' && (!sourceLanguage || sourceLanguage === 'English')) {
      setTranslatedText(clean);
      setShowTranslated(false);
      setErrorMsg('');
      return;
    }

    const key = `${cacheKey}::${lang}`;
    const cached = translationCache.get(key);
    if (cached) {
      setTranslatedText(cached);
      setShowTranslated(true);
      setErrorMsg('');
      return;
    }

    setLoading(true);
    setErrorMsg('');
    const result = await translateCallSummary({
      text: clean,
      targetLanguage: lang,
      sourceLanguage: sourceLanguage || 'English',
    });
    setLoading(false);

    if (result.ok) {
      translationCache.set(key, result.translated_text);
      setTranslatedText(result.translated_text);
      setShowTranslated(true);
    } else {
      setShowTranslated(false);
      setErrorMsg(result.error);
    }
  };

  const handleLanguageChange = (next: SupportedLanguageName) => {
    setTargetLang(next);
    saveSummaryLanguage(next);
    if (next === 'English' && (!sourceLanguage || sourceLanguage === 'English')) {
      setShowTranslated(false);
      setErrorMsg('');
      return;
    }
    void runTranslate(next);
  };

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <HugeiconsIcon
            icon={TranslateIcon}
            size={13}
            strokeWidth={2}
            className="text-[#5E5B54] shrink-0"
            aria-hidden="true"
          />
          <label htmlFor={`translate-${cacheKey}`} className="sr-only">
            Summary language
          </label>
          <select
            id={`translate-${cacheKey}`}
            value={targetLang}
            onChange={(e) => handleLanguageChange(e.target.value as SupportedLanguageName)}
            className="h-7 px-2 rounded-lg bg-[#FFFFFF] border border-[#141413]/12 text-[11.5px] text-[#141413]"
          >
            {SUPPORTED_LANGUAGE_NAMES.map((lang) => (
              <option key={lang} value={lang}>
                {lang}
              </option>
            ))}
          </select>
        </div>

        <motion.button
          type="button"
          whileTap={{ scale: 0.95 }}
          disabled={loading}
          onClick={() => {
            if (showTranslated) {
              setShowTranslated(false);
            } else {
              void runTranslate(targetLang);
            }
          }}
          className="h-7 px-2.5 rounded-full yaadse-btn-soft text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer disabled:opacity-60 whitespace-nowrap"
        >
          {loading ? (
            <>
              <HugeiconsIcon icon={Loading03Icon} size={11} strokeWidth={2} className="animate-spin" aria-hidden="true" />
              <span>Translating…</span>
            </>
          ) : showTranslated ? (
            <span>Show original</span>
          ) : (
            <span>Translate</span>
          )}
        </motion.button>
      </div>

      <AnimatePresence initial={false}>
        {showTranslated && translatedText ? (
          <motion.p
            key={`${cacheKey}-${targetLang}`}
            initial={{ opacity: 0, y: -4, scale: 0.99 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -4, scale: 0.99 }}
            transition={{ duration: 0.18, ease: YAADSE_EASE }}
            className="rounded-xl bg-[#F4F8FD] border border-[#83BEF8]/55 px-3 py-2 text-[12.5px] text-[#141413] leading-relaxed"
          >
            <span className="block text-[10.5px] font-medium text-[#1E5C99] mb-0.5">
              Translated to {targetLang}
            </span>
            {translatedText}
          </motion.p>
        ) : null}
      </AnimatePresence>

      <AnimatePresence initial={false}>
        {errorMsg ? (
          <motion.p
            key={errorMsg}
            role="alert"
            initial={{ opacity: 0, y: -3 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -3 }}
            transition={{ duration: 0.15, ease: YAADSE_EASE }}
            className="text-[11px] text-[#8F2D14] leading-snug"
          >
            {errorMsg}
          </motion.p>
        ) : null}
      </AnimatePresence>
    </div>
  );
}
