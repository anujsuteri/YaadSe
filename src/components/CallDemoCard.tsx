import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { HugeiconsIcon } from '@hugeicons/react';
import {
  Call02Icon,
  PlayIcon,
  PauseIcon,
  RefreshIcon,
  Medicine02Icon,
  CheckmarkCircle02Icon,
} from '@hugeicons/core-free-icons';
import {
  SAMPLE_CALL_META,
  SAMPLE_CALL_SCRIPT,
  type DoseStatus,
} from '../data/content';
import { StatusBadge } from './StatusBadge';
import { haptic } from '@/lib/haptics';
import { YAADSE_EASE } from './Reveal';

type PlaybackState = 'idle' | 'playing' | 'paused' | 'done';

const BAR_HEIGHTS = [8, 15, 11, 18, 13, 17, 10, 14, 12, 9];

export function CallDemoCard() {
  const [playback, setPlayback] = useState<PlaybackState>('idle');
  const [visibleCount, setVisibleCount] = useState<number>(2);
  const [doseStatus, setDoseStatus] = useState<DoseStatus>('scheduled');
  const [elapsedSec, setElapsedSec] = useState<number>(0);
  const transcriptRef = useRef<HTMLDivElement>(null);

  const isPlaying = playback === 'playing';
  const currentTurn = visibleCount > 0 ? SAMPLE_CALL_SCRIPT[visibleCount - 1] : null;

  useEffect(() => {
    if (playback !== 'playing') return;

    const timer = window.setInterval(() => {
      setElapsedSec((prev) => prev + 1);
    }, 1000);

    return () => window.clearInterval(timer);
  }, [playback]);

  useEffect(() => {
    if (playback !== 'playing') return;

    if (visibleCount >= SAMPLE_CALL_SCRIPT.length) {
      const endTimer = window.setTimeout(() => {
        setPlayback('done');
        setDoseStatus('taken');
      }, 900);
      return () => window.clearTimeout(endTimer);
    }

    const nextIndex = visibleCount;
    const delay = nextIndex === 0 ? 500 : 1400;

    const stepTimer = window.setTimeout(() => {
      const nextTurn = SAMPLE_CALL_SCRIPT[nextIndex];
      setVisibleCount((prev) => prev + 1);
      if (nextTurn.flipsStatus) {
        setDoseStatus('taken');
        haptic.doseConfirmed();
      }
    }, delay);

    return () => window.clearTimeout(stepTimer);
  }, [playback, visibleCount]);

  useEffect(() => {
    if (playback === 'playing' || playback === 'done') {
      const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      transcriptRef.current?.scrollTo({
        top: transcriptRef.current.scrollHeight,
        behavior: prefersReduced ? 'auto' : 'smooth',
      });
    }
  }, [visibleCount, playback]);

  const startCall = () => {
    setVisibleCount(0);
    setElapsedSec(0);
    setDoseStatus('calling');
    setPlayback('playing');
    haptic.callConnected();
  };

  const handleTogglePlay = () => {
    if (playback === 'idle' || playback === 'done') {
      startCall();
    } else if (playback === 'playing') {
      setPlayback('paused');
      haptic.soft();
    } else {
      setPlayback('playing');
      haptic.callConnected();
    }
  };

  const handleReset = () => {
    setPlayback('idle');
    setVisibleCount(2);
    setElapsedSec(0);
    setDoseStatus('scheduled');
    haptic.rigid();
  };

  const formatDuration = (sec: number) => {
    const mins = Math.floor(sec / 60);
    const rem = sec % 60;
    return `${mins}:${rem.toString().padStart(2, '0')}`;
  };

  const statusText =
    playback === 'playing'
      ? `On call · ${formatDuration(elapsedSec)}`
      : playback === 'paused'
        ? 'Paused'
        : playback === 'done'
          ? `Ended · ${formatDuration(elapsedSec)}`
          : `${SAMPLE_CALL_META.time} · ${SAMPLE_CALL_META.phoneLabel}`;

  return (
    <div className="mx-auto w-full max-w-[380px] sm:max-w-[660px] rounded-2xl yaadse-card-elevated overflow-hidden">
      {/* Slim app window chrome */}
      <div className="h-8.5 sm:h-9 px-2.5 sm:px-3.5 bg-gradient-to-b from-[#FFFFFF] to-[#F6F4EE] border-b border-[#141413]/8 flex items-center justify-between gap-2 text-[10.5px] sm:text-[11px] text-[#5E5B54]">
        <div className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-[#FF7850] shadow-[inset_0_-1px_1px_rgba(20,20,19,0.18)]" aria-hidden="true" />
          <span className="w-2.5 h-2.5 rounded-full bg-[#FFAA55] shadow-[inset_0_-1px_1px_rgba(20,20,19,0.18)]" aria-hidden="true" />
          <span className="w-2.5 h-2.5 rounded-full bg-[#CFBD3D] shadow-[inset_0_-1px_1px_rgba(20,20,19,0.18)]" aria-hidden="true" />
        </div>
        <span className="font-medium text-[#141413] truncate">
          YaadSe · {SAMPLE_CALL_META.recipient}
        </span>
        <span className="tabular-nums whitespace-nowrap shrink-0">
          {statusText}
        </span>
      </div>

      {/* Split layout on desktop: left dose sidebar + right live conversation */}
      <div className="grid grid-cols-1 sm:grid-cols-12">
        {/* Left mini sidebar */}
        <div className="sm:col-span-5 p-3 sm:p-4 bg-[#FAF9F5] border-b sm:border-b-0 sm:border-r border-[#141413]/8 flex flex-col justify-between gap-3 sm:gap-4">
          <div className="flex flex-col gap-3">
            <div className="flex items-center gap-2.5">
              <span
                className={`w-8 h-8 rounded-full bg-gradient-to-br from-[#FF7850] to-[#FFAA55] text-[#141413] inline-flex items-center justify-center shrink-0 shadow-[inset_0_1px_0_rgba(255,255,255,0.45),0_4px_10px_-3px_rgba(255,120,80,0.55)] ${
                  isPlaying ? 'call-ring-pulse' : ''
                }`}
              >
                <HugeiconsIcon icon={Call02Icon} size={14} strokeWidth={1.9} aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="text-[13px] font-medium text-[#141413] leading-tight truncate">
                  Calling {SAMPLE_CALL_META.recipient}
                </p>
                <p className="text-[11px] text-[#5E5B54] truncate">
                  {SAMPLE_CALL_META.language} voice call
                </p>
              </div>
            </div>

            <div className="rounded-xl yaadse-well p-3 flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[#141413] min-w-0">
                  <HugeiconsIcon
                    icon={Medicine02Icon}
                    size={13}
                    strokeWidth={1.8}
                    aria-hidden="true"
                    className="shrink-0"
                  />
                  <span className="truncate">{SAMPLE_CALL_META.medicine}</span>
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] text-[#5E5B54]">
                  {SAMPLE_CALL_META.note}
                </span>
                <div key={doseStatus} className="status-flip shrink-0" aria-live="polite">
                  <StatusBadge status={doseStatus} />
                </div>
              </div>
            </div>

            {/* Subtle audio wave */}
            <div className="flex items-center justify-between gap-2 px-1">
              <div className="flex items-center gap-1 h-5" aria-hidden="true">
                {BAR_HEIGHTS.map((height, idx) => (
                  <span
                    key={idx}
                    className={`w-[3px] rounded-full transition-colors ${
                      isPlaying ? 'wave-bar bg-[#FF7850]' : 'bg-[#141413]/18'
                    }`}
                    style={{
                      height: `${height}px`,
                      animationDelay: `${idx * 70}ms`,
                    }}
                  />
                ))}
              </div>
              <span className="text-[11px] text-[#5E5B54] whitespace-nowrap">
                {isPlaying && currentTurn
                  ? `${currentTurn.label} speaking`
                  : playback === 'done'
                    ? 'Summary sent'
                    : 'Ready to play'}
              </span>
            </div>
          </div>

          {/* Slim controls */}
          <div className="flex items-center gap-2">
            <motion.button
              type="button"
              data-haptic="off"
              whileHover={{ y: -0.5 }}
              whileTap={{ scale: 0.97 }}
              transition={{ duration: 0.16, ease: YAADSE_EASE }}
              onClick={handleTogglePlay}
              className="flex-1 min-h-[36px] px-3 rounded-full yaadse-btn-dark text-[12px] font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <AnimatePresence mode="wait" initial={false}>
                <motion.span
                  key={isPlaying ? 'pause' : playback === 'done' ? 'replay' : 'play'}
                  initial={{ opacity: 0, scale: 0.7 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.7 }}
                  transition={{ duration: 0.14, ease: YAADSE_EASE }}
                  className="inline-flex items-center justify-center"
                >
                  <HugeiconsIcon
                    icon={isPlaying ? PauseIcon : playback === 'done' ? RefreshIcon : PlayIcon}
                    size={13}
                    strokeWidth={2}
                    aria-hidden="true"
                  />
                </motion.span>
              </AnimatePresence>
              <span>
                {playback === 'idle'
                  ? 'Play sample call'
                  : playback === 'playing'
                    ? 'Pause'
                    : playback === 'paused'
                      ? 'Resume'
                      : 'Replay call'}
              </span>
            </motion.button>
            <AnimatePresence initial={false}>
              {playback !== 'idle' ? (
                <motion.button
                  key="reset-call"
                  type="button"
                  data-haptic="off"
                  initial={{ opacity: 0, scale: 0.75 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.75 }}
                  whileTap={{ scale: 0.9, rotate: -30 }}
                  transition={{ duration: 0.18, ease: YAADSE_EASE }}
                  onClick={handleReset}
                  aria-label="Reset sample call"
                  className="w-9 h-9 rounded-full yaadse-btn-soft inline-flex items-center justify-center shrink-0 cursor-pointer"
                >
                  <HugeiconsIcon icon={RefreshIcon} size={13} strokeWidth={1.8} aria-hidden="true" />
                </motion.button>
              ) : null}
            </AnimatePresence>
          </div>
        </div>

        {/* Right live conversation transcript */}
        <div
          ref={transcriptRef}
          aria-live="polite"
          aria-label="Sample call conversation"
          className="sm:col-span-7 p-3 sm:p-4 h-[186px] sm:h-[238px] overflow-y-auto flex flex-col gap-2 sm:gap-2.5 bg-[#FFFFFF]"
        >
          {visibleCount === 0 && playback === 'playing' ? (
            <p className="text-[12px] text-[#5E5B54] py-6 text-center">
              Dialing {SAMPLE_CALL_META.recipient}…
            </p>
          ) : null}

          {SAMPLE_CALL_SCRIPT.slice(0, visibleCount).map((turn) => {
            const isYaadSe = turn.speaker === 'yaadse';
            return (
              <div
                key={turn.id}
                className={`bubble-enter flex flex-col max-w-[88%] ${
                  isYaadSe ? 'self-start items-start' : 'self-end items-end'
                }`}
              >
                <div
                  className={`px-3 py-2 rounded-2xl text-[12.5px] leading-snug ${
                    isYaadSe
                      ? 'bg-[#F3F1EB] text-[#141413] rounded-tl-sm'
                      : 'bg-[#141413] text-[#F3F1EB] rounded-tr-sm'
                  }`}
                >
                  {turn.text}
                </div>
                <span className="text-[10px] text-[#5E5B54] mt-0.5 px-1">
                  {turn.label}
                </span>
              </div>
            );
          })}

          {playback === 'done' ? (
            <div className="bubble-enter mt-1 rounded-xl bg-[#E6F4EC] border border-[#B2DEC5] px-2.5 py-2 flex items-center gap-1.5 text-[11.5px] font-medium text-[#155233]">
              <HugeiconsIcon
                icon={CheckmarkCircle02Icon}
                size={13}
                strokeWidth={2}
                aria-hidden="true"
                className="shrink-0"
              />
              <span>Dose updated to Taken · Family updated</span>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
