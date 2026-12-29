import { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { HugeiconsIcon } from '@hugeicons/react';
import {
  Call02Icon,
  PlayIcon,
  PauseIcon,
  RefreshIcon,
  Medicine02Icon,
  CheckmarkCircle02Icon,
  VolumeHighIcon,
  VolumeOffIcon,
} from '@hugeicons/core-free-icons';
import {
  SAMPLE_CALL_META,
  SAMPLE_CALL_SCRIPT,
  type CallTurn,
  type DoseStatus,
} from '../data/content';
import { StatusBadge } from './StatusBadge';
import { haptic } from '@/lib/haptics';
import { requestTtsPreview } from '@/lib/sarvamExtras';
import { YAADSE_EASE } from './Reveal';

type PlaybackState = 'idle' | 'playing' | 'paused' | 'done';

const BAR_HEIGHTS = [8, 15, 11, 18, 13, 17, 10, 14, 12, 9];

interface CachedTurnAudio {
  url: string;
}

function base64ToBlobUrl(base64: string, contentType: string): string {
  const binary = window.atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const blob = new Blob([bytes], { type: contentType || 'audio/wav' });
  return URL.createObjectURL(blob);
}

export function CallDemoCard() {
  const [playback, setPlayback] = useState<PlaybackState>('idle');
  const [visibleCount, setVisibleCount] = useState<number>(2);
  const [doseStatus, setDoseStatus] = useState<DoseStatus>('scheduled');
  const [elapsedSec, setElapsedSec] = useState<number>(0);
  const [muted, setMuted] = useState<boolean>(false);
  const [isLoadingAudio, setIsLoadingAudio] = useState<boolean>(false);
  const [isSpeaking, setIsSpeaking] = useState<boolean>(false);
  const [voiceNote, setVoiceNote] = useState<string>('');

  const transcriptRef = useRef<HTMLDivElement>(null);
  const sessionIdRef = useRef<number>(0);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const mutedRef = useRef<boolean>(false);
  const playbackRef = useRef<PlaybackState>('idle');
  const speechPausedRef = useRef<boolean>(false);
  const blobCacheRef = useRef<Map<string, CachedTurnAudio>>(new Map());
  const inflightRef = useRef<Map<string, Promise<CachedTurnAudio | null>>>(new Map());
  const activeStepRef = useRef<number>(-1);
  const stepDoneResolveRef = useRef<(() => void) | null>(null);
  const pauseResumeWaitRef = useRef<(() => void) | null>(null);

  mutedRef.current = muted;
  playbackRef.current = playback;

  const isPlaying = playback === 'playing';
  const currentTurn = visibleCount > 0 ? SAMPLE_CALL_SCRIPT[visibleCount - 1] : null;

  const ensureAudioCtx = useCallback((): AudioContext | null => {
    if (typeof window === 'undefined') return null;
    const Ctor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    if (!audioCtxRef.current || audioCtxRef.current.state === 'closed') {
      audioCtxRef.current = new Ctor();
    }
    if (audioCtxRef.current.state === 'suspended') {
      void audioCtxRef.current.resume().catch(() => {});
    }
    return audioCtxRef.current;
  }, []);

  const playConnectChime = useCallback(() => {
    if (mutedRef.current) return;
    const ctx = ensureAudioCtx();
    if (!ctx) return;
    const trigger = () => {
      if (mutedRef.current) return;
      [440, 480].forEach((freq) => {
        const startAt = ctx.currentTime;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, startAt);
        gain.gain.setValueAtTime(0.0001, startAt);
        gain.gain.exponentialRampToValueAtTime(0.04, startAt + 0.02);
        gain.gain.setValueAtTime(0.04, startAt + 0.24);
        gain.gain.exponentialRampToValueAtTime(0.0001, startAt + 0.28);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(startAt);
        osc.stop(startAt + 0.3);
      });
    };
    if (ctx.state === 'suspended') {
      void ctx.resume().then(trigger).catch(() => {});
    } else {
      trigger();
    }
  }, [ensureAudioCtx]);

  const stopActiveAudio = useCallback(() => {
    if (audioRef.current) {
      audioRef.current.onended = null;
      audioRef.current.onerror = null;
      audioRef.current.onplay = null;
      audioRef.current.pause();
      audioRef.current = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    speechPausedRef.current = false;
    setIsSpeaking(false);
    setIsLoadingAudio(false);
    if (stepDoneResolveRef.current) {
      const done = stepDoneResolveRef.current;
      stepDoneResolveRef.current = null;
      done();
    }
    if (pauseResumeWaitRef.current) {
      const resume = pauseResumeWaitRef.current;
      pauseResumeWaitRef.current = null;
      resume();
    }
  }, []);

  const fetchTurnAudio = useCallback((turn: CallTurn): Promise<CachedTurnAudio | null> => {
    const cached = blobCacheRef.current.get(turn.id);
    if (cached) return Promise.resolve(cached);

    const existing = inflightRef.current.get(turn.id);
    if (existing) return existing;

    const promise = requestTtsPreview({
      text: turn.text,
      language: SAMPLE_CALL_META.language,
      speaker: turn.speakerId,
      emotion: turn.emotion,
      pace: turn.prosody.pace,
      pitch: turn.prosody.pitch,
      loudness: turn.prosody.loudness,
      temperature: turn.prosody.temperature,
    })
      .then((res) => {
        if (!res.ok) return null;
        const url = base64ToBlobUrl(res.audio_base64, res.content_type);
        const entry: CachedTurnAudio = { url };
        blobCacheRef.current.set(turn.id, entry);
        return entry;
      })
      .catch(() => null)
      .finally(() => {
        inflightRef.current.delete(turn.id);
      });

    inflightRef.current.set(turn.id, promise);
    return promise;
  }, []);

  const waitWhilePaused = useCallback(async (sessionId: number): Promise<boolean> => {
    while (playbackRef.current === 'paused' && sessionIdRef.current === sessionId) {
      await new Promise<void>((resolve) => {
        pauseResumeWaitRef.current = resolve;
      });
    }
    return sessionIdRef.current === sessionId;
  }, []);

  const delayWithPause = useCallback(
    async (ms: number, sessionId: number): Promise<boolean> => {
      const step = 120;
      let remaining = ms;
      while (remaining > 0) {
        if (sessionIdRef.current !== sessionId) return false;
        if (playbackRef.current === 'paused') {
          const alive = await waitWhilePaused(sessionId);
          if (!alive) return false;
        }
        await new Promise<void>((resolve) => window.setTimeout(resolve, Math.min(step, remaining)));
        remaining -= step;
      }
      return sessionIdRef.current === sessionId;
    },
    [waitWhilePaused]
  );

  const speakWithBrowserFallback = useCallback(
    async (turn: CallTurn, sessionId: number): Promise<void> => {
      if (mutedRef.current || typeof window === 'undefined' || !('speechSynthesis' in window)) {
        await delayWithPause(Math.max(1500, turn.text.length * 42), sessionId);
        return;
      }

      await new Promise<void>((resolve) => {
        let finished = false;
        const finish = () => {
          if (finished) return;
          finished = true;
          if (stepDoneResolveRef.current === finish) {
            stepDoneResolveRef.current = null;
          }
          setIsSpeaking(false);
          resolve();
        };
        stepDoneResolveRef.current = finish;

        const utter = new SpeechSynthesisUtterance(turn.text);
        utter.lang = 'en-IN';
        utter.rate = turn.prosody.pace;
        utter.pitch = turn.speaker === 'parent' ? 0.92 : 1.05;
        const voices = window.speechSynthesis.getVoices();
        const enVoices = voices.filter((v) => v.lang.toLowerCase().startsWith('en'));
        if (enVoices.length >= 2) {
          utter.voice = turn.speaker === 'parent' ? enVoices[1] : enVoices[0];
        } else if (enVoices.length === 1) {
          utter.voice = enVoices[0];
        }

        utter.onstart = () => {
          if (sessionIdRef.current === sessionId) setIsSpeaking(true);
        };
        utter.onend = finish;
        utter.onerror = finish;
        window.speechSynthesis.cancel();
        window.speechSynthesis.speak(utter);

        // Safety timer in case mobile browsers never fire onend
        const maxWaitMs = Math.max(4500, turn.text.length * 90);
        window.setTimeout(finish, maxWaitMs);
      });
    },
    [delayWithPause]
  );

  const playTurnAudio = useCallback(
    async (cached: CachedTurnAudio, sessionId: number): Promise<boolean> => {
      if (sessionIdRef.current !== sessionId) return false;
      const aliveBefore = await waitWhilePaused(sessionId);
      if (!aliveBefore) return false;

      return new Promise<boolean>((resolve) => {
        let settled = false;
        const audio = new Audio(cached.url);
        audio.volume = mutedRef.current ? 0 : 1;
        audioRef.current = audio;

        const finish = (ok: boolean) => {
          if (settled) return;
          settled = true;
          if (stepDoneResolveRef.current === abortFinish) {
            stepDoneResolveRef.current = null;
          }
          if (audioRef.current === audio) {
            audio.onended = null;
            audio.onerror = null;
            audio.onplay = null;
            audioRef.current = null;
          }
          if (sessionIdRef.current === sessionId) {
            setIsSpeaking(false);
          }
          resolve(ok);
        };
        const abortFinish = () => finish(false);
        stepDoneResolveRef.current = abortFinish;

        audio.onplay = () => {
          if (sessionIdRef.current === sessionId) {
            setIsSpeaking(true);
          }
        };
        audio.onended = () => finish(true);
        audio.onerror = () => finish(false);

        void audio.play().catch(() => {
          finish(false);
        });
      });
    },
    [waitWhilePaused]
  );

  const runSequence = useCallback(
    async (sessionId: number) => {
      setVoiceNote('');

      // Kick off prefetch for the first two turns immediately
      const firstPromise = fetchTurnAudio(SAMPLE_CALL_SCRIPT[0]);
      if (SAMPLE_CALL_SCRIPT[1]) {
        void fetchTurnAudio(SAMPLE_CALL_SCRIPT[1]);
      }

      playConnectChime();
      if (!(await delayWithPause(420, sessionId))) return;

      let usedBrowserFallback = false;

      for (let i = 0; i < SAMPLE_CALL_SCRIPT.length; i++) {
        if (sessionIdRef.current !== sessionId) return;
        const alive = await waitWhilePaused(sessionId);
        if (!alive) return;

        activeStepRef.current = i;
        const turn = SAMPLE_CALL_SCRIPT[i];
        const nextTurn = SAMPLE_CALL_SCRIPT[i + 1];

        setIsLoadingAudio(true);
        const turnAudio = i === 0 ? await firstPromise : await fetchTurnAudio(turn);
        if (sessionIdRef.current !== sessionId) return;
        setIsLoadingAudio(false);

        if (nextTurn) {
          void fetchTurnAudio(nextTurn);
        }

        // Reveal the transcript bubble right as the voice starts speaking
        setVisibleCount(i + 1);
        if (turn.flipsStatus) {
          setDoseStatus('taken');
          haptic.doseConfirmed();
        }

        if (turnAudio) {
          const played = await playTurnAudio(turnAudio, sessionId);
          if (sessionIdRef.current !== sessionId) return;
          if (!played) {
            usedBrowserFallback = true;
            await speakWithBrowserFallback(turn, sessionId);
          }
        } else {
          usedBrowserFallback = true;
          await speakWithBrowserFallback(turn, sessionId);
        }

        if (sessionIdRef.current !== sessionId) return;

        // Gentle conversational pause between speakers
        if (i < SAMPLE_CALL_SCRIPT.length - 1) {
          if (!(await delayWithPause(340, sessionId))) return;
        }
      }

      if (sessionIdRef.current !== sessionId) return;
      if (usedBrowserFallback) {
        setVoiceNote('Playing with browser voice fallback (Sarvam TTS unavailable right now).');
      }
      setIsSpeaking(false);
      setIsLoadingAudio(false);
      setDoseStatus('taken');
      setPlayback('done');
      playbackRef.current = 'done';
      activeStepRef.current = -1;
    },
    [delayWithPause, fetchTurnAudio, playConnectChime, playTurnAudio, speakWithBrowserFallback, waitWhilePaused]
  );

  useEffect(() => {
    if (playback !== 'playing') return;
    const timer = window.setInterval(() => {
      setElapsedSec((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [playback]);

  useEffect(() => {
    if (playback === 'playing' || playback === 'done') {
      const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      transcriptRef.current?.scrollTo({
        top: transcriptRef.current.scrollHeight,
        behavior: prefersReduced ? 'auto' : 'smooth',
      });
    }
  }, [visibleCount, playback]);

  useEffect(() => {
    const cache = blobCacheRef.current;
    return () => {
      sessionIdRef.current += 1;
      stopActiveAudio();
      cache.forEach((entry) => URL.revokeObjectURL(entry.url));
      cache.clear();
      if (audioCtxRef.current && audioCtxRef.current.state !== 'closed') {
        void audioCtxRef.current.close().catch(() => {});
      }
    };
  }, [stopActiveAudio]);

  const startCall = () => {
    stopActiveAudio();
    ensureAudioCtx();
    const nextSession = ++sessionIdRef.current;
    setVisibleCount(0);
    setElapsedSec(0);
    setDoseStatus('calling');
    setPlayback('playing');
    playbackRef.current = 'playing';
    haptic.callConnected();
    void runSequence(nextSession);
  };

  const handleTogglePlay = () => {
    if (playback === 'idle' || playback === 'done') {
      startCall();
      return;
    }

    if (playback === 'playing') {
      setPlayback('paused');
      playbackRef.current = 'paused';
      if (audioRef.current && !audioRef.current.paused) {
        audioRef.current.pause();
      }
      if (typeof window !== 'undefined' && 'speechSynthesis' in window && window.speechSynthesis.speaking) {
        window.speechSynthesis.pause();
        speechPausedRef.current = true;
      }
      setIsSpeaking(false);
      haptic.soft();
      return;
    }

    // Resume
    setPlayback('playing');
    playbackRef.current = 'playing';
    if (audioRef.current && audioRef.current.paused) {
      void audioRef.current.play().catch(() => {});
    }
    if (speechPausedRef.current && typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.resume();
      speechPausedRef.current = false;
      setIsSpeaking(true);
    }
    if (pauseResumeWaitRef.current) {
      const wake = pauseResumeWaitRef.current;
      pauseResumeWaitRef.current = null;
      wake();
    }
    haptic.callConnected();
  };

  const handleToggleMute = () => {
    setMuted((prev) => {
      const next = !prev;
      mutedRef.current = next;
      if (audioRef.current) {
        audioRef.current.volume = next ? 0 : 1;
      }
      if (next && typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
      haptic.selection();
      return next;
    });
  };

  const handleReset = () => {
    sessionIdRef.current += 1;
    stopActiveAudio();
    activeStepRef.current = -1;
    setPlayback('idle');
    playbackRef.current = 'idle';
    setVisibleCount(2);
    setElapsedSec(0);
    setDoseStatus('scheduled');
    setVoiceNote('');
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

  const waveActive = isPlaying && (isSpeaking || isLoadingAudio);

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
                      waveActive ? 'wave-bar bg-[#FF7850]' : 'bg-[#141413]/18'
                    }`}
                    style={{
                      height: `${height}px`,
                      animationDelay: `${idx * 70}ms`,
                    }}
                  />
                ))}
              </div>
              <span className="text-[11px] text-[#5E5B54] whitespace-nowrap">
                {isPlaying && isLoadingAudio
                  ? 'Connecting voice…'
                  : isPlaying && currentTurn
                    ? `${currentTurn.label} · ${currentTurn.emotionLabel}`
                    : playback === 'done'
                      ? 'Summary sent'
                      : 'Ready with voice'}
              </span>
            </div>
          </div>

          {/* Slim controls */}
          <div className="flex flex-col gap-1.5">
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

              <motion.button
                type="button"
                data-haptic="off"
                whileTap={{ scale: 0.92 }}
                onClick={handleToggleMute}
                aria-label={muted ? 'Unmute sample call' : 'Mute sample call'}
                title={muted ? 'Unmute' : 'Mute'}
                className={`w-9 h-9 rounded-full inline-flex items-center justify-center shrink-0 cursor-pointer transition-colors ${
                  muted
                    ? 'bg-[#141413] text-[#F3F1EB]'
                    : 'yaadse-btn-soft text-[#141413]'
                }`}
              >
                <HugeiconsIcon
                  icon={muted ? VolumeOffIcon : VolumeHighIcon}
                  size={14}
                  strokeWidth={1.8}
                  aria-hidden="true"
                />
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

            {voiceNote ? (
              <p className="text-[10.5px] leading-snug text-[#5E5B54] px-1">
                {voiceNote}
              </p>
            ) : null}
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
                  {turn.label} · {turn.emotionLabel}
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
