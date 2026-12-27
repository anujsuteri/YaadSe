import { useEffect, useRef, useState } from 'react';
import { HugeiconsIcon } from '@hugeicons/react';
import { VolumeHighIcon, StopIcon, Loading03Icon } from '@hugeicons/core-free-icons';
import { requestTtsPreview } from '@/lib/sarvamExtras';
import { AnimatePresence, motion } from 'motion/react';
import { YAADSE_EASE } from '@/components/Reveal';
import { haptic } from '@/lib/haptics';

interface VoicePreviewButtonProps {
  text: string;
  language: string;
  speaker?: string;
  label?: string;
  compact?: boolean;
}

export function VoicePreviewButton({
  text,
  language,
  speaker,
  label = 'Voice preview',
  compact = false,
}: VoicePreviewButtonProps) {
  const [status, setStatus] = useState<'idle' | 'loading' | 'playing'>('idle');
  const [errorMsg, setErrorMsg] = useState('');
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const stopPlayback = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      audioRef.current = null;
    }
    setStatus('idle');
  };

  useEffect(() => {
    return () => {
      stopPlayback();
    };
  }, []);

  // Reset if reminder text or language changes while idle/playing
  useEffect(() => {
    if (status === 'playing') {
      stopPlayback();
    }
    setErrorMsg('');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text, language, speaker]);

  const handleClick = async () => {
    if (status === 'playing' || status === 'loading') {
      stopPlayback();
      haptic.rigid();
      return;
    }

    const cleanText = text.trim();
    if (!cleanText) {
      setErrorMsg('Enter a medicine name first to preview.');
      haptic.error();
      return;
    }

    setErrorMsg('');
    setStatus('loading');
    haptic.soft();
    const controller = new AbortController();
    abortRef.current = controller;

    const result = await requestTtsPreview({
      text: cleanText,
      language,
      speaker,
      signal: controller.signal,
    });

    if (abortRef.current !== controller) return;
    abortRef.current = null;

    if (!result.ok) {
      setStatus('idle');
      setErrorMsg(result.error);
      haptic.error();
      return;
    }

    try {
      const audio = new Audio(`data:${result.content_type};base64,${result.audio_base64}`);
      audioRef.current = audio;
      audio.onended = () => {
        if (audioRef.current === audio) {
          audioRef.current = null;
          setStatus('idle');
        }
      };
      audio.onerror = () => {
        if (audioRef.current === audio) {
          audioRef.current = null;
          setStatus('idle');
          setErrorMsg('Could not play the generated audio.');
          haptic.error();
        }
      };
      setStatus('playing');
      await audio.play();
      haptic.success();
    } catch {
      audioRef.current = null;
      setStatus('idle');
      setErrorMsg('Tap again to allow audio playback in your browser.');
      haptic.warning();
    }
  };

  return (
    <div className="inline-flex flex-col items-start gap-1">
      <motion.button
        type="button"
        whileTap={{ scale: 0.95 }}
        data-haptic="off"
        onClick={() => void handleClick()}
        aria-label={status === 'playing' ? 'Stop voice preview' : `${label} in ${language}`}
        className={`${
          compact ? 'h-8 px-3 text-[12px]' : 'h-9 px-3.5 text-[12px]'
        } rounded-full yaadse-btn-soft font-medium inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer`}
      >
        <AnimatePresence mode="wait" initial={false}>
          {status === 'loading' ? (
            <motion.span
              key="loading"
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.9 }}
              transition={{ duration: 0.14, ease: YAADSE_EASE }}
              className="inline-flex items-center gap-1.5"
            >
              <HugeiconsIcon icon={Loading03Icon} size={13} strokeWidth={2} className="animate-spin" aria-hidden="true" />
              <span>Loading voice…</span>
            </motion.span>
          ) : status === 'playing' ? (
            <motion.span
              key="playing"
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.9 }}
              transition={{ duration: 0.14, ease: YAADSE_EASE }}
              className="inline-flex items-center gap-1.5"
            >
              <HugeiconsIcon icon={StopIcon} size={12} strokeWidth={2.2} aria-hidden="true" />
              <span>Stop preview</span>
            </motion.span>
          ) : (
            <motion.span
              key="idle"
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.9 }}
              transition={{ duration: 0.14, ease: YAADSE_EASE }}
              className="inline-flex items-center gap-1.5"
            >
              <HugeiconsIcon icon={VolumeHighIcon} size={13} strokeWidth={2} aria-hidden="true" />
              <span>{label}</span>
            </motion.span>
          )}
        </AnimatePresence>
      </motion.button>
      <AnimatePresence initial={false}>
        {errorMsg ? (
          <motion.p
            key={errorMsg}
            role="alert"
            initial={{ opacity: 0, y: -3 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -3 }}
            transition={{ duration: 0.15, ease: YAADSE_EASE }}
            className="text-[11px] text-[#8F2D14] max-w-[260px] leading-snug"
          >
            {errorMsg}
          </motion.p>
        ) : null}
      </AnimatePresence>
    </div>
  );
}
