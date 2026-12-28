import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { HugeiconsIcon } from '@hugeicons/react';
import {
  Call02Icon,
  CallEnd01Icon,
  Cancel01Icon,
  CheckmarkCircle02Icon,
  Loading03Icon,
  Menu01Icon,
  Mic01Icon,
  MicOff01Icon,
  RefreshIcon,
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

const DEFAULT_BARS = [0.2, 0.36, 0.54, 0.42, 0.7, 0.52, 0.82, 0.56, 0.68, 0.4, 0.54, 0.34, 0.22];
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

function getCurrentClockLabel(): string {
  try {
    return new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false });
  } catch {
    return '08:00';
  }
}

export function LiveDemoModal({ open, onClose }: LiveDemoModalProps) {
  const { isAuthenticated } = useAuth();
  const [phase, setPhase] = useState<DemoCallPhase>('ringing');
  const [stage, setStage] = useState<DemoStage>('medicine');
  const [elderName, setElderName] = useState('Amma');
  const [medicineName, setMedicineName] = useState('Amlodipine 5 mg');
  const [medicineNote, setMedicineNote] = useState('After breakfast');
  const [language, setLanguage] = useState('Hindi');
  const [speaker, setSpeaker] = useState<string>(() => getSavedTtsSpeaker());

  const [customizeOpen, setCustomizeOpen] = useState(false);
  const [autoListen, setAutoListen] = useState(false);
  const [muted, setMuted] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isThinking, setIsThinking] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [micMode, setMicMode] = useState<'none' | 'speech' | 'recorder'>('none');
  const [showTranscriptDrawer, setShowTranscriptDrawer] = useState(false);
  const [bars, setBars] = useState<number[]>(DEFAULT_BARS);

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
  const [phoneClock, setPhoneClock] = useState(() => getCurrentClockLabel());

  const doseOutcomeRef = useRef<DemoDoseOutcome>('unclear');
  const triageRef = useRef<DemoTriage>('normal');
  const issueNoteRef = useRef<string | null>(null);
  const elapsedRef = useRef(0);
  const mutedRef = useRef(false);
  const autoListenRef = useRef(false);
  const phaseRef = useRef<DemoCallPhase>('ringing');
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
  const transcriptBoxRef = useRef<HTMLDivElement>(null);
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
    setBars(DEFAULT_BARS);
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

    const scheduleDualTone = (startOffset: number, duration: number) => {
      const startAt = ctx.currentTime + startOffset;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, startAt);
      gain.gain.exponentialRampToValueAtTime(0.075, startAt + 0.02);
      gain.gain.setValueAtTime(0.075, startAt + duration - 0.02);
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
    scheduleDualTone(0.56, 0.36);
  }, [ensureAudioContext]);

  const playSoftChime = useCallback(
    (kind: 'connect' | 'end') => {
      if (mutedRef.current) return;
      const ctx = ensureAudioContext();
      if (!ctx) return;
      const freqs = kind === 'connect' ? [523.25, 659.25] : [440, 349.23];
      freqs.forEach((freq, idx) => {
        const startAt = ctx.currentTime + idx * 0.09;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, startAt);
        gain.gain.setValueAtTime(0.0001, startAt);
        gain.gain.exponentialRampToValueAtTime(0.055, startAt + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.0001, startAt + 0.22);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(startAt);
        osc.stop(startAt + 0.25);
      });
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
        DEFAULT_BARS.map((base, idx) => {
          const wave = Math.abs(Math.sin(frame * 0.14 + idx * 0.72));
          return Math.min(1, Math.max(0.16, base * 0.45 + wave * 0.68));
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
        utter.rate = 0.96;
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
      if (mutedRef.current || sessionTokenRef.current !== token) return;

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
          audioElRef.current = audio;

          const ctx = ensureAudioContext();
          let analyser: AnalyserNode | null = null;
          let dataArray: Uint8Array<ArrayBuffer> | null = null;
          if (ctx) {
            try {
              const source = ctx.createMediaElementSource(audio);
              analyser = ctx.createAnalyser();
              analyser.fftSize = 64;
              dataArray = new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount));
              source.connect(analyser);
              analyser.connect(ctx.destination);
            } catch {
              analyser = null;
            }
          }

          const animateAudio = () => {
            if (sessionTokenRef.current !== token || audio.paused) return;
            if (analyser && dataArray) {
              analyser.getByteFrequencyData(dataArray);
              const next = DEFAULT_BARS.map((_, idx) => {
                const bucket = dataArray![Math.min(dataArray!.length - 1, idx + 1)] || 0;
                return Math.min(1, Math.max(0.16, bucket / 185));
              });
              setBars(next);
            }
            rafRef.current = window.requestAnimationFrame(animateAudio);
          };

          audio.onplay = () => {
            if (sessionTokenRef.current !== token) return;
            setIsSpeaking(true);
            if (analyser) {
              rafRef.current = window.requestAnimationFrame(animateAudio);
            } else {
              startSyntheticWave();
            }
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
        }, 250);
      }
    },
    [ensureAudioContext, speakWithBrowserFallback, startSyntheticWave, stopWaveform]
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
    setPhoneClock(getCurrentClockLabel());
    setPhase('ringing');
    setStage('medicine');
    setTranscript([]);
    transcriptRef.current = [];
    setSummary(null);
    setMicError('');
    setElapsedSec(0);
    setShowTranscriptDrawer(false);
    syncLiveTracking({ outcome: 'unclear', triage: 'normal', issueNote: null });
    haptic.medium();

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
    }, 2600);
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
    const token = ++sessionTokenRef.current;
    setPhase('active');
    setStage('medicine');
    setShowTranscriptDrawer(false);
    setElapsedSec(0);
    setTranscript([]);
    transcriptRef.current = [];
    setSummary(null);
    setMicError('');
    syncLiveTracking({ outcome: 'unclear', triage: 'normal', issueNote: null });
    setSuggestedReplies(getQuickRepliesForStage('medicine', language));

    playSoftChime('connect');
    haptic.callConnected();

    setIsThinking(true);
    let greetingRes: DemoTurnApiResponse | null = null;
    if (prefetchedGreetingRef.current) {
      greetingRes = await prefetchedGreetingRef.current;
      prefetchedGreetingRef.current = null;
    } else {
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
    }
    setIsThinking(false);
    if (sessionTokenRef.current !== token) return;

    const greetingText =
      greetingRes?.replyText ||
      getGreetingLine({
        elderName,
        medicineName,
        note: medicineNote,
        language,
        speakerName: getSpeakerDisplayName(speakerRef.current),
        voiceGender: getVoiceGender(speakerRef.current),
      });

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
          }, 500);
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
          }, 450);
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
          }, 450);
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
        }, 450);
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
      setMicError('Microphone permission denied. Tap a quick reply or type below.');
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
      if (next) stopPlayback();
      return next;
    });
  };

  const handleReplayLastLine = () => {
    const lastYaadSe = [...transcript].reverse().find((l) => l.speaker === 'yaadse');
    if (!lastYaadSe || phase !== 'active') return;
    stopPlayback();
    const token = ++sessionTokenRef.current;
    void playAudioOrFallback({
      text: lastYaadSe.text,
      langName: language,
      token,
      allowAutoListenAfter: false,
    });
  };

  const handleClose = useCallback(() => {
    prefetchedGreetingRef.current = null;
    stopAllMedia();
    setCustomizeOpen(false);
    setSummary(null);
    setDraftReply('');
    setMicError('');
    setShowTranscriptDrawer(false);
    onClose();
  }, [onClose, stopAllMedia]);

  const handleReplySubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!draftReply.trim()) return;
    void handleParentReply(draftReply, 'typed');
  };

  // Start ringing immediately whenever modal opens
  useEffect(() => {
    if (open) {
      startDemoCall();
    } else {
      stopAllMedia();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => {
    if (phase !== 'active') return;
    const id = window.setInterval(() => {
      setElapsedSec((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, [phase]);

  useEffect(() => {
    const el = transcriptBoxRef.current;
    if (!el || !showTranscriptDrawer) return;
    el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
  }, [transcript, showTranscriptDrawer]);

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

  const latestTurn = transcript[transcript.length - 1] ?? null;
  const activeCallerName = selectedVoiceOption.label;
  const elderDisplay = elderName.trim() || 'Amma';
  const callStatusLabel = isTranscribing
    ? 'Understanding…'
    : isThinking
      ? 'Connecting…'
      : isListening
        ? micMode === 'recorder'
          ? 'Recording · Tap Mic to send'
          : 'Listening…'
        : isSpeaking
          ? 'Speaking'
          : stage === 'closing'
            ? 'Wrapping up…'
            : autoListen
              ? 'Hands-free active'
              : 'Tap Speak or reply on right';

  return (
    <AnimatePresence>
      {open ? (
        <motion.div
          key="live-demo-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18, ease: YAADSE_EASE }}
          className="fixed inset-0 z-50 flex items-center justify-center p-2.5 sm:p-5 bg-[#141413]/60 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="live-demo-title"
          onClick={(event) => {
            if (event.target === event.currentTarget) handleClose();
          }}
        >
          <motion.div
            key="live-demo-dialog"
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 8 }}
            transition={{ duration: 0.22, ease: YAADSE_EASE }}
            className={`w-full max-h-[94vh] overflow-y-auto ${
              phase === 'summary' ? 'max-w-[500px]' : 'max-w-[850px]'
            }`}
          >
            <h2 id="live-demo-title" className="sr-only">
              YaadSe live phone call demo
            </h2>

            {phase === 'summary' && summary ? (
              <div className="rounded-2xl bg-[#F3F1EB] border border-[#141413]/10 shadow-[0_24px_60px_rgba(20,20,19,0.28)] overflow-hidden">
                <div className="px-5 py-3.5 border-b border-[#141413]/8 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="w-7 h-7 rounded-md bg-gradient-to-br from-[#FF7850] to-[#FFAA55] text-white inline-flex items-center justify-center shrink-0">
                      <HugeiconsIcon icon={Call02Icon} size={14} strokeWidth={1.9} aria-hidden="true" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-[15.5px] font-medium text-[#141413] leading-tight truncate">
                        Family update after call
                      </p>
                      <p className="text-[11.5px] text-[#5E5B54] leading-tight truncate">
                        Sent right after {summary.elderName} hung up
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleClose}
                    aria-label="Close live call demo"
                    className="w-8 h-8 rounded-full text-[#141413] inline-flex items-center justify-center hover:bg-[#E6E3DA] transition-colors cursor-pointer shrink-0"
                  >
                    <HugeiconsIcon icon={Cancel01Icon} size={16} strokeWidth={1.8} aria-hidden="true" />
                  </button>
                </div>

                <div className="p-4 sm:p-5 space-y-4">
                  <div className="yaadse-card rounded-2xl p-4 sm:p-5">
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
                        <h3 className="mt-1 text-[20px] leading-snug tracking-[-0.025em] font-normal text-[#141413]">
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

                    <p className="mt-2.5 text-[13px] leading-relaxed text-[#5E5B54]">
                      {summary.detail}
                    </p>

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
                      className={`mt-4 rounded-xl border px-3.5 py-2.5 text-[12.5px] ${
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
                        View call transcript ({transcript.length} turns)
                      </summary>
                      <div className="mt-3 pt-3 border-t border-[#141413]/8 space-y-2 max-h-44 overflow-y-auto">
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
                      onClick={() => startDemoCall()}
                      className="yaadse-btn-soft flex-1 h-10 px-4 rounded-full text-[13px] font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <HugeiconsIcon icon={RefreshIcon} size={14} strokeWidth={1.9} aria-hidden="true" />
                      <span>Call again</span>
                    </button>
                    <Link
                      to={isAuthenticated ? '/dashboard' : '/signup'}
                      onClick={handleClose}
                      className="yaadse-btn-dark flex-1 h-10 px-4 rounded-full text-[13px] font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <HugeiconsIcon icon={Call02Icon} size={14} strokeWidth={2} aria-hidden="true" />
                      <span>{isAuthenticated ? 'Open dashboard' : 'Get started'}</span>
                    </Link>
                  </div>
                </div>
              </div>
            ) : (
              /* 2-COLUMN CALL THEATER: SMARTPHONE HANDSET + CARE CONSOLE */
              <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
                {/* LEFT: REALISTIC SMARTPHONE HANDSET */}
                <div className="md:col-span-5 flex justify-center">
                  <div className="w-full max-w-[332px] rounded-[42px] bg-[#0B0B0A] p-[9px] border border-[#3B3934] shadow-[0_32px_80px_rgba(8,8,7,0.65)]">
                    <div className="rounded-[34px] bg-gradient-to-b from-[#171614] via-[#121110] to-[#0D0D0C] text-[#F3F1EB] overflow-hidden flex flex-col min-h-[540px] justify-between relative">
                      {/* Ambient warm glow */}
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute -top-20 left-1/2 -translate-x-1/2 w-64 h-64 rounded-full bg-[#FF7850]/12 blur-3xl"
                      />

                      {/* Realistic Phone Status Bar & Dynamic Island */}
                      <div className="relative z-10 px-6 pt-3.5 pb-1.5 flex items-center justify-between text-[11px] text-[#E6E3DB]">
                        <span className="font-medium tabular-nums">{phoneClock}</span>
                        <div
                          aria-hidden="true"
                          className="w-[74px] h-[18px] rounded-full bg-black border border-white/10 flex items-center justify-end pr-2"
                        >
                          <span className="w-2 h-2 rounded-full bg-[#1C2A3A] ring-1 ring-white/10" />
                        </div>
                        <div className="flex items-center gap-1.5 text-[#D7D4CC]">
                          {/* Signal Bars SVG */}
                          <svg
                            width="13"
                            height="10"
                            viewBox="0 0 13 10"
                            fill="currentColor"
                            aria-hidden="true"
                          >
                            <rect x="0" y="6" width="2" height="4" rx="0.6" />
                            <rect x="3.5" y="4.5" width="2" height="5.5" rx="0.6" />
                            <rect x="7" y="2.5" width="2" height="7.5" rx="0.6" />
                            <rect x="10.5" y="0.5" width="2" height="9.5" rx="0.6" />
                          </svg>
                          {/* Battery SVG */}
                          <svg
                            width="18"
                            height="10"
                            viewBox="0 0 18 10"
                            fill="none"
                            aria-hidden="true"
                          >
                            <rect
                              x="0.7"
                              y="1"
                              width="14.2"
                              height="8"
                              rx="2"
                              stroke="currentColor"
                              strokeWidth="1.1"
                              opacity="0.75"
                            />
                            <rect x="2.2" y="2.5" width="10.2" height="5" rx="0.8" fill="currentColor" />
                            <rect x="15.8" y="3.5" width="1.4" height="3" rx="0.6" fill="currentColor" opacity="0.65" />
                          </svg>
                        </div>
                      </div>

                      {/* PHONE BODY: RINGING OR ACTIVE */}
                      {phase === 'ringing' ? (
                        <div className="relative z-10 px-6 pt-8 pb-6 flex-1 flex flex-col items-center justify-between text-center">
                          <div>
                            <p className="text-[12px] text-[#A8A49B]">Incoming call</p>
                            <h3 className="mt-1.5 text-[27px] font-normal tracking-[-0.025em] text-[#F3F1EB]">
                              YaadSe · {activeCallerName}
                            </h3>
                            <p className="mt-1 text-[12.5px] text-[#9B978E] tabular-nums">
                              +91 80 4812 9400 · {language}
                            </p>
                          </div>

                          <div className="relative flex items-center justify-center my-6">
                            <span
                              aria-hidden="true"
                              className="call-ring-pulse absolute w-32 h-32 rounded-full border border-[#FF7850]/35"
                            />
                            <span
                              aria-hidden="true"
                              className="call-ring-pulse absolute w-40 h-40 rounded-full border border-[#FF7850]/15"
                            />
                            <div className="w-24 h-24 rounded-full bg-gradient-to-br from-[#FF7850] to-[#FFAA55] text-white inline-flex items-center justify-center text-[32px] font-medium shadow-[0_14px_38px_rgba(255,120,80,0.4)]">
                              {activeCallerName.charAt(0)}
                            </div>
                          </div>

                          <div className="w-full max-w-[230px] pb-2">
                            <div className="flex items-center justify-between">
                              <div className="flex flex-col items-center gap-2">
                                <button
                                  type="button"
                                  onClick={handleClose}
                                  aria-label="Decline call"
                                  className="w-[62px] h-[62px] rounded-full bg-[#D93829] hover:bg-[#C32F21] text-white inline-flex items-center justify-center shadow-lg transition-transform active:scale-95 cursor-pointer"
                                >
                                  <HugeiconsIcon
                                    icon={CallEnd01Icon}
                                    size={24}
                                    strokeWidth={2}
                                    aria-hidden="true"
                                  />
                                </button>
                                <span className="text-[11.5px] text-[#A8A49B]">Decline</span>
                              </div>

                              <div className="flex flex-col items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => void connectCallNow()}
                                  aria-label="Answer incoming call"
                                  className="call-ring-pulse w-[62px] h-[62px] rounded-full bg-[#2E8B57] hover:bg-[#27784B] text-white inline-flex items-center justify-center shadow-lg transition-transform active:scale-95 cursor-pointer"
                                >
                                  <HugeiconsIcon
                                    icon={Call02Icon}
                                    size={24}
                                    strokeWidth={2}
                                    aria-hidden="true"
                                  />
                                </button>
                                <span className="text-[11.5px] text-[#F3F1EB] font-medium">
                                  Answer
                                </span>
                              </div>
                            </div>
                          </div>
                        </div>
                      ) : (
                        <div className="relative z-10 px-5 pt-3 pb-4 flex-1 flex flex-col justify-between">
                          {/* Caller Identity + Live Call Timer */}
                          <div className="text-center">
                            <p className="text-[11.5px] text-[#9B978E] tabular-nums">
                              {formatCallTimer(elapsedSec)} · {language}
                            </p>
                            <h3 className="mt-0.5 text-[22px] font-normal tracking-[-0.02em] text-[#F3F1EB]">
                              YaadSe · {activeCallerName}
                            </h3>
                            <p
                              className={`mt-0.5 text-[11.5px] ${
                                isListening
                                  ? 'text-[#63D095]'
                                  : isSpeaking
                                    ? 'text-[#FF9D72]'
                                    : 'text-[#A8A49B]'
                              }`}
                            >
                              {callStatusLabel}
                            </p>
                          </div>

                          {/* Center: Voice Aura + Live Caption OR Full Transcript Sheet */}
                          {showTranscriptDrawer ? (
                            <div className="my-2.5 rounded-2xl bg-white/[0.06] border border-white/10 p-3 flex flex-col h-[196px]">
                              <div className="flex items-center justify-between pb-2 border-b border-white/10 mb-2">
                                <span className="text-[11.5px] font-medium text-[#D7D4CC]">
                                  Call log
                                </span>
                                <button
                                  type="button"
                                  onClick={() => setShowTranscriptDrawer(false)}
                                  className="text-[11px] text-[#9B978E] hover:text-white cursor-pointer"
                                >
                                  Back to audio
                                </button>
                              </div>
                              <div
                                ref={transcriptBoxRef}
                                className="overflow-y-auto space-y-2.5 pr-1 text-[12px] leading-relaxed"
                              >
                                {transcript.map((line) => (
                                  <div key={line.id}>
                                    <p className="text-[10px] text-[#9B978E] tabular-nums">
                                      {line.speaker === 'yaadse' ? activeCallerName : elderDisplay} ·{' '}
                                      {line.timeLabel}
                                    </p>
                                    <p
                                      className={
                                        line.speaker === 'yaadse'
                                          ? 'text-[#F3F1EB]'
                                          : 'text-[#89DFB1]'
                                      }
                                    >
                                      {line.text}
                                    </p>
                                  </div>
                                ))}
                              </div>
                            </div>
                          ) : (
                            <div className="my-2.5 flex flex-col items-center">
                              <div className="relative flex items-center justify-center my-1.5">
                                <span
                                  aria-hidden="true"
                                  className={`absolute w-24 h-24 rounded-full transition-opacity duration-200 ${
                                    isSpeaking
                                      ? 'bg-[#FF7850]/20 opacity-100 scale-110'
                                      : isListening
                                        ? 'bg-[#2E8B57]/25 opacity-100 scale-110'
                                        : 'opacity-0'
                                  }`}
                                />
                                <div
                                  className={`w-[68px] h-[68px] rounded-full inline-flex items-center justify-center text-[24px] font-medium transition-colors duration-200 ${
                                    isListening
                                      ? 'bg-[#2E8B57] text-white'
                                      : 'bg-gradient-to-br from-[#FF7850] to-[#FFAA55] text-white'
                                  }`}
                                >
                                  {isThinking || isTranscribing ? (
                                    <HugeiconsIcon
                                      icon={Loading03Icon}
                                      size={22}
                                      strokeWidth={2}
                                      className="animate-spin"
                                      aria-hidden="true"
                                    />
                                  ) : (
                                    activeCallerName.charAt(0)
                                  )}
                                </div>
                              </div>

                              <div
                                aria-hidden="true"
                                className="flex items-center justify-center gap-[3px] h-5 mt-1 mb-2.5"
                              >
                                {bars.map((val, idx) => (
                                  <span
                                    key={idx}
                                    style={{
                                      transform: `scaleY(${isSpeaking || isListening ? val : 0.16})`,
                                    }}
                                    className={`w-[2.5px] h-5 rounded-full origin-center transition-transform duration-100 ${
                                      isListening ? 'bg-[#63D095]' : 'bg-[#FF8C66]'
                                    }`}
                                  />
                                ))}
                              </div>

                              <div
                                aria-live="polite"
                                className="w-full rounded-2xl bg-white/[0.06] border border-white/8 px-3.5 py-2.5 min-h-[78px] flex flex-col justify-center text-center"
                              >
                                {interimText ? (
                                  <p className="text-[12.5px] text-[#89DFB1] leading-relaxed">
                                    “{interimText}”
                                  </p>
                                ) : latestTurn ? (
                                  <>
                                    <p className="text-[12.5px] text-[#F3F1EB] leading-relaxed">
                                      {latestTurn.text}
                                    </p>
                                    {latestTurn.englishGloss && language !== 'English' ? (
                                      <p className="mt-1 text-[10.5px] text-[#9B978E] leading-snug">
                                        {latestTurn.englishGloss}
                                      </p>
                                    ) : null}
                                  </>
                                ) : (
                                  <p className="text-[12px] text-[#9B978E]">Connecting voice…</p>
                                )}
                              </div>
                            </div>
                          )}

                          {/* 2x3 Phone Control Grid */}
                          <div className="space-y-3.5">
                            <div className="grid grid-cols-3 gap-y-2.5 gap-x-2 max-w-[244px] mx-auto text-center">
                              <button
                                type="button"
                                onClick={handleToggleMute}
                                aria-label={muted ? 'Unmute audio' : 'Mute audio'}
                                className="flex flex-col items-center gap-1 cursor-pointer group"
                              >
                                <span
                                  className={`w-11 h-11 rounded-full inline-flex items-center justify-center transition-colors ${
                                    muted
                                      ? 'bg-[#F3F1EB] text-[#141413]'
                                      : 'bg-white/10 text-[#F3F1EB] group-hover:bg-white/16'
                                  }`}
                                >
                                  <HugeiconsIcon
                                    icon={muted ? VolumeOffIcon : VolumeHighIcon}
                                    size={17}
                                    strokeWidth={1.8}
                                    aria-hidden="true"
                                  />
                                </span>
                                <span className="text-[10.5px] text-[#A8A49B]">
                                  {muted ? 'Muted' : 'Mute'}
                                </span>
                              </button>

                              <button
                                type="button"
                                onClick={toggleMicListening}
                                disabled={stage === 'closing' || isTranscribing}
                                aria-label={isListening ? 'Send voice reply' : 'Speak into mic'}
                                className="flex flex-col items-center gap-1 cursor-pointer group disabled:opacity-45"
                              >
                                <span
                                  className={`w-11 h-11 rounded-full inline-flex items-center justify-center transition-colors ${
                                    isListening
                                      ? 'bg-[#2E8B57] text-white call-ring-pulse'
                                      : 'bg-white/15 text-[#F3F1EB] group-hover:bg-white/22'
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
                                    size={17}
                                    strokeWidth={1.9}
                                    aria-hidden="true"
                                  />
                                </span>
                                <span className="text-[10.5px] text-[#F3F1EB] font-medium">
                                  {isListening
                                    ? micMode === 'recorder'
                                      ? 'Send'
                                      : 'Listening'
                                    : 'Speak'}
                                </span>
                              </button>

                              <button
                                type="button"
                                onClick={() => setShowTranscriptDrawer((prev) => !prev)}
                                aria-label="Toggle call transcript"
                                className="flex flex-col items-center gap-1 cursor-pointer group"
                              >
                                <span
                                  className={`w-11 h-11 rounded-full inline-flex items-center justify-center transition-colors ${
                                    showTranscriptDrawer
                                      ? 'bg-[#F3F1EB] text-[#141413]'
                                      : 'bg-white/10 text-[#F3F1EB] group-hover:bg-white/16'
                                  }`}
                                >
                                  <HugeiconsIcon
                                    icon={Menu01Icon}
                                    size={16}
                                    strokeWidth={1.8}
                                    aria-hidden="true"
                                  />
                                </span>
                                <span className="text-[10.5px] text-[#A8A49B]">Transcript</span>
                              </button>

                              <button
                                type="button"
                                onClick={() => setAutoListen((prev) => !prev)}
                                aria-pressed={autoListen}
                                aria-label="Toggle hands-free auto-listen"
                                className="flex flex-col items-center gap-1 cursor-pointer group"
                              >
                                <span
                                  className={`w-11 h-11 rounded-full inline-flex items-center justify-center text-[11px] font-medium transition-colors ${
                                    autoListen
                                      ? 'bg-[#2E8B57]/30 text-[#89DFB1] ring-1 ring-[#63D095]/50'
                                      : 'bg-white/10 text-[#A8A49B] group-hover:bg-white/16'
                                  }`}
                                >
                                  {autoListen ? 'ON' : 'OFF'}
                                </span>
                                <span className="text-[10.5px] text-[#A8A49B]">Auto-mic</span>
                              </button>

                              <button
                                type="button"
                                onClick={handleReplayLastLine}
                                disabled={!transcript.some((l) => l.speaker === 'yaadse')}
                                aria-label="Replay last spoken line"
                                className="flex flex-col items-center gap-1 cursor-pointer group disabled:opacity-40"
                              >
                                <span className="w-11 h-11 rounded-full bg-white/10 text-[#F3F1EB] group-hover:bg-white/16 inline-flex items-center justify-center transition-colors">
                                  <HugeiconsIcon
                                    icon={VolumeHighIcon}
                                    size={16}
                                    strokeWidth={1.8}
                                    aria-hidden="true"
                                  />
                                </span>
                                <span className="text-[10.5px] text-[#A8A49B]">Replay</span>
                              </button>

                              <button
                                type="button"
                                onClick={() => startDemoCall()}
                                aria-label="Restart call"
                                className="flex flex-col items-center gap-1 cursor-pointer group"
                              >
                                <span className="w-11 h-11 rounded-full bg-white/10 text-[#F3F1EB] group-hover:bg-white/16 inline-flex items-center justify-center transition-colors">
                                  <HugeiconsIcon
                                    icon={RefreshIcon}
                                    size={16}
                                    strokeWidth={1.8}
                                    aria-hidden="true"
                                  />
                                </span>
                                <span className="text-[10.5px] text-[#A8A49B]">Re-ring</span>
                              </button>
                            </div>

                            {/* Red Hang Up Button */}
                            <div className="flex justify-center">
                              <button
                                type="button"
                                onClick={() => void finishCall()}
                                aria-label="End call"
                                className="w-14 h-14 rounded-full bg-[#D93829] hover:bg-[#C32F21] text-white inline-flex items-center justify-center shadow-lg transition-transform active:scale-95 cursor-pointer"
                              >
                                <HugeiconsIcon
                                  icon={CallEnd01Icon}
                                  size={22}
                                  strokeWidth={2}
                                  aria-hidden="true"
                                />
                              </button>
                            </div>
                          </div>
                        </div>
                      )}

                      {/* Home Bar Indicator */}
                      <div className="relative z-10 pb-2 pt-1 flex justify-center">
                        <span
                          aria-hidden="true"
                          className="w-28 h-1 rounded-full bg-white/25"
                        />
                      </div>
                    </div>
                  </div>
                </div>

                {/* RIGHT: CLEAN EDITORIAL CALL CONSOLE & LIVE CARE INSPECTOR */}
                <div className="md:col-span-7">
                  <div className="rounded-2xl bg-[#F3F1EB] border border-[#141413]/10 shadow-[0_24px_60px_rgba(20,20,19,0.28)] overflow-hidden">
                    <div className="px-5 py-3.5 border-b border-[#141413]/8 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-[15px] font-medium text-[#141413] leading-tight">
                          Live call simulator
                        </p>
                        <p className="text-[12px] text-[#5E5B54] truncate">
                          {elderDisplay} · {medicineName.trim() || 'Amlodipine 5 mg'} ·{' '}
                          {medicineNote.trim() || 'Scheduled'} · {language}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={handleClose}
                        aria-label="Close live call demo"
                        className="w-8 h-8 rounded-full text-[#141413] inline-flex items-center justify-center hover:bg-[#E6E3DA] transition-colors cursor-pointer shrink-0"
                      >
                        <HugeiconsIcon
                          icon={Cancel01Icon}
                          size={16}
                          strokeWidth={1.8}
                          aria-hidden="true"
                        />
                      </button>
                    </div>

                    <div className="p-4 sm:p-5 space-y-4">
                      {/* Compact Call Customize Bar */}
                      <div className="yaadse-card rounded-2xl p-3.5">
                        <div className="flex items-center justify-between gap-2">
                          <div className="text-[12.5px] text-[#4C4942] min-w-0 truncate">
                            Voice: <span className="font-medium text-[#141413]">{activeCallerName}</span>{' '}
                            · Language: <span className="font-medium text-[#141413]">{language}</span>
                          </div>
                          <button
                            type="button"
                            onClick={() => setCustomizeOpen((prev) => !prev)}
                            className="text-[12px] font-medium text-[#141413] underline underline-offset-4 hover:opacity-75 cursor-pointer whitespace-nowrap shrink-0"
                          >
                            {customizeOpen ? 'Hide setup' : 'Change reminder & voice'}
                          </button>
                        </div>

                        {customizeOpen ? (
                          <div className="mt-3 pt-3 border-t border-[#141413]/8 space-y-3">
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                              <div>
                                <label
                                  htmlFor="demo-elder-name"
                                  className="block text-[11.5px] font-medium text-[#141413] mb-1"
                                >
                                  Parent’s name
                                </label>
                                <input
                                  id="demo-elder-name"
                                  type="text"
                                  value={elderName}
                                  onChange={(e) => setElderName(e.target.value)}
                                  className="yaadse-input w-full h-9 rounded-xl border border-[#141413]/12 bg-[#FAF9F6] px-3 text-[13px] text-[#141413]"
                                />
                              </div>

                              <div>
                                <label
                                  htmlFor="demo-language"
                                  className="block text-[11.5px] font-medium text-[#141413] mb-1"
                                >
                                  Language
                                </label>
                                <select
                                  id="demo-language"
                                  value={language}
                                  onChange={(e) => setLanguage(e.target.value)}
                                  className="yaadse-input w-full h-9 rounded-xl border border-[#141413]/12 bg-[#FAF9F6] px-3 text-[13px] text-[#141413]"
                                >
                                  {SUPPORTED_LANGUAGE_NAMES.map((lang) => (
                                    <option key={lang} value={lang}>
                                      {lang}
                                    </option>
                                  ))}
                                </select>
                              </div>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                              <div>
                                <label
                                  htmlFor="demo-medicine"
                                  className="block text-[11.5px] font-medium text-[#141413] mb-1"
                                >
                                  Medicine
                                </label>
                                <input
                                  id="demo-medicine"
                                  type="text"
                                  value={medicineName}
                                  onChange={(e) => setMedicineName(e.target.value)}
                                  className="yaadse-input w-full h-9 rounded-xl border border-[#141413]/12 bg-[#FAF9F6] px-3 text-[13px] text-[#141413]"
                                />
                              </div>

                              <div>
                                <label
                                  htmlFor="demo-note"
                                  className="block text-[11.5px] font-medium text-[#141413] mb-1"
                                >
                                  Meal timing
                                </label>
                                <input
                                  id="demo-note"
                                  type="text"
                                  value={medicineNote}
                                  onChange={(e) => setMedicineNote(e.target.value)}
                                  className="yaadse-input w-full h-9 rounded-xl border border-[#141413]/12 bg-[#FAF9F6] px-3 text-[13px] text-[#141413]"
                                />
                              </div>
                            </div>

                            <div className="flex flex-wrap gap-1.5">
                              {MEAL_NOTE_PRESETS.map((preset) => (
                                <button
                                  key={preset}
                                  type="button"
                                  onClick={() => setMedicineNote(preset)}
                                  className={`px-2.5 py-1 rounded-md text-[11px] transition-colors cursor-pointer ${
                                    medicineNote.trim().toLowerCase() === preset.toLowerCase()
                                      ? 'bg-[#141413] text-[#F3F1EB] font-medium'
                                      : 'bg-[#ECE9E0] text-[#4C4942] hover:bg-[#E2DFD4]'
                                  }`}
                                >
                                  {preset}
                                </button>
                              ))}
                            </div>

                            <div className="flex flex-col sm:flex-row sm:items-end gap-2 pt-1">
                              <div className="flex-1 min-w-0">
                                <label
                                  htmlFor="demo-voice"
                                  className="block text-[11.5px] font-medium text-[#141413] mb-1"
                                >
                                  Caller voice
                                </label>
                                <select
                                  id="demo-voice"
                                  value={speaker}
                                  onChange={(e) => handleSpeakerChange(e.target.value)}
                                  className="yaadse-input w-full h-9 rounded-xl border border-[#141413]/12 bg-[#FAF9F6] px-3 text-[12.5px] text-[#141413]"
                                >
                                  {BULBUL_V4_VOICES.map((voice) => (
                                    <option key={voice.id} value={voice.id}>
                                      {voice.label} — {voice.hint}
                                    </option>
                                  ))}
                                </select>
                              </div>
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
                              <button
                                type="button"
                                onClick={() => {
                                  setCustomizeOpen(false);
                                  startDemoCall();
                                }}
                                className="yaadse-btn-dark h-9 px-3.5 rounded-full text-[12px] font-medium cursor-pointer whitespace-nowrap shrink-0"
                              >
                                Apply & re-ring
                              </button>
                            </div>
                          </div>
                        ) : null}
                      </div>

                      {/* Reply Area */}
                      {phase === 'ringing' ? (
                        <div className="yaadse-card rounded-2xl p-4 space-y-2.5">
                          <p className="text-[14px] font-medium text-[#141413]">
                            {elderDisplay}’s phone is ringing
                          </p>
                          <p className="text-[13px] leading-relaxed text-[#5E5B54]">
                            Tap <span className="font-medium text-[#141413]">Answer</span> on the
                            phone screen to pick up. You can speak into your microphone or use
                            natural one-tap replies below once connected.
                          </p>
                        </div>
                      ) : stage === 'closing' ? (
                        <div className="yaadse-card rounded-2xl p-4 text-[13px] text-[#5E5B54]">
                          {activeCallerName} is wrapping up the call and preparing the family summary…
                        </div>
                      ) : (
                        <div className="yaadse-card rounded-2xl p-4 space-y-3">
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-[13.5px] font-medium text-[#141413]">
                              Respond as {elderDisplay}
                            </p>
                            <button
                              type="button"
                              onClick={toggleMicListening}
                              disabled={isTranscribing}
                              className={`h-8 px-3 rounded-full text-[12px] font-medium inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors ${
                                isListening
                                  ? 'bg-[#2E8B57] text-white'
                                  : 'yaadse-btn-soft text-[#141413]'
                              }`}
                            >
                              <HugeiconsIcon
                                icon={isListening ? MicOff01Icon : Mic01Icon}
                                size={13}
                                strokeWidth={1.9}
                                aria-hidden="true"
                              />
                              <span>
                                {isListening
                                  ? micMode === 'recorder'
                                    ? 'Stop & send'
                                    : 'Listening…'
                                  : 'Speak with mic'}
                              </span>
                            </button>
                          </div>

                          {micError ? (
                            <p role="alert" className="text-[12px] text-[#8F2D14]">
                              {micError}
                            </p>
                          ) : null}

                          <div className="flex flex-wrap gap-1.5">
                            {suggestedReplies.map((reply) => (
                              <button
                                key={reply.id}
                                type="button"
                                disabled={isThinking || isTranscribing}
                                onClick={() => void handleParentReply(reply.spokenText, 'quick')}
                                className="yaadse-btn-soft h-8 px-3 rounded-full text-[12px] font-medium cursor-pointer whitespace-nowrap disabled:opacity-50"
                              >
                                {reply.label}
                              </button>
                            ))}
                          </div>

                          <form onSubmit={handleReplySubmit} className="flex items-center gap-2">
                            <input
                              type="text"
                              value={draftReply}
                              onChange={(e) => setDraftReply(e.target.value)}
                              placeholder={
                                language === 'Hindi'
                                  ? 'Type anything (e.g. abhi chai pi hai, nashta baad mein)'
                                  : `Type anything ${elderDisplay} might say…`
                              }
                              className="yaadse-input flex-1 min-w-0 h-10 rounded-full border border-[#141413]/14 bg-white px-3.5 text-[13px] text-[#141413] placeholder:text-[#8E8A81]"
                            />
                            <button
                              type="submit"
                              disabled={!draftReply.trim() || isThinking}
                              className="yaadse-btn-dark h-10 px-4 rounded-full text-[12.5px] font-medium disabled:opacity-45 cursor-pointer whitespace-nowrap shrink-0"
                            >
                              Say
                            </button>
                          </form>
                        </div>
                      )}

                      {/* Live Family Care Signal */}
                      <div className="rounded-2xl border border-[#141413]/8 bg-[#FAF9F5] px-4 py-3 text-[12px] text-[#5E5B54] flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5">
                        <div>
                          Dose:{' '}
                          <span className="font-medium text-[#141413]">
                            {liveOutcome === 'taken'
                              ? 'Confirmed taken'
                              : liveOutcome === 'pending'
                                ? 'Pending (reminded)'
                                : liveOutcome === 'paused'
                                  ? 'Calls paused'
                                  : 'Waiting for answer'}
                          </span>
                        </div>
                        <div>
                          Health:{' '}
                          <span
                            className={`font-medium ${
                              liveTriage === 'urgent'
                                ? 'text-[#B4342D]'
                                : liveTriage === 'follow-up'
                                  ? 'text-[#B57B1B]'
                                  : 'text-[#2F6F4E]'
                            }`}
                          >
                            {liveTriage === 'urgent'
                              ? 'Urgent alert'
                              : liveTriage === 'follow-up'
                                ? 'Follow-up note'
                                : 'All good'}
                          </span>
                        </div>
                        {liveIssueNote ? (
                          <p className="w-full text-[11.5px] text-[#4C4942] truncate">
                            Note: {liveIssueNote}
                          </p>
                        ) : null}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
