import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import { HugeiconsIcon } from '@hugeicons/react';
import {
  ArrowLeft01Icon,
  ArrowRight01Icon,
  Call02Icon,
  Home01Icon,
} from '@hugeicons/core-free-icons';
import { Navbar } from '../components/Navbar';
import { Footer } from '../components/Footer';
import { ReminderModal } from '../components/ReminderModal';
import { YAADSE_EASE, SPRING_SNAPPY } from '../components/Reveal';
import { haptic } from '../lib/haptics';

const WAVE_BARS = [
  { rest: 0.24, peaks: [0.28, 0.72, 0.36, 0.84, 0.28], delay: 0 },
  { rest: 0.38, peaks: [0.46, 0.96, 0.52, 0.88, 0.44], delay: 0.08 },
  { rest: 0.52, peaks: [0.64, 0.42, 1.0, 0.56, 0.92], delay: 0.16 },
  { rest: 0.38, peaks: [0.44, 0.88, 0.48, 0.94, 0.4], delay: 0.24 },
  { rest: 0.24, peaks: [0.26, 0.68, 0.34, 0.76, 0.26], delay: 0.32 },
] as const;

export function NotFoundPage() {
  const [reminderOpen, setReminderOpen] = useState(false);
  const [cycle, setCycle] = useState(0);
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    setChecking(true);
    const timer = window.setTimeout(() => setChecking(false), 1850);
    return () => window.clearTimeout(timer);
  }, [cycle]);

  const handleRecheck = () => {
    haptic.selection();
    setCycle((prev) => prev + 1);
  };

  return (
    <div className="min-h-screen bg-[#F3F1EB] text-[#141413] flex flex-col">
      <Navbar onOpenReminder={() => setReminderOpen(true)} />

      <main id="main-content" className="flex-1 flex items-center py-8 sm:py-14">
        <section aria-labelledby="not-found-heading" className="w-full max-w-4xl mx-auto px-4 sm:px-6">
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, ease: YAADSE_EASE }}
            className="relative ref-hero-gradient rounded-2xl sm:rounded-[28px] border border-[#141413]/10 px-5 py-10 sm:px-10 sm:py-14 overflow-hidden text-center"
          >
            <div aria-hidden="true" className="absolute inset-0 glass-ribs opacity-40 pointer-events-none" />

            {/* Soft atmospheric light wash behind the numerals */}
            <div
              aria-hidden="true"
              className="absolute left-1/2 top-16 -translate-x-1/2 w-[360px] h-40 rounded-full bg-[#FFFFFF]/40 blur-3xl pointer-events-none"
            />

            <div className="relative z-10 max-w-xl mx-auto flex flex-col items-center">
              {/* Quiet status indicator */}
              <motion.button
                type="button"
                data-haptic="off"
                onClick={handleRecheck}
                whileTap={{ scale: 0.97 }}
                className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#FAF6EE]/85 border border-[#141413]/10 text-[11.5px] font-medium text-[#141413] shadow-[inset_0_1px_0_rgba(255,255,255,0.9)] cursor-pointer"
              >
                <span
                  aria-hidden="true"
                  className={`w-1.5 h-1.5 rounded-full transition-colors duration-300 ${
                    checking ? 'bg-[#FF7850]' : 'bg-[#2669AE]'
                  }`}
                />
                <AnimatePresence mode="wait" initial={false}>
                  <motion.span
                    key={checking ? 'checking' : 'idle'}
                    initial={{ opacity: 0, y: 3 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -3 }}
                    transition={{ duration: 0.16, ease: YAADSE_EASE }}
                  >
                    {checking ? 'Checking line…' : 'Error 404 · Page not found'}
                  </motion.span>
                </AnimatePresence>
              </motion.button>

              {/* Editorial 4 · Frosted Voice Capsule "0" · 4 */}
              <div className="mt-7 sm:mt-8 flex items-center justify-center gap-3 sm:gap-5 select-none">
                <motion.span
                  initial={{ opacity: 0, y: 14 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.42, delay: 0.05, ease: YAADSE_EASE }}
                  className="text-[76px] sm:text-[108px] font-normal leading-none tracking-[-0.05em] text-[#141413] tabular-nums"
                >
                  4
                </motion.span>

                {/* Sculptural "0" capsule with fluid voice waveform */}
                <motion.button
                  type="button"
                  data-haptic="off"
                  onClick={handleRecheck}
                  initial={{ opacity: 0, scale: 0.9 }}
                  animate={{ opacity: 1, scale: 1 }}
                  whileHover={{ scale: 1.03, y: -2 }}
                  whileTap={{ scale: 0.96 }}
                  transition={SPRING_SNAPPY}
                  aria-label="Replay check animation on 404 voice capsule"
                  className="relative w-[58px] h-[74px] sm:w-[78px] sm:h-[100px] rounded-full bg-[#FAF8F4]/92 border border-[#141413]/14 shadow-[inset_0_1px_0_rgba(255,255,255,0.95),0_14px_30px_-14px_rgba(20,20,19,0.28)] inline-flex items-center justify-center overflow-hidden cursor-pointer"
                >
                  {/* Soft internal dual-tone glow sweep */}
                  <motion.span
                    key={`sheen-${cycle}`}
                    aria-hidden="true"
                    initial={{ x: '-120%', opacity: 0.7 }}
                    animate={{ x: '130%', opacity: 0 }}
                    transition={{ duration: 1.1, ease: YAADSE_EASE }}
                    className="absolute inset-y-0 w-10 bg-gradient-to-r from-transparent via-white/80 to-transparent skew-x-[-18deg] pointer-events-none"
                  />

                  {/* Subtle warm gradient halo inside the capsule */}
                  <span
                    aria-hidden="true"
                    className="absolute inset-1.5 rounded-full bg-gradient-to-b from-[#FF7850]/10 via-transparent to-[#4A9BF0]/12 pointer-events-none"
                  />

                  {/* Fluid 5-bar voice waveform settling to calm rest state */}
                  <span className="relative z-10 flex items-center justify-center gap-[3.5px] sm:gap-[4.5px] h-7 sm:h-9">
                    {WAVE_BARS.map((bar, index) => (
                      <motion.span
                        key={`${cycle}-${index}`}
                        aria-hidden="true"
                        animate={
                          checking
                            ? { scaleY: [...bar.peaks] }
                            : { scaleY: bar.rest }
                        }
                        transition={
                          checking
                            ? {
                                duration: 1.15,
                                delay: bar.delay,
                                repeat: Infinity,
                                ease: 'easeInOut',
                              }
                            : { duration: 0.45, ease: YAADSE_EASE }
                        }
                        className="w-[3px] sm:w-[3.5px] h-full rounded-full origin-center"
                        style={{
                          background:
                            index < 2
                              ? 'linear-gradient(180deg, #FF7850 0%, #FFAA55 100%)'
                              : index === 2
                                ? '#141413'
                                : 'linear-gradient(180deg, #4A9BF0 0%, #83BEF8 100%)',
                        }}
                      />
                    ))}
                  </span>
                </motion.button>

                <motion.span
                  initial={{ opacity: 0, y: 14 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.42, delay: 0.1, ease: YAADSE_EASE }}
                  className="text-[76px] sm:text-[108px] font-normal leading-none tracking-[-0.05em] text-[#141413] tabular-nums"
                >
                  4
                </motion.span>
              </div>

              <motion.h1
                id="not-found-heading"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.4, delay: 0.16, ease: YAADSE_EASE }}
                className="mt-6 text-[24px] sm:text-[34px] font-normal leading-[1.12] tracking-[-0.03em] text-[#141413]"
              >
                We dialed, but this page didn’t pick up.
              </motion.h1>

              <motion.p
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.38, delay: 0.22, ease: YAADSE_EASE }}
                className="mt-2.5 text-[13px] sm:text-[14.5px] text-[#35332E] max-w-md leading-relaxed"
              >
                The link may have moved or been mistyped. All medicine schedules, call history, and family updates are right on the main line.
              </motion.p>

              {/* Primary return actions */}
              <motion.div
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.36, delay: 0.28, ease: YAADSE_EASE }}
                className="mt-6 flex flex-wrap items-center justify-center gap-2.5"
              >
                <Link
                  to="/"
                  className="yaadse-arrow-back min-h-[38px] px-5 rounded-full yaadse-btn-dark text-[12.5px] font-medium inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
                >
                  <HugeiconsIcon
                    icon={ArrowLeft01Icon}
                    size={13}
                    strokeWidth={2}
                    aria-hidden="true"
                    className="yaadse-arrow-back-icon"
                  />
                  <HugeiconsIcon icon={Home01Icon} size={13} strokeWidth={1.9} aria-hidden="true" />
                  <span>Back to home</span>
                </Link>

                <Link
                  to="/dashboard"
                  className="yaadse-arrow-link min-h-[38px] px-4 rounded-full yaadse-btn-soft text-[12.5px] font-medium inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
                >
                  <HugeiconsIcon icon={Call02Icon} size={13} strokeWidth={1.9} aria-hidden="true" />
                  <span>Open Today dashboard</span>
                  <HugeiconsIcon
                    icon={ArrowRight01Icon}
                    size={13}
                    strokeWidth={2}
                    aria-hidden="true"
                    className="yaadse-arrow"
                  />
                </Link>
              </motion.div>

              {/* Secondary helpful links */}
              <motion.nav
                aria-label="Helpful pages"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ duration: 0.35, delay: 0.34, ease: YAADSE_EASE }}
                className="mt-6 pt-4 border-t border-[#141413]/10 flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5 text-[12px] text-[#2F2D29]"
              >
                <Link to="/dashboard/schedule" className="yaadse-underline hover:text-[#141413]">
                  Schedule
                </Link>
                <span aria-hidden="true" className="text-[#141413]/25">·</span>
                <Link to="/how-it-works" className="yaadse-underline hover:text-[#141413]">
                  How it works
                </Link>
                <span aria-hidden="true" className="text-[#141413]/25">·</span>
                <Link to="/features" className="yaadse-underline hover:text-[#141413]">
                  Features
                </Link>
                <span aria-hidden="true" className="text-[#141413]/25">·</span>
                <Link to="/demo" className="yaadse-underline hover:text-[#141413]">
                  Demo video
                </Link>
              </motion.nav>
            </div>
          </motion.div>
        </section>
      </main>

      <Footer />

      <ReminderModal open={reminderOpen} onClose={() => setReminderOpen(false)} />
    </div>
  );
}
