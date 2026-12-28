import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import { HugeiconsIcon } from '@hugeicons/react';
import {
  ArrowRight01Icon,
  Call02Icon,
  StopIcon,
  VolumeHighIcon,
} from '@hugeicons/core-free-icons';
import { Navbar } from '../components/Navbar';
import { Footer } from '../components/Footer';
import { ReminderModal } from '../components/ReminderModal';
import { ScrollReveal, StaggerGroup, StaggerItem, YAADSE_EASE } from '../components/Reveal';
import { DISCLAIMER_TEXT } from '../data/content';
import {
  CULTURAL_PILLARS,
  INDIAN_LANGUAGE_PROFILES,
  REGION_FILTERS,
  type IndianLanguageProfile,
  type LanguageRegionGroup,
} from '../data/indianLanguages';
import { haptic } from '../lib/haptics';

function LotusKolamMotif({
  className = '',
  strokeColor = '#141413',
}: {
  className?: string;
  strokeColor?: string;
}) {
  const petals = Array.from({ length: 12 }, (_, idx) => idx * 30);
  const innerPetals = Array.from({ length: 8 }, (_, idx) => idx * 45);

  return (
    <svg
      viewBox="0 0 240 240"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      {/* Outer kolam ring & cardinal dots */}
      <circle
        cx="120"
        cy="120"
        r="112"
        stroke={strokeColor}
        strokeWidth="0.85"
        strokeDasharray="3 5"
        opacity="0.35"
      />
      <circle
        cx="120"
        cy="120"
        r="96"
        stroke={strokeColor}
        strokeWidth="0.8"
        opacity="0.22"
      />

      {/* 12-petal outer rangoli lotus (one for each language) */}
      {petals.map((angle) => (
        <g key={`outer-${angle}`} transform={`rotate(${angle} 120 120)`}>
          <path
            d="M120 26 C128 48, 128 70, 120 84 C112 70, 112 48, 120 26 Z"
            stroke={strokeColor}
            strokeWidth="0.85"
            opacity="0.28"
          />
          <circle
            cx="120"
            cy="14"
            r="1.8"
            fill={strokeColor}
            opacity="0.38"
          />
        </g>
      ))}

      {/* 8-petal inner kolam */}
      {innerPetals.map((angle) => (
        <g key={`inner-${angle}`} transform={`rotate(${angle} 120 120)`}>
          <path
            d="M120 64 C126 78, 126 94, 120 104 C114 94, 114 78, 120 64 Z"
            stroke={strokeColor}
            strokeWidth="0.75"
            opacity="0.22"
          />
        </g>
      ))}

      <circle
        cx="120"
        cy="120"
        r="48"
        stroke={strokeColor}
        strokeWidth="0.85"
        opacity="0.24"
      />
    </svg>
  );
}

const WAVE_BAR_HEIGHTS = [10, 18, 14, 20, 12];

