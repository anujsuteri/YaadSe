import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { HugeiconsIcon } from '@hugeicons/react';
import {
  Call02Icon,
  CallEnd01Icon,
  Cancel01Icon,
  CheckmarkCircle02Icon,
  Mic01Icon,
  MicOff01Icon,
  RefreshIcon,
  SentIcon,
  StopIcon,
  VolumeHighIcon,
  VolumeOffIcon,
} from '@hugeicons/core-free-icons';
import {
  analyzeParentReply,
  buildDemoSummary,
  formatCallTimer,
  getClosingLine,
  getGreetingLine,
  getQuickRepliesForStage,
  getSpeakerDisplayName,
  getWellnessFollowupLine,
  type DemoCallPhase,
  type DemoDoseOutcome,
  type DemoStage,
  type DemoSummaryData,
  type DemoTranscriptLine,
  type DemoTriage,
} from '@/data/liveDemoScript';
import {
  buildReminderPreviewText,
  BULBUL_V4_VOICES,
  fetchVoicePreference,
  getBcp47ForLanguage,
  getSavedTtsSpeaker,
  getVoiceGender,
  requestDemoSummary,
  requestDemoTurn,
  requestTtsPreview,
  saveTtsSpeaker,
  saveVoicePreference,
  SUPPORTED_LANGUAGE_NAMES,
  transcribeDemoAudio,
  type DemoTurnApiResponse,
} from '@/lib/sarvamExtras';
import { useAuth } from '@/context/AuthContext';
import { haptic } from '@/lib/haptics';
import { VoicePreviewButton } from './dashboard/VoicePreviewButton';
import { Link } from 'react-router-dom';
import { YAADSE_EASE } from './Reveal';

interface LiveDemoModalProps {
  open: boolean;
  onClose: () => void;
  onOpenReminder?: () => void;
}

interface SpeechRecognitionInstance {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  maxAlternatives: number;
  onresult:
    | ((event: {
        resultIndex: number;
        results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }>;
      }) => void)
    | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionInstance;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

const WAVE_BARS = [0.28, 0.56, 0.84, 0.48, 0.96, 0.64, 1.0, 0.72, 0.86, 0.44];
const MEAL_NOTE_PRESETS = [
  'After breakfast',
  'Empty stomach',
  'After lunch',
  'After dinner',
  'With warm water',
];

function base64ToBlobUrl(base64: string, contentType: string): string {
  const binary = window.atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const blob = new Blob([bytes], { type: contentType || 'audio/wav' });
  return URL.createObjectURL(blob);
}

