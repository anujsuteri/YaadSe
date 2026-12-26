import { useEffect, useRef, useState } from 'react';
import { HugeiconsIcon } from '@hugeicons/react';
import {
  Mic01Icon,
  StopIcon,
  Loading03Icon,
  Cancel01Icon,
} from '@hugeicons/core-free-icons';
import { FilledIcon } from './FilledIcon';
import { transcribeMedicineSpeech } from '@/lib/sarvamExtras';

const MAX_RECORD_SECONDS = 15;

interface MedicineVoiceBoxProps {
  elderLanguage: string;
  onTranscriptReady: (transcript: string) => void;
  onClear: () => void;
}

export function MedicineVoiceBox({
  elderLanguage,
  onTranscriptReady,
  onClear,
}: MedicineVoiceBoxProps) {
  const [status, setStatus] = useState<'idle' | 'recording' | 'transcribing' | 'success' | 'error'>('idle');
  const [elapsed, setElapsed] = useState(0);
  const [transcript, setTranscript] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const timerRef = useRef<number | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const cleanupMedia = () => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    recorderRef.current = null;
  };

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      if (recorderRef.current && recorderRef.current.state !== 'inactive') {
        recorderRef.current.stop();
      }
      cleanupMedia();
    };
  }, []);

  const stopRecording = () => {
    if (recorderRef.current && recorderRef.current.state === 'recording') {
      recorderRef.current.stop();
    }
  };

  const handleClear = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    stopRecording();
    cleanupMedia();
    setStatus('idle');
    setElapsed(0);
    setTranscript('');
    setErrorMsg('');
    onClear();
  };

  const startRecording = async () => {
    if (typeof window === 'undefined' || !navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setStatus('error');
      setErrorMsg('Voice recording is not supported in this browser. Please type or scan the name.');
      return;
    }

    setErrorMsg('');
    setTranscript('');
    setElapsed(0);

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      chunksRef.current = [];

      const preferredTypes = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg'];
      const chosenMime = preferredTypes.find((type) => MediaRecorder.isTypeSupported(type));
      const recorder = chosenMime
        ? new MediaRecorder(stream, { mimeType: chosenMime })
        : new MediaRecorder(stream);
      recorderRef.current = recorder;

      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          chunksRef.current.push(event.data);
        }
      };

      recorder.onstop = () => {
        const mimeType = recorder.mimeType || chosenMime || 'audio/webm';
        const ext = mimeType.includes('mp4')
          ? 'm4a'
          : mimeType.includes('ogg')
            ? 'ogg'
            : 'webm';
        const blob = new Blob(chunksRef.current, { type: mimeType });
        chunksRef.current = [];
        cleanupMedia();

        if (blob.size < 256) {
          setStatus('error');
          setErrorMsg('No audio was captured. Hold the button a little longer and speak clearly.');
          return;
        }

        void (async () => {
          setStatus('transcribing');
          const controller = new AbortController();
          abortRef.current = controller;

          const result = await transcribeMedicineSpeech({
            blob,
            filename: `medicine.${ext}`,
            language: elderLanguage,
            signal: controller.signal,
          });

          if (abortRef.current !== controller) return;
          abortRef.current = null;

          if (result.ok) {
            setTranscript(result.transcript);
            setStatus('success');
            onTranscriptReady(result.transcript);
          } else {
            setStatus('error');
            setErrorMsg(result.error);
          }
        })();
      };

      recorder.start();
      setStatus('recording');

      const startedAt = Date.now();
      timerRef.current = window.setInterval(() => {
        const sec = Math.floor((Date.now() - startedAt) / 1000);
        setElapsed(sec);
        if (sec >= MAX_RECORD_SECONDS) {
          stopRecording();
        }
      }, 250);
    } catch (err) {
      cleanupMedia();
      setStatus('error');
      if (err instanceof DOMException && err.name === 'NotAllowedError') {
        setErrorMsg('Microphone permission was denied. Allow mic access or type the name below.');
      } else {
        setErrorMsg('Could not access the microphone. You can type or scan the name instead.');
      }
    }
  };

  return (
    <div className="rounded-xl bg-[#FFFFFF] border border-[#141413]/10 p-3.5 flex flex-col gap-2.5">
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2.5">
        <div className="min-w-0">
          <p className="text-[12.5px] font-medium text-[#141413] flex items-center gap-1.5">
            <HugeiconsIcon icon={Mic01Icon} size={14} strokeWidth={2} aria-hidden="true" />
            <span>Speak medicine name (optional)</span>
          </p>
          <p className="mt-0.5 text-[11.5px] text-[#5E5B54] leading-snug">
            Uses Sarvam Saaras to transcribe what you say. Always confirm or edit before saving.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {status === 'recording' ? (
            <button
              type="button"
              onClick={stopRecording}
              className="min-h-[44px] sm:min-h-[34px] px-3.5 rounded-full bg-[#FF7850] text-[#141413] text-[12px] font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer tabular-nums whitespace-nowrap"
            >
              <HugeiconsIcon icon={StopIcon} size={12} strokeWidth={2.4} aria-hidden="true" />
              <span>Stop ({elapsed}s)</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void startRecording()}
              disabled={status === 'transcribing'}
              className="min-h-[44px] sm:min-h-[34px] px-3.5 rounded-full yaadse-btn-soft text-[12px] font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60 whitespace-nowrap"
            >
              <HugeiconsIcon icon={Mic01Icon} size={13} strokeWidth={2} aria-hidden="true" />
              <span>Speak name</span>
            </button>
          )}
        </div>
      </div>

      {status === 'transcribing' ? (
        <p role="status" aria-live="polite" className="text-[12px] text-[#141413] font-medium inline-flex items-center gap-1.5">
          <HugeiconsIcon icon={Loading03Icon} size={14} strokeWidth={2} className="animate-spin" aria-hidden="true" />
          <span>Transcribing with Sarvam Saaras…</span>
        </p>
      ) : null}

      {status === 'success' && transcript ? (
        <div role="status" aria-live="polite" className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#141413]/8">
          <div className="min-w-0">
            <p className="text-[12.5px] font-medium text-[#141413] flex items-center gap-1.5">
              <FilledIcon name="checkCircle" size={14} className="text-[#1E5C99]" />
              <span>Heard: {transcript}</span>
            </p>
            <p className="text-[11.5px] text-[#5E5B54]">
              Please confirm or edit the medicine name below before saving.
            </p>
          </div>
          <button
            type="button"
            onClick={handleClear}
            className="inline-flex items-center gap-1 text-[11.5px] font-medium text-[#141413] hover:underline underline-offset-2 cursor-pointer"
          >
            <HugeiconsIcon icon={Cancel01Icon} size={11} strokeWidth={2.2} aria-hidden="true" />
            <span>Clear</span>
          </button>
        </div>
      ) : null}

      {status === 'error' && errorMsg ? (
        <div
          role="alert"
          className="rounded-lg bg-[#FF7850]/16 border border-[#FF7850]/70 px-3 py-2 text-[12px] text-[#141413] font-medium flex items-start gap-1.5"
        >
          <FilledIcon name="alert" size={14} className="text-[#B93A18] mt-0.5 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      ) : null}
    </div>
  );
}