export function LanguagesPage() {
  const [reminderOpen, setReminderOpen] = useState(false);
  const [regionFilter, setRegionFilter] = useState<LanguageRegionGroup>('All');
  const [activeId, setActiveId] = useState<string>('hi');
  const [phaseIndex, setPhaseIndex] = useState<number>(0);

  const [audioLoadingId, setAudioLoadingId] = useState<string | null>(null);
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const [voiceNotice, setVoiceNotice] = useState<string | null>(null);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const ttsCacheRef = useRef<Map<string, string>>(new Map());
  const stageRef = useRef<HTMLDivElement | null>(null);

  const activeLang: IndianLanguageProfile = useMemo(
    () =>
      INDIAN_LANGUAGE_PROFILES.find((item) => item.id === activeId) ??
      INDIAN_LANGUAGE_PROFILES[0],
    [activeId]
  );

  const activePhase = activeLang.callPhases[phaseIndex] ?? activeLang.callPhases[0];

  const filteredLanguages = useMemo(() => {
    if (regionFilter === 'All') return INDIAN_LANGUAGE_PROFILES;
    return INDIAN_LANGUAGE_PROFILES.filter((item) => item.regionGroup === regionFilter);
  }, [regionFilter]);

  const stopPlayback = () => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      audioRef.current = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setSpeakingId(null);
    setAudioLoadingId(null);
  };

  useEffect(() => {
    return () => {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const playBrowserSpeechFallback = (lang: IndianLanguageProfile, text: string, key: string) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      setVoiceNotice('Voice preview audio is unavailable in this browser. Read the script line above.');
      setSpeakingId(null);
      return;
    }

    try {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = lang.bcp47;
      utterance.rate = 0.9;
      utterance.pitch = 1.0;

      const voices = window.speechSynthesis.getVoices();
      const matchingVoice =
        voices.find((v) => v.lang.toLowerCase() === lang.bcp47.toLowerCase()) ||
        voices.find((v) => v.lang.toLowerCase().startsWith(lang.bcp47.slice(0, 2).toLowerCase())) ||
        voices.find((v) => v.lang.toLowerCase() === 'en-in');

      if (matchingVoice) {
        utterance.voice = matchingVoice;
      }

      utterance.onend = () => setSpeakingId(null);
      utterance.onerror = () => {
        setSpeakingId(null);
        setVoiceNotice('Device voice playback could not start. You can still read every line with transliteration.');
      };

      setSpeakingId(key);
      window.speechSynthesis.speak(utterance);
    } catch {
      setSpeakingId(null);
      setVoiceNotice('Audio preview unavailable on this device right now.');
    }
  };

  const handlePlayVoice = async (
    lang: IndianLanguageProfile,
    text: string,
    playbackKey: string
  ) => {
    haptic.selection();
    setVoiceNotice(null);

    if (speakingId === playbackKey) {
      stopPlayback();
      return;
    }

    stopPlayback();

    const cacheKey = `${lang.id}::${text}`;
    const cachedSrc = ttsCacheRef.current.get(cacheKey);
    if (cachedSrc) {
      const audio = new Audio(cachedSrc);
      audioRef.current = audio;
      setSpeakingId(playbackKey);
      audio.onended = () => setSpeakingId(null);
      audio.onerror = () => playBrowserSpeechFallback(lang, text, playbackKey);
      audio.play().catch(() => playBrowserSpeechFallback(lang, text, playbackKey));
      return;
    }

    setAudioLoadingId(playbackKey);
    try {
      const apiLanguage = lang.id === 'en' ? 'English' : lang.name;
      const res = await fetch('/api/sarvam/tts-preview', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text, language: apiLanguage }),
      });

      const payload = (await res.json().catch(() => null)) as {
        ok?: boolean;
        audio_base64?: string;
        content_type?: string;
      } | null;

      setAudioLoadingId(null);

      if (res.ok && payload?.ok && payload.audio_base64) {
        const mime = payload.content_type || 'audio/wav';
        const dataUri = `data:${mime};base64,${payload.audio_base64}`;
        ttsCacheRef.current.set(cacheKey, dataUri);
        const audio = new Audio(dataUri);
        audioRef.current = audio;
        setSpeakingId(playbackKey);
        audio.onended = () => setSpeakingId(null);
        audio.onerror = () => playBrowserSpeechFallback(lang, text, playbackKey);
        await audio.play();
        return;
      }

      playBrowserSpeechFallback(lang, text, playbackKey);
    } catch {
      setAudioLoadingId(null);
      playBrowserSpeechFallback(lang, text, playbackKey);
    }
  };

  const handleSelectLanguage = (lang: IndianLanguageProfile, scrollToStage = false) => {
    haptic.selection();
    stopPlayback();
    setVoiceNotice(null);
    setActiveId(lang.id);
    if (scrollToStage && stageRef.current) {
      const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      stageRef.current.scrollIntoView({
        behavior: prefersReduced ? 'auto' : 'smooth',
        block: 'center',
      });
    }
  };

  const countForRegion = (region: LanguageRegionGroup) => {
    if (region === 'All') return INDIAN_LANGUAGE_PROFILES.length;
    return INDIAN_LANGUAGE_PROFILES.filter((l) => l.regionGroup === region).length;
  };

  return (
    <div id="top" className="min-h-screen bg-[#F3F1EB] text-[#141413]">
      <a
        href="#languages-main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:px-4 focus:py-2 focus:rounded-full focus:bg-[#141413] focus:text-[#F3F1EB] focus:text-[13px]"
      >
        Skip to languages content
      </a>

      <Navbar onOpenReminder={() => setReminderOpen(true)} />

      <main id="languages-main" className="overflow-x-clip">
        {/* Hero with subtle rangoli geometry & live Indian script stage */}
        <section className="relative pt-10 pb-10 sm:pt-14 sm:pb-14">
          <div
            aria-hidden="true"
            className="hidden lg:block absolute top-10 left-0 w-44 h-24 ruled-lines-subtle pointer-events-none"
          />
          <div
            aria-hidden="true"
            className="hidden lg:block absolute top-12 right-0 w-44 h-24 ruled-lines-subtle pointer-events-none"
          />

          <div className="max-w-5xl mx-auto px-4 sm:px-6">
            <ScrollReveal className="text-center max-w-2xl mx-auto">
              <p className="text-[12px] font-medium text-[#5E5B54] mb-2">
                12 Indian Languages · Culturally Spoken
              </p>
              <h1 className="text-[30px] sm:text-[44px] lg:text-[48px] font-normal leading-[1.06] tracking-[-0.032em] text-[#141413]">
                Every mother tongue. Every doorstep respected.
              </h1>
              <p className="mt-3 text-[13.5px] sm:text-[15px] text-[#5E5B54] max-w-xl mx-auto leading-relaxed">
                From morning chai in Jaipur to filter kaapi in Chennai, YaadSe greets your elders gently in the script, honour, and cadence of their home.
              </p>

              <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
                <motion.button
                  type="button"
                  whileHover={{ y: -1 }}
                  whileTap={{ scale: 0.97 }}
                  onClick={() => setReminderOpen(true)}
                  className="min-h-[38px] px-5 rounded-full yaadse-btn-dark text-[12.5px] font-medium inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <HugeiconsIcon icon={Call02Icon} size={13} strokeWidth={2} aria-hidden="true" />
                  <span>Set a reminder</span>
                </motion.button>
                <a
                  href="#language-directory"
                  className="yaadse-arrow-link min-h-[38px] px-4 rounded-full yaadse-btn-soft text-[12.5px] font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                >
                  <span>Browse all 12 languages</span>
                  <HugeiconsIcon
                    icon={ArrowRight01Icon}
                    size={13}
                    strokeWidth={2}
                    aria-hidden="true"
                    className="yaadse-arrow"
                  />
                </a>
              </div>
            </ScrollReveal>

            {/* Focal Interactive Cultural Voice Stage */}
            <ScrollReveal delay={0.08} className="mt-8 sm:mt-10">
              <div
                ref={stageRef}
                className="relative ref-hero-gradient rounded-2xl sm:rounded-[28px] p-3 sm:p-6 lg:p-7 border border-[#141413]/10 overflow-hidden"
              >
                <div
                  aria-hidden="true"
                  className="absolute inset-0 glass-ribs opacity-45 pointer-events-none"
                />

                {/* Subtle architectural kolam mandala resting behind the focal stage */}
                <div
                  aria-hidden="true"
                  className="hidden sm:block absolute -right-14 -top-14 w-64 h-64 pointer-events-none opacity-65"
                >
                  <LotusKolamMotif className="w-full h-full" strokeColor="#141413" />
                </div>

                <div className="relative z-10 rounded-2xl yaadse-card-elevated overflow-hidden">
                  <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
                    {/* Left ceremonial script seal */}
                    <div className="lg:col-span-5 bg-[#FAF8F3] border-b lg:border-b-0 lg:border-r border-[#141413]/8 p-5 sm:p-7 flex flex-col justify-between gap-6 relative overflow-hidden">
                      <div className="flex items-center justify-between gap-2 text-[11.5px] text-[#5E5B54]">
                        <span className="font-medium text-[#141413]">
                          {activeLang.scriptName}
                        </span>
                        <span>{activeLang.regionGroup}</span>
                      </div>

                      {/* Centered script glyph inside delicate kolam ring */}
                      <div className="py-3 sm:py-5 flex flex-col items-center text-center">
                        <div className="relative w-36 h-36 sm:w-44 sm:h-44 flex items-center justify-center">
                          <motion.div
                            key={`ring-${activeLang.id}`}
                            initial={{ opacity: 0.4, rotate: -12, scale: 0.94 }}
                            animate={{ opacity: 1, rotate: 0, scale: 1 }}
                            transition={{ duration: 0.45, ease: YAADSE_EASE }}
                            className="absolute inset-0"
                          >
                            <LotusKolamMotif
                              className="w-full h-full"
                              strokeColor={activeLang.accentColor}
                            />
                          </motion.div>

                          <AnimatePresence mode="wait">
                            <motion.div
                              key={activeLang.id}
                              initial={{ opacity: 0, y: 6, scale: 0.94 }}
                              animate={{ opacity: 1, y: 0, scale: 1 }}
                              exit={{ opacity: 0, y: -6, scale: 0.94 }}
                              transition={{ duration: 0.22, ease: YAADSE_EASE }}
                              className="relative z-10 flex flex-col items-center"
                            >
                              <span
                                className="text-[46px] sm:text-[54px] font-normal leading-none tracking-tight select-none"
                                style={{ color: activeLang.accentColor }}
                              >
                                {activeLang.sampleGlyph}
                              </span>
                            </motion.div>
                          </AnimatePresence>
                        </div>

                        <AnimatePresence mode="wait">
                          <motion.div
                            key={`meta-${activeLang.id}`}
                            initial={{ opacity: 0, y: 4 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: -4 }}
                            transition={{ duration: 0.18, ease: YAADSE_EASE }}
                            className="mt-2"
                          >
                            <h2 className="text-[24px] sm:text-[28px] font-normal tracking-[-0.025em] text-[#141413]">
                              {activeLang.nativeName}
                            </h2>
                            <p className="text-[13px] font-medium text-[#5E5B54]">
                              {activeLang.name}
                            </p>
                          </motion.div>
                        </AnimatePresence>
                      </div>

                      <div className="pt-4 border-t border-[#141413]/8 text-left space-y-2 text-[12px]">
                        <div>
                          <p className="text-[11px] font-medium text-[#5E5B54]">
                            Family honorifics
                          </p>
                          <p className="text-[#141413] font-medium mt-0.5">
                            {activeLang.honorifics}
                          </p>
                        </div>
                        <div>
                          <p className="text-[11px] font-medium text-[#5E5B54]">
                            Spoken across
                          </p>
                          <p className="text-[#35332E] leading-snug mt-0.5">
                            {activeLang.regionLabel}
                          </p>
                        </div>
                      </div>
                    </div>

                    {/* Right interactive call dialogue & voice preview */}
                    <div className="lg:col-span-7 p-5 sm:p-7 flex flex-col justify-between gap-5 bg-[#FFFFFF]">
                      <div>
                        {/* Call etiquette phase selector */}
                        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 border-b border-[#141413]/8">
                          <div>
                            <p className="text-[11.5px] font-medium text-[#5E5B54]">
                              Three-part phone call etiquette
                            </p>
                            <p className="text-[12px] text-[#35332E] mt-0.5">
                              Meal anchor: <span className="font-medium text-[#141413]">{activeLang.mealCue}</span>
                            </p>
                          </div>

                          <div
                            role="tablist"
                            aria-label="Call phase preview"
                            className="inline-flex items-center p-1 rounded-xl bg-[#EAE7DF] border border-[#141413]/8 self-start"
                          >
                            {activeLang.callPhases.map((phase, idx) => {
                              const selected = idx === phaseIndex;
                              return (
                                <button
                                  key={phase.id}
                                  type="button"
                                  role="tab"
                                  aria-selected={selected}
                                  onClick={() => {
                                    haptic.selection();
                                    stopPlayback();
                                    setPhaseIndex(idx);
                                  }}
                                  className={`px-2.5 py-1.5 rounded-lg text-[11.5px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer tabular-nums ${
                                    selected
                                      ? 'bg-[#FFFFFF] text-[#141413] shadow-[0_1px_2px_rgba(20,20,19,0.08)]'
                                      : 'text-[#5E5B54] hover:text-[#141413]'
                                  }`}
                                >
                                  {phase.step}. {phase.label.split(' ')[0]}
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        {/* Active native dialogue card */}
                        <AnimatePresence mode="wait">
                          <motion.div
                            key={`${activeLang.id}-${activePhase.id}`}
                            initial={{ opacity: 0, y: 6 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: -4 }}
                            transition={{ duration: 0.2, ease: YAADSE_EASE }}
                            className="mt-5"
                          >
                            <p className="text-[11.5px] font-medium text-[#5E5B54] mb-2 tabular-nums">
                              Part {activePhase.step} · {activePhase.label}
                            </p>

                            <blockquote className="rounded-2xl yaadse-well px-4 py-4 sm:px-5 sm:py-5">
                              <p className="text-[18px] sm:text-[21px] font-normal text-[#141413] leading-[1.4]">
                                &ldquo;{activePhase.native}&rdquo;
                              </p>
                              <p className="mt-3 text-[13px] font-medium text-[#35332E] leading-relaxed">
                                {activePhase.transliteration}
                              </p>
                              <p className="mt-1.5 text-[12.5px] text-[#5E5B54] leading-relaxed">
                                {activePhase.english}
                              </p>
                            </blockquote>

                            <p className="mt-4 text-[12.5px] text-[#5E5B54] leading-relaxed">
                              {activeLang.culturalTouch}
                            </p>
                          </motion.div>
                        </AnimatePresence>
                      </div>

                      {/* Voice action bar */}
                      <div className="pt-4 border-t border-[#141413]/8 flex flex-col gap-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <motion.button
                              type="button"
                              data-haptic="off"
                              whileHover={{ y: -0.5 }}
                              whileTap={{ scale: 0.97 }}
                              onClick={() =>
                                handlePlayVoice(
                                  activeLang,
                                  activePhase.native,
                                  `stage-${activeLang.id}-${activePhase.id}`
                                )
                              }
                              disabled={audioLoadingId !== null}
                              className="min-h-[40px] px-4 rounded-full yaadse-btn-dark text-[12.5px] font-medium inline-flex items-center gap-2 cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-65"
                            >
                              <HugeiconsIcon
                                icon={
                                  speakingId === `stage-${activeLang.id}-${activePhase.id}`
                                    ? StopIcon
                                    : VolumeHighIcon
                                }
                                size={14}
                                strokeWidth={2}
                                aria-hidden="true"
                              />
                              <span>
                                {audioLoadingId === `stage-${activeLang.id}-${activePhase.id}`
                                  ? 'Preparing voice…'
                                  : speakingId === `stage-${activeLang.id}-${activePhase.id}`
                                    ? 'Stop voice'
                                    : `Hear in ${activeLang.name}`}
                              </span>
                            </motion.button>

                            <Link
                              to="/dashboard/schedule"
                              className="yaadse-arrow-link min-h-[40px] px-4 rounded-full yaadse-btn-soft text-[12.5px] font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                            >
                              <span>Use in schedule</span>
                              <HugeiconsIcon
                                icon={ArrowRight01Icon}
                                size={13}
                                strokeWidth={2}
                                aria-hidden="true"
                                className="yaadse-arrow"
                              />
                            </Link>
                          </div>

                          {/* Live audio bar waveform indicator */}
                          <div className="flex items-center gap-1 h-5 px-1" aria-hidden="true">
                            {WAVE_BAR_HEIGHTS.map((height, idx) => {
                              const isStagePlaying =
                                speakingId === `stage-${activeLang.id}-${activePhase.id}`;
                              return (
                                <span
                                  key={idx}
                                  className={`w-[3px] rounded-full transition-colors ${
                                    isStagePlaying ? 'wave-bar bg-[#FF7850]' : 'bg-[#141413]/18'
                                  }`}
                                  style={{
                                    height: `${height}px`,
                                    animationDelay: `${idx * 75}ms`,
                                  }}
                                />
                              );
                            })}
                          </div>
                        </div>

                        {voiceNotice ? (
                          <p role="status" className="text-[11.5px] text-[#5E5B54]">
                            {voiceNotice}
                          </p>
                        ) : null}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </ScrollReveal>
          </div>
        </section>

        {/* Interactive 12-Language Regional Directory */}
        <section
          id="language-directory"
          aria-labelledby="directory-heading"
          className="py-12 sm:py-16 bg-[#EAE7DF]/70 border-y border-[#141413]/7"
        >
          <div className="max-w-5xl mx-auto px-4 sm:px-6">
            <ScrollReveal>
              <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-4 mb-7">
                <div>
                  <p className="text-[11.5px] font-medium uppercase tracking-[0.06em] text-[#5E5B54] mb-1.5">
                    Language directory
                  </p>
                  <h2
                    id="directory-heading"
                    className="text-[24px] sm:text-[32px] font-normal leading-[1.1] tracking-[-0.025em] text-[#141413]"
                  >
                    Twelve voices across India
                  </h2>
                  <p className="mt-1.5 text-[13px] sm:text-[13.5px] text-[#5E5B54] max-w-lg leading-relaxed">
                    Select any language card to inspect its full three-part phone script above, or tap Listen directly.
                  </p>
                </div>

                {/* Regional segmented filter tabs */}
                <div
                  role="group"
                  aria-label="Filter languages by region"
                  className="flex flex-wrap items-center gap-1.5 p-1 rounded-xl bg-[#E2DFD6] border border-[#141413]/8 self-start"
                >
                  {REGION_FILTERS.map((region) => {
                    const selected = regionFilter === region;
                    return (
                      <button
                        key={region}
                        type="button"
                        onClick={() => {
                          haptic.selection();
                          setRegionFilter(region);
                        }}
                        aria-pressed={selected}
                        className={`px-3 py-1.5 rounded-lg text-[12px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer tabular-nums ${
                          selected
                            ? 'bg-[#141413] text-[#F3F1EB] shadow-sm'
                            : 'text-[#35332E] hover:text-[#141413] hover:bg-[#FFFFFF]/55'
                        }`}
                      >
                        {region} ({countForRegion(region)})
                      </button>
                    );
                  })}
                </div>
              </div>
            </ScrollReveal>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {filteredLanguages.map((lang) => {
                const isSelected = lang.id === activeLang.id;
                const cardPlayKey = `card-${lang.id}`;
                const isCardPlaying = speakingId === cardPlayKey;
                const isCardLoading = audioLoadingId === cardPlayKey;

                return (
                  <motion.article
                    key={lang.id}
                    layout="position"
                    transition={{ duration: 0.22, ease: YAADSE_EASE }}
                    className={`rounded-2xl p-4 sm:p-5 flex flex-col justify-between gap-4 transition-colors ${
                      isSelected
                        ? 'yaadse-card-elevated ring-1 ring-[#141413]/25'
                        : 'yaadse-card hover:border-[#141413]/18'
                    }`}
                  >
                    <div>
                      <div className="flex items-start justify-between gap-3">
                        <button
                          type="button"
                          onClick={() => handleSelectLanguage(lang, true)}
                          className="flex items-start gap-3.5 text-left min-w-0 flex-1 cursor-pointer group"
                        >
                          {/* Dedicated script medallion */}
                          <span
                            className="w-12 h-12 rounded-xl flex items-center justify-center shrink-0 border border-[#141413]/10 text-[22px] font-normal transition-transform duration-200 group-hover:scale-105"
                            style={{
                              backgroundColor: isSelected ? '#141413' : '#FAF8F4',
                              color: isSelected ? '#F3F1EB' : lang.accentColor,
                            }}
                          >
                            {lang.sampleGlyph}
                          </span>

                          <div className="min-w-0">
                            <div className="flex flex-wrap items-baseline gap-x-2">
                              <h3 className="text-[17px] font-medium text-[#141413] leading-tight">
                                {lang.nativeName}
                              </h3>
                              <span className="text-[12.5px] font-medium text-[#5E5B54]">
                                {lang.name}
                              </span>
                            </div>
                            <p className="mt-0.5 text-[11.5px] text-[#5E5B54]">
                              {lang.scriptName} · {lang.regionGroup}
                            </p>
                          </div>
                        </button>

                        <button
                          type="button"
                          data-haptic="off"
                          onClick={() => handlePlayVoice(lang, lang.greeting, cardPlayKey)}
                          aria-label={
                            isCardPlaying
                              ? `Stop ${lang.name} greeting`
                              : `Listen to ${lang.name} greeting`
                          }
                          className={`min-h-[36px] px-3 rounded-full text-[11.5px] font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                            isCardPlaying
                              ? 'yaadse-btn-dark'
                              : 'yaadse-btn-soft'
                          }`}
                        >
                          <HugeiconsIcon
                            icon={isCardPlaying ? StopIcon : VolumeHighIcon}
                            size={12}
                            strokeWidth={2}
                            aria-hidden="true"
                          />
                          <span>
                            {isCardLoading ? 'Loading…' : isCardPlaying ? 'Stop' : 'Listen'}
                          </span>
                        </button>
                      </div>

                      <div className="mt-3.5 rounded-xl bg-[#F8F6F1] border border-[#141413]/7 px-3.5 py-3">
                        <p className="text-[14px] text-[#141413] leading-snug">
                          &ldquo;{lang.greeting}&rdquo;
                        </p>
                        <p className="mt-1.5 text-[11.5px] text-[#5E5B54] leading-snug">
                          {lang.transliteration}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[#141413]/7 text-[11.5px]">
                      <span className="text-[#5E5B54] truncate">
                        {lang.honorifics}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleSelectLanguage(lang, true)}
                        className="yaadse-underline font-medium text-[#141413] whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        {isSelected ? 'Previewing above' : 'Inspect call script'}
                      </button>
                    </div>
                  </motion.article>
                );
              })}
            </div>
          </div>
        </section>

        {/* Indian Household Culture & Call Craft */}
        <section aria-labelledby="culture-heading" className="py-12 sm:py-16">
          <div className="max-w-5xl mx-auto px-4 sm:px-6">
            <ScrollReveal className="max-w-xl mb-8">
              <p className="text-[11.5px] font-medium uppercase tracking-[0.06em] text-[#5E5B54] mb-1.5">
                Cultural warmth
              </p>
              <h2
                id="culture-heading"
                className="text-[24px] sm:text-[32px] font-normal leading-[1.1] tracking-[-0.025em] text-[#141413]"
              >
                Shaped around how Indian families speak and care
              </h2>
              <p className="mt-2 text-[13px] sm:text-[13.5px] text-[#5E5B54] leading-relaxed">
                Translation alone makes phone calls stiff. YaadSe models the respectful pacing, meal rhythms, and terms of respect used in everyday Indian households.
              </p>
            </ScrollReveal>

            <StaggerGroup className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {CULTURAL_PILLARS.map((pillar, idx) => (
                <StaggerItem key={pillar.number}>
                  <div
                    className={`h-full rounded-2xl p-5 sm:p-6 flex flex-col justify-between gap-4 ${
                      idx === 1 || idx === 2 ? 'yaadse-card-sand' : 'yaadse-card'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2 text-[11.5px] text-[#5E5B54] mb-3">
                        <span
                          className="font-medium tabular-nums"
                          style={{ color: pillar.accent }}
                        >
                          {pillar.number}
                        </span>
                        <span>{pillar.subtitle}</span>
                      </div>
                      <h3 className="text-[16px] font-medium text-[#141413] leading-snug">
                        {pillar.title}
                      </h3>
                      <p className="mt-1.5 text-[12.5px] text-[#35332E] leading-relaxed">
                        {pillar.description}
                      </p>
                    </div>
                  </div>
                </StaggerItem>
              ))}
            </StaggerGroup>

            {/* Quick script comparison strip */}
            <ScrollReveal delay={0.08} className="mt-8">
              <div className="rounded-2xl yaadse-card p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <div>
                  <h3 className="text-[15px] font-medium text-[#141413]">
                    Want to mix languages inside one family?
                  </h3>
                  <p className="mt-1 text-[12.5px] text-[#5E5B54] leading-relaxed max-w-xl">
                    Parents can hear reminder calls in Tamil, Marathi, Bengali, or Hindi while you read plain-language call summaries and alerts on your phone.
                  </p>
                </div>
                <Link
                  to="/dashboard/schedule"
                  className="yaadse-arrow-link min-h-[38px] px-4 rounded-full yaadse-btn-soft text-[12.5px] font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 self-start sm:self-center"
                >
                  <span>Choose in Schedule</span>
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

        {/* Closing matte CTA */}
        <section className="pb-14 sm:pb-16">
          <div className="max-w-5xl mx-auto px-4 sm:px-6">
            <ScrollReveal>
              <div className="ref-cta-gradient rounded-[24px] p-[6px]">
                <div className="rounded-[18px] yaadse-card px-6 py-8 sm:px-10 sm:py-10 text-center">
                  <h2 className="text-[22px] sm:text-[28px] font-normal tracking-[-0.025em] text-[#141413]">
                    Set their call in the language they love
                  </h2>
                  <p className="mt-2 text-[13px] text-[#5E5B54] max-w-md mx-auto leading-relaxed">
                    {DISCLAIMER_TEXT}
                  </p>
                  <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
                    <motion.button
                      type="button"
                      whileHover={{ y: -1 }}
                      whileTap={{ scale: 0.97 }}
                      onClick={() => setReminderOpen(true)}
                      className="min-h-[38px] px-5 rounded-full yaadse-btn-dark text-[12.5px] font-medium inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <HugeiconsIcon icon={Call02Icon} size={13} strokeWidth={2} aria-hidden="true" />
                      <span>Set a reminder</span>
                    </motion.button>
                    <Link
                      to="/demo"
                      className="yaadse-arrow-link min-h-[38px] px-4 rounded-full yaadse-btn-soft text-[12.5px] font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                    >
                      <span>Watch call demo</span>
                      <HugeiconsIcon
                        icon={ArrowRight01Icon}
                        size={13}
                        strokeWidth={2}
                        aria-hidden="true"
                        className="yaadse-arrow"
                      />
                    </Link>
                  </div>
                  <div className="mt-5 flex flex-wrap items-center justify-center gap-4 text-[12px] text-[#5E5B54]">
                    <Link to="/how-it-works" className="yaadse-underline hover:text-[#141413] transition-colors">
                      How it works
                    </Link>
                    <Link to="/features" className="yaadse-underline hover:text-[#141413] transition-colors">
                      Features
                    </Link>
                    <Link to="/dashboard" className="yaadse-underline hover:text-[#141413] transition-colors">
                      Today dashboard
                    </Link>
                  </div>
                </div>
              </div>
            </ScrollReveal>
          </div>
        </section>
      </main>

      <Footer />
      <ReminderModal open={reminderOpen} onClose={() => setReminderOpen(false)} />
    </div>
  );
}