export function LiveDemoModal({ open, onClose }: LiveDemoModalProps) {
  const { isAuthenticated } = useAuth();
  const [phase, setPhase] = useState<DemoCallPhase>('setup');
  const [stage, setStage] = useState<DemoStage>('medicine');
  const [elderName, setElderName] = useState('Amma');
  const [medicineName, setMedicineName] = useState('Amlodipine 5 mg');
  const [medicineNote, setMedicineNote] = useState('After breakfast');
  const [language, setLanguage] = useState('Hindi');
  const [speaker, setSpeaker] = useState<string>(() => getSavedTtsSpeaker());

  const [autoListen, setAutoListen] = useState(false);
  const [muted, setMuted] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isThinking, setIsThinking] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [micMode, setMicMode] = useState<'none' | 'speech' | 'recorder'>('none');
  const [bars, setBars] = useState<number[]>(WAVE_BARS);

  const [liveOutcome, setLiveOutcome] = useState<DemoDoseOutcome>('unclear');
  const [liveTriage, setLiveTriage] = useState<DemoTriage>('normal');
  const [liveIssueNote, setLiveIssueNote] = useState<string | null>(null);

  const [transcript, setTranscript] = useState<DemoTranscriptLine[]>([]);
  const [suggestedReplies, setSuggestedReplies] = useState<
    Array<{ id: string; label: string; spokenText: string }>
  >([]);
  const [draftReply, setDraftReply] = useState('');
  const [interimText, setInterimText] = useState('');
  const [micError, setMicError] = useState('');
  const [summary, setSummary] = useState<DemoSummaryData | null>(null);

  const doseOutcomeRef = useRef<DemoDoseOutcome>('unclear');
  const triageRef = useRef<DemoTriage>('normal');
  const issueNoteRef = useRef<string | null>(null);
  const elapsedRef = useRef(0);
  const mutedRef = useRef(false);
  const autoListenRef = useRef(false);
  const phaseRef = useRef<DemoCallPhase>('setup');
  const stageRef = useRef<DemoStage>('medicine');
  const speakerRef = useRef(speaker);
  const transcriptRef = useRef<DemoTranscriptLine[]>([]);
  const sessionTokenRef = useRef(0);

  const prefetchedGreetingRef = useRef<Promise<DemoTurnApiResponse | null> | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const ringIntervalRef = useRef<number | null>(null);
  const audioElRef = useRef<HTMLAudioElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const ttsAbortRef = useRef<AbortController | null>(null);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioCacheRef = useRef<Map<string, string>>(new Map());
  const transcriptScrollRef = useRef<HTMLDivElement>(null);
  const triggerMicRef = useRef<() => void>(() => {});

  mutedRef.current = muted;
  autoListenRef.current = autoListen;
  phaseRef.current = phase;
  stageRef.current = stage;
  elapsedRef.current = elapsedSec;
  speakerRef.current = speaker;
  transcriptRef.current = transcript;

  const selectedVoiceOption =
    BULBUL_V4_VOICES.find((v) => v.id === speaker) ?? BULBUL_V4_VOICES[0];
  const activeCallerName = selectedVoiceOption.label;
  const elderDisplay = elderName.trim() || 'Amma';

  const syncLiveTracking = useCallback(
    (next: { outcome?: DemoDoseOutcome; triage?: DemoTriage; issueNote?: string | null }) => {
      if (next.outcome !== undefined) {
        doseOutcomeRef.current = next.outcome;
        setLiveOutcome(next.outcome);
      }
      if (next.triage !== undefined) {
        triageRef.current = next.triage;
        setLiveTriage(next.triage);
      }
      if (next.issueNote !== undefined) {
        issueNoteRef.current = next.issueNote;
        setLiveIssueNote(next.issueNote);
      }
    },
    []
  );

  const handleSpeakerChange = (nextSpeaker: string) => {
    setSpeaker(nextSpeaker);
    saveTtsSpeaker(nextSpeaker);
    haptic.selection();
    if (isAuthenticated) {
      void saveVoicePreference(nextSpeaker);
    }
  };

  const ensureAudioContext = useCallback((): AudioContext | null => {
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

  const stopWaveform = useCallback(() => {
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    setBars(WAVE_BARS);
  }, []);

  const stopRingtone = useCallback(() => {
    if (ringIntervalRef.current !== null) {
      window.clearInterval(ringIntervalRef.current);
      ringIntervalRef.current = null;
    }
  }, []);

  const stopPlayback = useCallback(() => {
    ttsAbortRef.current?.abort();
    ttsAbortRef.current = null;
    if (audioElRef.current) {
      audioElRef.current.pause();
      audioElRef.current.src = '';
      audioElRef.current = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setIsSpeaking(false);
    setIsThinking(false);
    stopWaveform();
  }, [stopWaveform]);

  const stopMediaStream = useCallback(() => {
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      mediaStreamRef.current = null;
    }
  }, []);

  const stopListening = useCallback(() => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.abort();
      } catch {
        // ignore
      }
      recognitionRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.onstop = null;
        mediaRecorderRef.current.stop();
      } catch {
        // ignore
      }
      mediaRecorderRef.current = null;
    }
    stopMediaStream();
    setIsListening(false);
    setMicMode('none');
    setInterimText('');
  }, [stopMediaStream]);

  const stopAllMedia = useCallback(() => {
    sessionTokenRef.current += 1;
    stopRingtone();
    stopPlayback();
    stopListening();
  }, [stopListening, stopPlayback, stopRingtone]);

  const playRingBurst = useCallback(() => {
    if (mutedRef.current) return;
    const ctx = ensureAudioContext();
    if (!ctx) return;

    const trigger = () => {
      if (mutedRef.current || phaseRef.current !== 'ringing') return;
      const scheduleDualTone = (startOffset: number, duration: number) => {
        const startAt = ctx.currentTime + startOffset;
        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.0001, startAt);
        gain.gain.exponentialRampToValueAtTime(0.065, startAt + 0.02);
        gain.gain.setValueAtTime(0.065, startAt + duration - 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, startAt + duration);
        gain.connect(ctx.destination);

        for (const freq of [400, 450]) {
          const osc = ctx.createOscillator();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(freq, startAt);
          osc.connect(gain);
          osc.start(startAt);
          osc.stop(startAt + duration + 0.02);
        }
      };

      scheduleDualTone(0, 0.36);
      scheduleDualTone(0.54, 0.36);
    };

    if (ctx.state === 'suspended') {
      void ctx.resume().then(trigger).catch(() => {});
    } else {
      trigger();
    }
  }, [ensureAudioContext]);

  const playSoftChime = useCallback(
    (kind: 'connect' | 'end') => {
      if (mutedRef.current) return;
      const ctx = ensureAudioContext();
      if (!ctx) return;
      const run = () => {
        const freqs = kind === 'connect' ? [523.25, 659.25] : [440, 349.23];
        freqs.forEach((freq, idx) => {
          const startAt = ctx.currentTime + idx * 0.08;
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(freq, startAt);
          gain.gain.setValueAtTime(0.0001, startAt);
          gain.gain.exponentialRampToValueAtTime(0.05, startAt + 0.015);
          gain.gain.exponentialRampToValueAtTime(0.0001, startAt + 0.2);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(startAt);
          osc.stop(startAt + 0.22);
        });
      };
      if (ctx.state === 'suspended') {
        void ctx.resume().then(run).catch(() => {});
      } else {
        run();
      }
    },
    [ensureAudioContext]
  );

  const appendLine = useCallback(
    (
      who: 'yaadse' | 'parent',
      text: string,
      options?: { source?: 'voice' | 'quick' | 'typed'; englishGloss?: string }
    ) => {
      const nextLine: DemoTranscriptLine = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        speaker: who,
        text,
        englishGloss: options?.englishGloss,
        timeLabel: formatCallTimer(elapsedRef.current),
        source: options?.source,
      };
      setTranscript((prev) => {
        const updated = [...prev, nextLine];
        transcriptRef.current = updated;
        return updated;
      });
    },
    []
  );

  const startSyntheticWave = useCallback(() => {
    stopWaveform();
    let frame = 0;
    const tick = () => {
      frame += 1;
      setBars(
        WAVE_BARS.map((base, idx) => {
          const primary = Math.abs(Math.sin(frame * 0.18 + idx * 0.65));
          const secondary = Math.abs(Math.cos(frame * 0.11 + idx * 0.35));
          return Math.min(1, Math.max(0.22, base * 0.32 + primary * 0.45 + secondary * 0.25));
        })
      );
      rafRef.current = window.requestAnimationFrame(tick);
    };
    rafRef.current = window.requestAnimationFrame(tick);
  }, [stopWaveform]);

  const speakWithBrowserFallback = useCallback(
    (text: string, langName: string, token: number): Promise<void> => {
      return new Promise((resolve) => {
        if (mutedRef.current || typeof window === 'undefined' || !('speechSynthesis' in window)) {
          resolve();
          return;
        }
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(text);
        utter.lang = getBcp47ForLanguage(langName);
        utter.rate = 0.98;
        utter.onstart = () => {
          if (sessionTokenRef.current !== token) return;
          setIsSpeaking(true);
          startSyntheticWave();
        };
        utter.onend = () => {
          if (sessionTokenRef.current === token) {
            setIsSpeaking(false);
            stopWaveform();
          }
          resolve();
        };
        utter.onerror = () => {
          if (sessionTokenRef.current === token) {
            setIsSpeaking(false);
            stopWaveform();
          }
          resolve();
        };
        window.speechSynthesis.speak(utter);
      });
    },
    [startSyntheticWave, stopWaveform]
  );

  const playAudioOrFallback = useCallback(
    async (params: {
      text: string;
      langName: string;
      token: number;
      inlineAudioBase64?: string;
      inlineContentType?: string;
      allowAutoListenAfter?: boolean;
    }): Promise<void> => {
      const { text, langName, token, inlineAudioBase64, inlineContentType, allowAutoListenAfter } =
        params;
      if (sessionTokenRef.current !== token) return;

      const activeSpeaker = speakerRef.current;
      const cacheKey = `${langName}::${activeSpeaker}::${text}`;
      let blobUrl = audioCacheRef.current.get(cacheKey) || null;

      if (!blobUrl && inlineAudioBase64) {
        try {
          blobUrl = base64ToBlobUrl(inlineAudioBase64, inlineContentType || 'audio/wav');
          audioCacheRef.current.set(cacheKey, blobUrl);
        } catch {
          blobUrl = null;
        }
      }

      if (!blobUrl) {
        setIsThinking(true);
        const controller = new AbortController();
        ttsAbortRef.current = controller;
        const result = await requestTtsPreview({
          text,
          language: langName,
          speaker: activeSpeaker,
          signal: controller.signal,
        });
        if (ttsAbortRef.current === controller) {
          ttsAbortRef.current = null;
        }
        setIsThinking(false);
        if (sessionTokenRef.current !== token) return;
        if (result.ok) {
          try {
            blobUrl = base64ToBlobUrl(result.audio_base64, result.content_type);
            audioCacheRef.current.set(cacheKey, blobUrl);
          } catch {
            blobUrl = null;
          }
        }
      }

      if (sessionTokenRef.current !== token) return;

      if (!blobUrl) {
        await speakWithBrowserFallback(text, langName, token);
      } else {
        await new Promise<void>((resolve) => {
          const audio = new Audio(blobUrl!);
          audio.volume = mutedRef.current ? 0 : 1;
          audioElRef.current = audio;

          audio.onplay = () => {
            if (sessionTokenRef.current !== token) return;
            setIsSpeaking(true);
            startSyntheticWave();
          };
          const finish = () => {
            if (audioElRef.current === audio) audioElRef.current = null;
            if (sessionTokenRef.current === token) {
              setIsSpeaking(false);
              stopWaveform();
            }
            resolve();
          };
          audio.onended = finish;
          audio.onerror = finish;
          void audio.play().catch(async () => {
            finish();
            if (sessionTokenRef.current === token) {
              await speakWithBrowserFallback(text, langName, token);
            }
          });
        });
      }

      if (
        allowAutoListenAfter &&
        autoListenRef.current &&
        sessionTokenRef.current === token &&
        phaseRef.current === 'active' &&
        stageRef.current !== 'closing'
      ) {
        window.setTimeout(() => {
          if (
            autoListenRef.current &&
            sessionTokenRef.current === token &&
            phaseRef.current === 'active' &&
            stageRef.current !== 'closing'
          ) {
            triggerMicRef.current();
          }
        }, 200);
      }
    },
    [speakWithBrowserFallback, startSyntheticWave, stopWaveform]
  );

  const finishCall = useCallback(
    async (options?: { skipSound?: boolean }) => {
      const capturedTranscript = [...transcriptRef.current];
      const capturedDuration = elapsedRef.current;
      stopAllMedia();
      if (!options?.skipSound) playSoftChime('end');

      const fallback = buildDemoSummary({
        elderName,
        medicineName,
        language,
        durationSec: capturedDuration,
        doseOutcome: doseOutcomeRef.current,
        triage: triageRef.current,
        issueNote: issueNoteRef.current,
      });
      setSummary(fallback);
      setPhase('summary');
      haptic.success();

      if (capturedTranscript.length >= 2) {
        const aiSummary = await requestDemoSummary({
          elderName,
          medicineName,
          language,
          history: capturedTranscript.map((l) => ({ speaker: l.speaker, text: l.text })),
          currentOutcome: doseOutcomeRef.current,
          currentTriage: triageRef.current,
        });
        if (aiSummary && phaseRef.current === 'summary') {
          setSummary({
            elderName: elderName.trim() || 'Amma',
            medicineName: medicineName.trim() || 'Amlodipine 5 mg',
            language,
            durationSec: capturedDuration,
            doseOutcome: aiSummary.doseOutcome,
            triage: aiSummary.triage,
            headline: aiSummary.headline,
            detail: aiSummary.detail,
            actionPrompt: aiSummary.actionPrompt,
            mood: aiSummary.mood,
            food: aiSummary.food,
            problem: aiSummary.problem,
          });
        }
      }
    },
    [elderName, language, medicineName, playSoftChime, stopAllMedia]
  );

  const startDemoCall = useCallback(() => {
    stopAllMedia();
    ensureAudioContext();
    setPhase('ringing');
    phaseRef.current = 'ringing';
    setStage('medicine');
    setTranscript([]);
    transcriptRef.current = [];
    setSummary(null);
    setMicError('');
    setElapsedSec(0);
    syncLiveTracking({ outcome: 'unclear', triage: 'normal', issueNote: null });
    haptic.medium();

    // Zero-LLM greeting + TTS starts prefetching immediately while the phone rings (~0.8s)
    const activeSpeaker = speakerRef.current;
    prefetchedGreetingRef.current = requestDemoTurn({
      mode: 'greeting',
      elderName,
      medicineName,
      medicineNote,
      language,
      speaker: activeSpeaker,
      history: [],
      includeAudio: true,
    });

    playRingBurst();
    ringIntervalRef.current = window.setInterval(() => {
      if (phaseRef.current === 'ringing') {
        playRingBurst();
      }
    }, 2400);
  }, [
    elderName,
    ensureAudioContext,
    language,
    medicineName,
    medicineNote,
    playRingBurst,
    stopAllMedia,
    syncLiveTracking,
  ]);

  const connectCallNow = useCallback(async () => {
    stopRingtone();
    ensureAudioContext();
    const token = ++sessionTokenRef.current;
    setPhase('active');
    phaseRef.current = 'active';
    setStage('medicine');
    setElapsedSec(0);
    setSummary(null);
    setMicError('');
    syncLiveTracking({ outcome: 'unclear', triage: 'normal', issueNote: null });
    setSuggestedReplies(getQuickRepliesForStage('medicine', language));

    // Show the opening greeting text IMMEDIATELY so the call feels instant even if audio takes 200ms
    const instantGreeting = getGreetingLine({
      elderName,
      medicineName,
      note: medicineNote,
      language,
      speakerName: getSpeakerDisplayName(speakerRef.current),
      voiceGender: getVoiceGender(speakerRef.current),
    });

    setTranscript([]);
    transcriptRef.current = [];
    playSoftChime('connect');
    haptic.callConnected();

    let greetingRes: DemoTurnApiResponse | null = null;
    if (prefetchedGreetingRef.current) {
      setIsThinking(true);
      greetingRes = await prefetchedGreetingRef.current;
      prefetchedGreetingRef.current = null;
      if (sessionTokenRef.current !== token) return;
      setIsThinking(false);
    } else {
      setIsThinking(true);
      greetingRes = await requestDemoTurn({
        mode: 'greeting',
        elderName,
        medicineName,
        medicineNote,
        language,
        speaker: speakerRef.current,
        history: [],
        includeAudio: true,
      });
      if (sessionTokenRef.current !== token) return;
      setIsThinking(false);
    }

    const greetingText = greetingRes?.replyText || instantGreeting;

    if (greetingRes?.suggestedReplies && greetingRes.suggestedReplies.length > 0) {
      setSuggestedReplies(
        greetingRes.suggestedReplies.map((s, idx) => ({
          id: `ai-greet-${idx}`,
          label: s.label,
          spokenText: s.spokenText,
        }))
      );
    }

    appendLine('yaadse', greetingText, {
      englishGloss: greetingRes?.englishGloss,
    });

    await playAudioOrFallback({
      text: greetingText,
      langName: language,
      token,
      inlineAudioBase64: greetingRes?.audio_base64,
      inlineContentType: greetingRes?.content_type,
      allowAutoListenAfter: true,
    });
  }, [
    appendLine,
    elderName,
    ensureAudioContext,
    language,
    medicineName,
    medicineNote,
    playAudioOrFallback,
    playSoftChime,
    stopRingtone,
    syncLiveTracking,
  ]);

  const handleParentReply = useCallback(
    async (rawText: string, source: 'voice' | 'quick' | 'typed') => {
      const text = rawText.trim();
      if (!text || phaseRef.current !== 'active' || stageRef.current === 'closing') return;

      stopPlayback();
      stopListening();
      setDraftReply('');
      setMicError('');
      appendLine('parent', text, { source });

      const token = ++sessionTokenRef.current;
      const historySnapshot = transcriptRef.current.map((line) => ({
        speaker: line.speaker,
        text: line.text,
      }));

      setIsThinking(true);
      const aiTurn = await requestDemoTurn({
        mode: 'reply',
        elderName,
        medicineName,
        medicineNote,
        language,
        speaker: speakerRef.current,
        history: historySnapshot.slice(0, -1),
        parentText: text,
        includeAudio: true,
      });
      if (sessionTokenRef.current !== token) return;
      setIsThinking(false);

      if (aiTurn) {
        syncLiveTracking({
          outcome:
            aiTurn.doseOutcome !== 'unclear' || doseOutcomeRef.current === 'unclear'
              ? aiTurn.doseOutcome
              : undefined,
          triage:
            aiTurn.triage === 'urgent' ||
            (aiTurn.triage === 'follow-up' && triageRef.current !== 'urgent')
              ? aiTurn.triage
              : undefined,
          issueNote: aiTurn.issueNote ? aiTurn.issueNote : undefined,
        });
        if (aiTurn.doseOutcome === 'taken') haptic.doseConfirmed();

        if (aiTurn.suggestedReplies.length > 0) {
          setSuggestedReplies(
            aiTurn.suggestedReplies.map((s, idx) => ({
              id: `ai-turn-${token}-${idx}`,
              label: s.label,
              spokenText: s.spokenText,
            }))
          );
        }

        if (aiTurn.shouldEndCall) {
          setStage('closing');
        } else if (stageRef.current === 'medicine') {
          setStage('wellness');
        }

        appendLine('yaadse', aiTurn.replyText, { englishGloss: aiTurn.englishGloss });
        await playAudioOrFallback({
          text: aiTurn.replyText,
          langName: language,
          token,
          inlineAudioBase64: aiTurn.audio_base64,
          inlineContentType: aiTurn.content_type,
          allowAutoListenAfter: !aiTurn.shouldEndCall,
        });

        if (
          aiTurn.shouldEndCall &&
          sessionTokenRef.current === token &&
          phaseRef.current === 'active'
        ) {
          window.setTimeout(() => {
            if (phaseRef.current === 'active') void finishCall();
          }, 400);
        }
        return;
      }

      // Deterministic context-aware fallback
      const intent = analyzeParentReply(text);
      const voiceGender = getVoiceGender(speakerRef.current);

      if (intent.stop) {
        syncLiveTracking({ outcome: 'paused', triage: 'follow-up', issueNote: intent.issueNote });
        setStage('closing');
        const line = getClosingLine({ elderName, language, kind: 'stop', voiceGender });
        appendLine('yaadse', line);
        await playAudioOrFallback({ text: line, langName: language, token });
        if (sessionTokenRef.current === token && phaseRef.current === 'active') {
          window.setTimeout(() => {
            if (phaseRef.current === 'active') void finishCall();
          }, 400);
        }
        return;
      }

      if (intent.urgent) {
        syncLiveTracking({
          outcome:
            intent.taken !== 'unclear' ? (intent.taken === 'yes' ? 'taken' : 'pending') : undefined,
          triage: 'urgent',
          issueNote: intent.issueNote,
        });
        setStage('closing');
        const line = getClosingLine({ elderName, language, kind: 'urgent', voiceGender });
        appendLine('yaadse', line);
        await playAudioOrFallback({ text: line, langName: language, token });
        if (sessionTokenRef.current === token && phaseRef.current === 'active') {
          window.setTimeout(() => {
            if (phaseRef.current === 'active') void finishCall();
          }, 400);
        }
        return;
      }

      if (intent.whoCalling) {
        const line = getWellnessFollowupLine({
          elderName,
          taken: 'unclear',
          whoCalling: true,
          medicineName,
          note: medicineNote,
          language,
          voiceGender,
        });
        appendLine('yaadse', line);
        await playAudioOrFallback({
          text: line,
          langName: language,
          token,
          allowAutoListenAfter: true,
        });
        return;
      }

      if (stageRef.current === 'medicine') {
        const nextOutcome: DemoDoseOutcome =
          intent.taken === 'yes' ? 'taken' : intent.taken === 'no' ? 'pending' : 'unclear';
        if (intent.taken === 'yes') haptic.doseConfirmed();
        syncLiveTracking({
          outcome: nextOutcome,
          triage: intent.followup ? 'follow-up' : undefined,
          issueNote: intent.followup ? intent.issueNote : undefined,
        });
        setStage('wellness');
        setSuggestedReplies(getQuickRepliesForStage('wellness', language));
        const nextLine = getWellnessFollowupLine({
          elderName,
          taken: intent.taken,
          notEatenYet: intent.notEatenYet,
          medicineName,
          note: medicineNote,
          language,
          voiceGender,
        });
        appendLine('yaadse', nextLine);
        await playAudioOrFallback({
          text: nextLine,
          langName: language,
          token,
          allowAutoListenAfter: true,
        });
        return;
      }

      if (intent.followup) {
        syncLiveTracking({ triage: 'follow-up', issueNote: intent.issueNote });
      }
      setStage('closing');
      const closingKind = triageRef.current === 'follow-up' ? 'followup' : 'normal';
      const closing = getClosingLine({ elderName, language, kind: closingKind, voiceGender });
      appendLine('yaadse', closing);
      await playAudioOrFallback({ text: closing, langName: language, token });
      if (sessionTokenRef.current === token && phaseRef.current === 'active') {
        window.setTimeout(() => {
          if (phaseRef.current === 'active') void finishCall();
        }, 400);
      }
    },
    [
      appendLine,
      elderName,
      finishCall,
      language,
      medicineName,
      medicineNote,
      playAudioOrFallback,
      stopListening,
      stopPlayback,
      syncLiveTracking,
    ]
  );

  const startMediaRecorderCapture = useCallback(async () => {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setMicError('Microphone is not available in this browser. Tap a quick reply or type.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;
      const mimeType = MediaRecorder.isTypeSupported('audio/webm')
        ? 'audio/webm'
        : MediaRecorder.isTypeSupported('audio/mp4')
          ? 'audio/mp4'
          : '';
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);
      const chunks: BlobPart[] = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunks.push(ev.data);
      };
      recorder.onstop = async () => {
        stopMediaStream();
        mediaRecorderRef.current = null;
        setIsListening(false);
        setMicMode('none');
        if (chunks.length === 0) return;
        const blob = new Blob(chunks, { type: recorder.mimeType || 'audio/webm' });
        setIsTranscribing(true);
        const res = await transcribeDemoAudio({
          blob,
          filename: recorder.mimeType.includes('mp4') ? 'reply.mp4' : 'reply.webm',
          language,
        });
        setIsTranscribing(false);
        if (res.ok) {
          void handleParentReply(res.transcript, 'voice');
        } else {
          setMicError(res.error);
        }
      };
      mediaRecorderRef.current = recorder;
      recorder.start();
      setIsListening(true);
      setMicMode('recorder');
      setMicError('');
      startSyntheticWave();
    } catch {
      stopMediaStream();
      setMicError('Microphone permission denied. Tap a quick reply or type.');
    }
  }, [handleParentReply, language, startSyntheticWave, stopMediaStream]);

  const toggleMicListening = useCallback(() => {
    if (isListening) {
      if (micMode === 'recorder' && mediaRecorderRef.current) {
        if (mediaRecorderRef.current.state !== 'inactive') {
          mediaRecorderRef.current.stop();
        }
        stopWaveform();
      } else {
        stopListening();
      }
      return;
    }

    stopPlayback();
    setMicError('');
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      void startMediaRecorderCapture();
      return;
    }

    const recognition = new Ctor();
    recognition.lang = getBcp47ForLanguage(language);
    recognition.interimResults = true;
    recognition.continuous = false;
    recognition.maxAlternatives = 1;

    let finalText = '';
    let gotAnyResult = false;
    recognition.onresult = (event) => {
      gotAnyResult = true;
      let interim = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const chunk = event.results[i][0]?.transcript || '';
        if (event.results[i].isFinal) {
          finalText += `${chunk} `;
        } else {
          interim += chunk;
        }
      }
      setInterimText((finalText + interim).trim());
    };
    recognition.onerror = () => {
      recognitionRef.current = null;
      setIsListening(false);
      setMicMode('none');
      setInterimText('');
      stopWaveform();
      if (!gotAnyResult) {
        void startMediaRecorderCapture();
      }
    };
    recognition.onend = () => {
      const captured = finalText.trim();
      setIsListening(false);
      setMicMode('none');
      setInterimText('');
      recognitionRef.current = null;
      stopWaveform();
      if (captured) {
        void handleParentReply(captured, 'voice');
      }
    };

    recognitionRef.current = recognition;
    setIsListening(true);
    setMicMode('speech');
    setInterimText('');
    startSyntheticWave();
    try {
      recognition.start();
    } catch {
      recognitionRef.current = null;
      setIsListening(false);
      setMicMode('none');
      stopWaveform();
      void startMediaRecorderCapture();
    }
  }, [
    handleParentReply,
    isListening,
    language,
    micMode,
    startMediaRecorderCapture,
    startSyntheticWave,
    stopListening,
    stopPlayback,
    stopWaveform,
  ]);

  triggerMicRef.current = toggleMicListening;

  const handleToggleMute = () => {
    setMuted((prev) => {
      const next = !prev;
      if (audioElRef.current) {
        audioElRef.current.volume = next ? 0 : 1;
      }
      if (next && typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
      return next;
    });
  };

  const handleResetToSetup = useCallback(() => {
    prefetchedGreetingRef.current = null;
    stopAllMedia();
    setPhase('setup');
    phaseRef.current = 'setup';
    setSummary(null);
    setTranscript([]);
    setDraftReply('');
    setMicError('');
    setElapsedSec(0);
    syncLiveTracking({ outcome: 'unclear', triage: 'normal', issueNote: null });
  }, [stopAllMedia, syncLiveTracking]);

  const handleClose = useCallback(() => {
    prefetchedGreetingRef.current = null;
    stopAllMedia();
    setPhase('setup');
    phaseRef.current = 'setup';
    setSummary(null);
    setDraftReply('');
    setMicError('');
    onClose();
  }, [onClose, stopAllMedia]);

  const handleReplySubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!draftReply.trim()) return;
    void handleParentReply(draftReply, 'typed');
  };

  useEffect(() => {
    if (!open) {
      stopAllMedia();
    }
  }, [open, stopAllMedia]);

  useEffect(() => {
    if (phase !== 'active') return;
    const id = window.setInterval(() => {
      setElapsedSec((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, [phase]);

  useEffect(() => {
    const el = transcriptScrollRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
  }, [transcript, interimText, isThinking, isTranscribing]);

  useEffect(() => {
    if (!open || !isAuthenticated) return;
    let cancelled = false;
    void fetchVoicePreference().then((serverSpeaker) => {
      if (cancelled || !serverSpeaker) return;
      setSpeaker(serverSpeaker);
      saveTtsSpeaker(serverSpeaker);
    });
    return () => {
      cancelled = true;
    };
  }, [isAuthenticated, open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') handleClose();
    };
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [handleClose, open]);

  useEffect(() => {
    const cache = audioCacheRef.current;
    return () => {
      stopAllMedia();
      cache.forEach((url) => URL.revokeObjectURL(url));
      cache.clear();
      if (audioCtxRef.current && audioCtxRef.current.state !== 'closed') {
        void audioCtxRef.current.close().catch(() => {});
      }
    };
  }, [stopAllMedia]);

  const voiceStripText = isTranscribing
    ? 'Understanding voice…'
    : isThinking
      ? `${activeCallerName} replying…`
      : isListening
        ? micMode === 'recorder'
          ? 'Recording · Tap mic to send'
          : 'Listening…'
        : isSpeaking
          ? `${activeCallerName} speaking`
          : stage === 'closing'
            ? 'Wrapping up call…'
            : 'Tap mic or reply below';

  return (
    <AnimatePresence>
      {open ? (
        <motion.div
          key="live-demo-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16, ease: YAADSE_EASE }}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#141413]/45 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="live-demo-title"
          onClick={(event) => {
            if (event.target === event.currentTarget) handleClose();
          }}
        >
          <motion.div
            key="live-demo-dialog"
            initial={{ opacity: 0, scale: 0.96, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 8 }}
            transition={{ duration: 0.18, ease: YAADSE_EASE }}
            className="w-full max-w-[520px] rounded-2xl bg-[#F3F1EB] border border-[#141413]/10 shadow-[0_20px_56px_rgba(20,20,19,0.22)] max-h-[90vh] flex flex-col overflow-hidden"
          >
            {/* Header */}
            <div className="px-5 py-3.5 border-b border-[#141413]/8 flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <span
                  className={`w-7 h-7 rounded-md bg-gradient-to-br from-[#FF7850] to-[#FFAA55] text-white inline-flex items-center justify-center shrink-0 ${
                    phase === 'active' && isSpeaking ? 'call-ring-pulse' : ''
                  }`}
                >
                  <HugeiconsIcon icon={Call02Icon} size={14} strokeWidth={1.9} aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <h2
                    id="live-demo-title"
                    className="text-[15.5px] font-medium text-[#141413] leading-tight truncate"
                  >
                    {phase === 'setup'
                      ? 'Test a live reminder call'
                      : phase === 'summary'
                        ? 'Family update after call'
                        : `${activeCallerName} calling ${elderDisplay}`}
                  </h2>
                  <p className="text-[11.5px] text-[#5E5B54] leading-tight truncate tabular-nums">
                    {phase === 'setup'
                      ? 'Hear real voice & test a two-way check-in right in your browser'
                      : phase === 'ringing'
                        ? `${language} · ${medicineName.trim() || 'Amlodipine 5 mg'}`
                        : phase === 'summary' && summary
                          ? `${summary.language} · ${formatCallTimer(summary.durationSec)}`
                          : `${language} · ${formatCallTimer(elapsedSec)} · ${
                              liveOutcome === 'taken'
                                ? 'Dose taken'
                                : liveOutcome === 'pending'
                                  ? 'Dose pending'
                                  : liveOutcome === 'paused'
                                    ? 'Paused'
                                    : 'Checking dose'
                            }${
                              liveTriage === 'urgent'
                                ? ' · Urgent'
                                : liveTriage === 'follow-up'
                                  ? ' · Follow-up'
                                  : ''
                            }`}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {phase === 'active' ? (
                  <button
                    type="button"
                    onClick={handleToggleMute}
                    aria-label={muted ? 'Unmute audio' : 'Mute audio'}
                    title={muted ? 'Unmute' : 'Mute'}
                    className={`w-8 h-8 rounded-full inline-flex items-center justify-center transition-colors cursor-pointer ${
                      muted
                        ? 'bg-[#141413] text-[#F3F1EB]'
                        : 'text-[#5E5B54] hover:text-[#141413] hover:bg-[#E6E3DA]'
                    }`}
                  >
                    <HugeiconsIcon
                      icon={muted ? VolumeOffIcon : VolumeHighIcon}
                      size={15}
                      strokeWidth={1.8}
                      aria-hidden="true"
                    />
                  </button>
                ) : null}

                {phase === 'ringing' || phase === 'active' ? (
                  <button
                    type="button"
                    onClick={handleResetToSetup}
                    className="h-8 px-2.5 rounded-full text-[12px] font-medium text-[#5E5B54] hover:text-[#141413] hover:bg-[#E6E3DA] transition-colors cursor-pointer whitespace-nowrap"
                  >
                    Setup
                  </button>
                ) : null}

                <button
                  type="button"
                  onClick={handleClose}
                  aria-label="Close live call demo"
                  className="w-8 h-8 rounded-full text-[#141413] inline-flex items-center justify-center hover:bg-[#E6E3DA] transition-colors cursor-pointer shrink-0"
                >
                  <HugeiconsIcon icon={Cancel01Icon} size={16} strokeWidth={1.8} aria-hidden="true" />
                </button>
              </div>
            </div>

            {/* PHASE 1: SETUP */}
            {phase === 'setup' ? (
              <div className="p-5 overflow-y-auto space-y-3.5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="demo-elder-name"
                      className="block text-[12px] font-medium text-[#141413] mb-1"
                    >
                      Parent’s name
                    </label>
                    <input
                      id="demo-elder-name"
                      type="text"
                      value={elderName}
                      onChange={(e) => setElderName(e.target.value)}
                      placeholder="Amma"
                      className="yaadse-input w-full h-10 rounded-lg border border-[#141413]/14 bg-white px-3 text-[14px] text-[#141413]"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="demo-language"
                      className="block text-[12px] font-medium text-[#141413] mb-1"
                    >
                      Language
                    </label>
                    <select
                      id="demo-language"
                      value={language}
                      onChange={(e) => setLanguage(e.target.value)}
                      className="yaadse-input w-full h-10 rounded-lg border border-[#141413]/14 bg-white px-2.5 text-[14px] text-[#141413]"
                    >
                      {SUPPORTED_LANGUAGE_NAMES.map((lang) => (
                        <option key={lang} value={lang}>
                          {lang}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="demo-medicine"
                      className="block text-[12px] font-medium text-[#141413] mb-1"
                    >
                      Medicine
                    </label>
                    <input
                      id="demo-medicine"
                      type="text"
                      value={medicineName}
                      onChange={(e) => setMedicineName(e.target.value)}
                      placeholder="Amlodipine 5 mg"
                      className="yaadse-input w-full h-10 rounded-lg border border-[#141413]/14 bg-white px-3 text-[14px] text-[#141413]"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="demo-note"
                      className="block text-[12px] font-medium text-[#141413] mb-1"
                    >
                      Meal note
                    </label>
                    <input
                      id="demo-note"
                      type="text"
                      value={medicineNote}
                      onChange={(e) => setMedicineNote(e.target.value)}
                      placeholder="After breakfast"
                      className="yaadse-input w-full h-10 rounded-lg border border-[#141413]/14 bg-white px-3 text-[14px] text-[#141413]"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {MEAL_NOTE_PRESETS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setMedicineNote(preset)}
                      className={`px-2.5 py-1 rounded-md text-[11.5px] transition-colors cursor-pointer ${
                        medicineNote.trim().toLowerCase() === preset.toLowerCase()
                          ? 'bg-[#141413] text-[#F3F1EB] font-medium'
                          : 'bg-[#E6E3DA] text-[#4C4942] hover:bg-[#DDD9CE]'
                      }`}
                    >
                      {preset}
                    </button>
                  ))}
                </div>

                <div>
                  <label
                    htmlFor="demo-voice"
                    className="block text-[12px] font-medium text-[#141413] mb-1"
                  >
                    Caller voice
                  </label>
                  <div className="flex items-center gap-2">
                    <select
                      id="demo-voice"
                      value={speaker}
                      onChange={(e) => handleSpeakerChange(e.target.value)}
                      className="yaadse-input flex-1 min-w-0 h-10 rounded-lg border border-[#141413]/14 bg-white px-2.5 text-[13.5px] text-[#141413]"
                    >
                      {BULBUL_V4_VOICES.map((voice) => (
                        <option key={voice.id} value={voice.id}>
                          {voice.label} ({voice.gender === 'female' ? 'Female' : 'Male'}) ·{' '}
                          {voice.hint.replace(/^(Female|Male)\s*·\s*/i, '')}
                        </option>
                      ))}
                    </select>
                    <VoicePreviewButton
                      compact
                      language={language}
                      speaker={speaker}
                      label="Sample"
                      text={buildReminderPreviewText({
                        elderName: elderDisplay,
                        medicineName: medicineName.trim() || 'Amlodipine 5 mg',
                        note: medicineNote.trim(),
                        language,
                      })}
                    />
                  </div>
                </div>

                <button
                  type="button"
                  onClick={startDemoCall}
                  className="yaadse-btn-dark w-full min-h-[42px] rounded-full text-[13.5px] font-medium inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <HugeiconsIcon icon={Call02Icon} size={15} strokeWidth={2} aria-hidden="true" />
                  <span>Start demo call</span>
                </button>
              </div>
            ) : phase === 'ringing' ? (
              /* PHASE 2: INCOMING CALL CARD */
              <div className="p-5 sm:p-6 flex flex-col items-center text-center gap-5">
                <div className="yaadse-card rounded-2xl w-full p-6 flex flex-col items-center">
                  <div className="relative flex items-center justify-center my-3">
                    <span
                      aria-hidden="true"
                      className="call-ring-pulse absolute w-22 h-22 rounded-full border border-[#FF7850]/35"
                    />
                    <div className="w-18 h-18 rounded-full bg-gradient-to-br from-[#FF7850] to-[#FFAA55] text-white inline-flex items-center justify-center text-[24px] font-medium shadow-[0_10px_24px_rgba(255,120,80,0.32)]">
                      {activeCallerName.charAt(0)}
                    </div>
                  </div>

                  <p className="text-[12px] font-medium text-[#5E5B54] mt-1">
                    Incoming reminder call
                  </p>
                  <h3 className="mt-1 text-[22px] font-normal tracking-[-0.02em] text-[#141413]">
                    YaadSe · {activeCallerName}
                  </h3>
                  <p className="mt-1 text-[13px] text-[#5E5B54]">
                    {medicineName.trim() || 'Amlodipine 5 mg'}
                    {medicineNote.trim() ? ` · ${medicineNote.trim()}` : ''}
                  </p>
                </div>

                <div className="w-full flex items-center gap-3">
                  <button
                    type="button"
                    onClick={handleClose}
                    className="yaadse-btn-soft flex-1 h-11 px-4 rounded-full text-[13px] font-medium text-[#8F2D14] inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <HugeiconsIcon icon={CallEnd01Icon} size={16} strokeWidth={2} aria-hidden="true" />
                    <span>Decline</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => void connectCallNow()}
                    className="call-ring-pulse flex-1 h-11 px-4 rounded-full bg-[#2E8B57] hover:bg-[#27784B] text-white text-[13px] font-medium inline-flex items-center justify-center gap-1.5 shadow-md transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <HugeiconsIcon icon={Call02Icon} size={16} strokeWidth={2} aria-hidden="true" />
                    <span>Answer call</span>
                  </button>
                </div>
              </div>
            ) : phase === 'active' ? (
              /* PHASE 3: CLEAN, SNAPPY ACTIVE CALL CONVERSATION CARD */
              <div className="p-4 sm:p-5 flex-1 min-h-0 flex flex-col gap-3">
                {/* Conversation Card with integrated voice bar */}
                <div className="yaadse-card rounded-2xl overflow-hidden bg-white flex flex-col">
                  {/* Slim Voice Activity Bar */}
                  <div className="px-3.5 py-2 bg-[#FAF9F5] border-b border-[#141413]/8 flex items-center justify-between gap-2.5">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className={`w-2 h-2 rounded-full shrink-0 ${
                          isListening
                            ? 'bg-[#2E8B57]'
                            : isSpeaking
                              ? 'bg-[#FF7850]'
                              : isThinking || isTranscribing
                                ? 'bg-[#FFAA55]'
                                : 'bg-[#2F6F4E]'
                        }`}
                        aria-hidden="true"
                      />
                      <span className="text-[12px] font-medium text-[#141413] truncate">
                        {voiceStripText}
                      </span>
                    </div>

                    <div aria-hidden="true" className="flex items-center gap-[2.5px] h-4 shrink-0">
                      {bars.slice(0, 8).map((val, idx) => (
                        <span
                          key={idx}
                          style={{
                            transform: `scaleY(${isSpeaking || isListening ? val : 0.24})`,
                          }}
                          className={`w-[2.5px] h-3.5 rounded-full origin-center transition-transform duration-75 ${
                            isListening
                              ? 'bg-[#2E8B57]'
                              : isSpeaking
                                ? 'bg-[#FF7850]'
                                : 'bg-[#141413]/18'
                          }`}
                        />
                      ))}
                    </div>
                  </div>

                  {/* Transcript Feed */}
                  <div
                    ref={transcriptScrollRef}
                    aria-live="polite"
                    className="p-3.5 h-[260px] overflow-y-auto flex flex-col gap-2.5"
                  >
                    {transcript.map((line) => {
                      const isCaller = line.speaker === 'yaadse';
                      return (
                        <div
                          key={line.id}
                          className={`bubble-enter flex flex-col max-w-[88%] ${
                            isCaller ? 'self-start items-start' : 'self-end items-end ml-auto'
                          }`}
                        >
                          <div
                            className={`px-3.5 py-2 rounded-2xl text-[13px] leading-snug ${
                              isCaller
                                ? 'bg-[#F3F1EB] text-[#141413] rounded-tl-sm'
                                : 'bg-[#141413] text-[#F3F1EB] rounded-tr-sm'
                            }`}
                          >
                            <p>{line.text}</p>
                            {isCaller && line.englishGloss && language !== 'English' ? (
                              <p className="mt-1 text-[11px] text-[#5E5B54] leading-snug">
                                {line.englishGloss}
                              </p>
                            ) : null}
                          </div>
                          <span className="text-[10px] text-[#5E5B54] mt-0.5 px-1 tabular-nums">
                            {isCaller ? activeCallerName : elderDisplay} · {line.timeLabel}
                          </span>
                        </div>
                      );
                    })}

                    {isThinking || isTranscribing ? (
                      <div className="bubble-enter self-start flex items-center gap-1.5 px-3.5 py-2.5 rounded-2xl rounded-tl-sm bg-[#F3F1EB]">
                        <span className="w-1.5 h-1.5 rounded-full bg-[#FF7850] animate-bounce [animation-delay:0ms]" />
                        <span className="w-1.5 h-1.5 rounded-full bg-[#FF7850] animate-bounce [animation-delay:120ms]" />
                        <span className="w-1.5 h-1.5 rounded-full bg-[#FF7850] animate-bounce [animation-delay:240ms]" />
                      </div>
                    ) : null}

                    {interimText ? (
                      <div className="flex flex-col items-end max-w-[88%] ml-auto">
                        <div className="px-3 py-1.5 rounded-2xl rounded-tr-sm bg-[#E6F4EC] text-[#155233] border border-[#B2DEC5] text-[12.5px]">
                          “{interimText}”
                        </div>
                      </div>
                    ) : null}
                  </div>
                </div>

                {/* Reply Controls */}
                {stage !== 'closing' ? (
                  <div className="space-y-2 shrink-0">
                    {micError ? (
                      <p role="alert" className="text-[12px] text-[#8F2D14]">
                        {micError}
                      </p>
                    ) : null}

                    {liveIssueNote ? (
                      <p className="text-[11.5px] text-[#5E5B54] truncate">
                        Note logged: {liveIssueNote}
                      </p>
                    ) : null}

                    <div className="flex flex-wrap gap-1.5">
                      {suggestedReplies.map((reply) => (
                        <button
                          key={reply.id}
                          type="button"
                          disabled={isThinking || isTranscribing}
                          onClick={() => void handleParentReply(reply.spokenText, 'quick')}
                          className="yaadse-btn-soft h-8 px-3 rounded-full text-[12px] font-medium cursor-pointer disabled:opacity-50"
                        >
                          {reply.label}
                        </button>
                      ))}
                    </div>

                    <form onSubmit={handleReplySubmit} className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={toggleMicListening}
                        disabled={isTranscribing}
                        aria-label={isListening ? 'Stop and send voice' : 'Speak reply'}
                        title={isListening ? 'Stop & send voice' : 'Speak reply'}
                        className={`h-10 px-3 rounded-full text-[12.5px] font-medium inline-flex items-center gap-1.5 shrink-0 cursor-pointer transition-colors disabled:opacity-45 ${
                          isListening
                            ? 'bg-[#2E8B57] text-white call-ring-pulse'
                            : 'yaadse-btn-soft text-[#141413]'
                        }`}
                      >
                        <HugeiconsIcon
                          icon={
                            isListening
                              ? micMode === 'recorder'
                                ? StopIcon
                                : MicOff01Icon
                              : Mic01Icon
                          }
                          size={15}
                          strokeWidth={1.9}
                          aria-hidden="true"
                        />
                        <span>{isListening ? (micMode === 'recorder' ? 'Send' : 'Stop') : 'Speak'}</span>
                      </button>

                      <input
                        type="text"
                        value={draftReply}
                        onChange={(e) => setDraftReply(e.target.value)}
                        placeholder={
                          language === 'Hindi'
                            ? 'Type reply (e.g. haan le li)'
                            : `Type what ${elderDisplay} says…`
                        }
                        className="yaadse-input flex-1 min-w-0 h-10 rounded-full border border-[#141413]/14 bg-white px-3.5 text-[13.5px] text-[#141413] placeholder:text-[#8E8A81]"
                      />

                      <button
                        type="submit"
                        disabled={!draftReply.trim() || isThinking}
                        aria-label="Send reply"
                        className="yaadse-btn-dark h-10 px-4 rounded-full text-[12.5px] font-medium inline-flex items-center justify-center gap-1.5 shrink-0 disabled:opacity-40 cursor-pointer"
                      >
                        <HugeiconsIcon icon={SentIcon} size={14} strokeWidth={2} aria-hidden="true" />
                        <span>Send</span>
                      </button>
                    </form>
                  </div>
                ) : null}

                {/* Footer Bar */}
                <div className="pt-2 border-t border-[#141413]/8 flex items-center justify-between gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setAutoListen((prev) => !prev)}
                    aria-pressed={autoListen}
                    className={`h-8 px-3 rounded-full text-[11.5px] font-medium cursor-pointer transition-colors ${
                      autoListen
                        ? 'bg-[#E6F4EC] border border-[#B2DEC5] text-[#155233]'
                        : 'bg-[#E6E3DA] text-[#5E5B54] hover:bg-[#DDD9CE]'
                    }`}
                  >
                    Auto-mic: {autoListen ? 'On' : 'Off'}
                  </button>

                  <button
                    type="button"
                    onClick={() => void finishCall()}
                    className="h-9 px-4 rounded-full bg-[#D93829] hover:bg-[#C32F21] text-white text-[12.5px] font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                  >
                    <HugeiconsIcon icon={CallEnd01Icon} size={14} strokeWidth={2} aria-hidden="true" />
                    <span>End call</span>
                  </button>
                </div>
              </div>
            ) : summary ? (
              /* PHASE 4: POST-CALL SUMMARY */
              <div className="p-5 overflow-y-auto space-y-3.5">
                <div className="yaadse-card rounded-2xl p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-[12px] text-[#5E5B54] tabular-nums">
                        {summary.language} · {formatCallTimer(summary.durationSec)} ·{' '}
                        {summary.triage === 'urgent'
                          ? 'Urgent alert'
                          : summary.triage === 'follow-up'
                            ? 'Follow up'
                            : 'All good'}
                      </p>
                      <h3 className="mt-1 text-[19px] leading-snug tracking-[-0.02em] font-normal text-[#141413]">
                        {summary.headline}
                      </h3>
                    </div>

                    <HugeiconsIcon
                      icon={CheckmarkCircle02Icon}
                      size={20}
                      strokeWidth={1.8}
                      aria-hidden="true"
                      className={`shrink-0 mt-0.5 ${
                        summary.triage === 'urgent'
                          ? 'text-[#B4342D]'
                          : summary.triage === 'follow-up'
                            ? 'text-[#B57B1B]'
                            : 'text-[#2F6F4E]'
                      }`}
                    />
                  </div>

                  <p className="mt-2 text-[13px] leading-relaxed text-[#5E5B54]">{summary.detail}</p>

                  {summary.mood || summary.food || summary.problem ? (
                    <div className="mt-3 pt-3 border-t border-[#141413]/8 grid grid-cols-1 gap-1 text-[12px] text-[#4C4942]">
                      {summary.food ? (
                        <p>
                          <span className="font-medium text-[#141413]">Food:</span> {summary.food}
                        </p>
                      ) : null}
                      {summary.mood ? (
                        <p>
                          <span className="font-medium text-[#141413]">Mood:</span> {summary.mood}
                        </p>
                      ) : null}
                      {summary.problem ? (
                        <p>
                          <span className="font-medium text-[#141413]">Note:</span>{' '}
                          {summary.problem}
                        </p>
                      ) : null}
                    </div>
                  ) : null}

                  <div
                    className={`mt-3.5 rounded-xl border px-3 py-2 text-[12.5px] ${
                      summary.triage === 'urgent'
                        ? 'border-[#B4342D]/22 bg-[#FDF2F0] text-[#7D1F1A]'
                        : summary.triage === 'follow-up'
                          ? 'border-[#B57B1B]/25 bg-[#FBF4E4] text-[#6E4A0D]'
                          : 'border-[#2F6F4E]/20 bg-[#ECF6F0] text-[#1A4B31]'
                    }`}
                  >
                    <span className="font-medium">Next step:</span> {summary.actionPrompt}
                  </div>
                </div>

                {transcript.length > 0 ? (
                  <details className="yaadse-card rounded-2xl px-4 py-3 text-[12.5px]">
                    <summary className="cursor-pointer font-medium text-[#141413] select-none">
                      Call transcript ({transcript.length} turns)
                    </summary>
                    <div className="mt-2.5 pt-2.5 border-t border-[#141413]/8 space-y-2 max-h-40 overflow-y-auto">
                      {transcript.map((line) => (
                        <p key={line.id} className="leading-relaxed text-[#5E5B54]">
                          <span className="font-medium text-[#141413]">
                            {line.speaker === 'yaadse' ? activeCallerName : summary.elderName}:
                          </span>{' '}
                          {line.text}
                        </p>
                      ))}
                    </div>
                  </details>
                ) : null}

                <div className="flex flex-col sm:flex-row gap-2">
                  <button
                    type="button"
                    onClick={startDemoCall}
                    className="yaadse-btn-soft flex-1 h-10 px-4 rounded-full text-[13px] font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <HugeiconsIcon icon={RefreshIcon} size={14} strokeWidth={1.9} aria-hidden="true" />
                    <span>Call again</span>
                  </button>
                  <Link
                    to={isAuthenticated ? '/dashboard' : '/signup'}
                    onClick={handleClose}
                    className="yaadse-btn-dark flex-1 h-10 px-4 rounded-full text-[13px] font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <HugeiconsIcon icon={Call02Icon} size={14} strokeWidth={2} aria-hidden="true" />
                    <span>{isAuthenticated ? 'Open dashboard' : 'Get started'}</span>
                  </Link>
                </div>
              </div>
            ) : null}
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
