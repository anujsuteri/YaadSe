import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { HugeiconsIcon } from '@hugeicons/react';
import {
  Camera01Icon,
  Upload01Icon,
  Cancel01Icon,
  RefreshIcon,
  Loading03Icon,
} from '@hugeicons/core-free-icons';
import { FilledIcon } from './FilledIcon';
import {
  isScanEndpointConfigured,
  scanMedicinePhoto,
  validateScanImageFile,
  type ScanErrorCode,
} from '@/lib/scanMedicine';

export type ScanUiStatus = 'idle' | 'scanning' | 'success' | 'unreadable' | 'error';

interface MedicineScanBoxProps {
  elderLanguage: string;
  onScanSuccess: (medicineName: string, confidence: number | null) => void;
  onClearScan: () => void;
}

export function MedicineScanBox({
  elderLanguage,
  onScanSuccess,
  onClearScan,
}: MedicineScanBoxProps) {
  const [status, setStatus] = useState<ScanUiStatus>('idle');
  const [errorCode, setErrorCode] = useState<ScanErrorCode | null>(null);
  const [errorMessage, setErrorMessage] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [detectedName, setDetectedName] = useState('');
  const [confidence, setConfidence] = useState<number | null>(null);

  const cameraInputRef = useRef<HTMLInputElement>(null);
  const uploadInputRef = useRef<HTMLInputElement>(null);
  const abortRef = useRef<AbortController | null>(null);

  const configured = isScanEndpointConfigured();

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    return () => {
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
      }
    };
  }, [previewUrl]);

  const resetFileInputs = () => {
    if (cameraInputRef.current) cameraInputRef.current.value = '';
    if (uploadInputRef.current) uploadInputRef.current.value = '';
  };

  const clearScan = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setStatus('idle');
    setErrorCode(null);
    setErrorMessage('');
    setSelectedFile(null);
    setPreviewUrl(null);
    setDetectedName('');
    setConfidence(null);
    resetFileInputs();
    onClearScan();
  };

  const runScan = async (file: File) => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setStatus('scanning');
    setErrorCode(null);
    setErrorMessage('');
    setDetectedName('');
    setConfidence(null);

    const result = await scanMedicinePhoto(file, elderLanguage, controller.signal);

    if (controller.signal.aborted && result.ok === false && result.error === 'timeout') {
      setStatus('idle');
      return;
    }

    if (abortRef.current !== controller) {
      return;
    }

    abortRef.current = null;

    if (result.ok) {
      setStatus('success');
      setDetectedName(result.medicine_name);
      setConfidence(result.confidence);
      onScanSuccess(result.medicine_name, result.confidence);
      return;
    }

    setErrorCode(result.error);
    setErrorMessage(result.message);
    setStatus(result.error === 'unreadable' ? 'unreadable' : 'error');
  };

  const handleFileSelected = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    resetFileInputs();
    if (!file) return;

    const validationError = validateScanImageFile(file);
    if (validationError) {
      setSelectedFile(null);
      setPreviewUrl(null);
      setStatus('error');
      setErrorCode(file.size > 5 * 1024 * 1024 ? 'file_too_large' : 'invalid_file');
      setErrorMessage(validationError);
      return;
    }

    const nextUrl = URL.createObjectURL(file);
    setSelectedFile(file);
    setPreviewUrl(nextUrl);
    void runScan(file);
  };

  const handleCancelScan = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setStatus('idle');
    setErrorCode(null);
    setErrorMessage('');
  };

  const handleRetry = () => {
    if (selectedFile) {
      void runScan(selectedFile);
    } else {
      uploadInputRef.current?.click();
    }
  };

  const confidencePercent =
    confidence !== null ? Math.round(confidence * 100) : null;

  return (
    <div className="rounded-xl bg-[#FFFFFF] border border-[#141413]/10 p-3.5 flex flex-col gap-3">
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2.5">
        <div className="min-w-0">
          <p className="text-[12.5px] font-medium text-[#141413] flex items-center gap-1.5">
            <HugeiconsIcon icon={Camera01Icon} size={14} strokeWidth={2} aria-hidden="true" />
            <span>Scan medicine pack (optional)</span>
          </p>
          <p className="mt-0.5 text-[11.5px] text-[#5E5B54] leading-snug">
            Uses Sarvam Vision to read only the printed name. No dosage or medical advice is suggested.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <input
            ref={cameraInputRef}
            type="file"
            accept="image/jpeg,image/png"
            capture="environment"
            onChange={handleFileSelected}
            className="sr-only"
            aria-label="Take a photo of the medicine pack"
          />
          <input
            ref={uploadInputRef}
            type="file"
            accept="image/jpeg,image/png"
            onChange={handleFileSelected}
            className="sr-only"
            aria-label="Upload a photo of the medicine pack"
          />

          <button
            type="button"
            onClick={() => cameraInputRef.current?.click()}
            disabled={status === 'scanning'}
            className="min-h-[44px] sm:min-h-[34px] px-3.5 rounded-full yaadse-btn-dark text-[12px] font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60 whitespace-nowrap"
          >
            <HugeiconsIcon icon={Camera01Icon} size={13} strokeWidth={2} aria-hidden="true" />
            <span>Take photo</span>
          </button>

          <button
            type="button"
            onClick={() => uploadInputRef.current?.click()}
            disabled={status === 'scanning'}
            className="min-h-[44px] sm:min-h-[34px] px-3.5 rounded-full yaadse-btn-soft text-[12px] font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60 whitespace-nowrap"
          >
            <HugeiconsIcon icon={Upload01Icon} size={13} strokeWidth={2} aria-hidden="true" />
            <span>Upload photo</span>
          </button>
        </div>
      </div>

      {!configured && status === 'idle' ? (
        <p className="text-[11px] text-[#5E5B54] bg-[#F3F1EB] rounded-lg px-2.5 py-1.5">
          To enable live scanning, configure <span className="font-medium text-[#141413]">VITE_SUPABASE_URL</span>,{' '}
          <span className="font-medium text-[#141413]">VITE_SUPABASE_ANON_KEY</span>, and the{' '}
          <span className="font-medium text-[#141413]">scan-medicine</span> Edge Function with{' '}
          <span className="font-medium text-[#141413]">SARVAM_API_KEY</span>. You can always type the name below.
        </p>
      ) : null}

      {selectedFile && previewUrl ? (
        <div className="flex items-start gap-3 pt-2.5 border-t border-[#141413]/8">
          <img
            src={previewUrl}
            alt="Uploaded medicine pack preview"
            className="w-16 h-16 rounded-lg object-cover border border-[#141413]/12 bg-[#F3F1EB] shrink-0"
          />

          <div className="min-w-0 flex-1 flex flex-col gap-1.5">
            {status === 'scanning' ? (
              <div role="status" aria-live="polite" className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[12.5px] font-medium text-[#141413] inline-flex items-center gap-1.5">
                  <HugeiconsIcon
                    icon={Loading03Icon}
                    size={14}
                    strokeWidth={2}
                    aria-hidden="true"
                    className="animate-spin"
                  />
                  <span>Reading label with Sarvam Vision…</span>
                </span>
                <button
                  type="button"
                  onClick={handleCancelScan}
                  className="min-h-[32px] px-2.5 rounded-full yaadse-btn-soft text-[11.5px] font-medium cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            ) : null}

            {status === 'success' ? (
              <div role="status" aria-live="polite" className="flex flex-col gap-1">
                <p className="text-[12.5px] font-medium text-[#141413] flex items-center gap-1.5">
                  <FilledIcon name="checkCircle" size={14} className="text-[#1E5C99]" />
                  <span>
                    Pre-filled: {detectedName}
                    {confidencePercent !== null ? ` (${confidencePercent}% match)` : ''}
                  </span>
                </p>
                <p className="text-[11.5px] text-[#5E5B54]">
                  Please confirm or edit the name below before saving.
                </p>
              </div>
            ) : null}

            {status === 'unreadable' || status === 'error' ? (
              <div
                role="alert"
                className="rounded-lg bg-[#FF7850]/16 border border-[#FF7850]/70 px-2.5 py-2 text-[12px] text-[#141413] flex flex-col gap-1.5"
              >
                <p className="font-medium flex items-start gap-1.5 leading-snug">
                  <FilledIcon name="alert" size={14} className="text-[#B93A18] mt-0.5" />
                  <span>{errorMessage}</span>
                </p>
                {status === 'unreadable' ? (
                  <p className="text-[11.5px] text-[#35332E]">
                    Tip: Place the strip flat in good light, avoid glare, or type the name manually below.
                  </p>
                ) : null}
                {errorCode !== 'invalid_file' && errorCode !== 'file_too_large' ? (
                  <div className="flex flex-wrap items-center gap-2 pt-0.5">
                    <button
                      type="button"
                      onClick={handleRetry}
                      className="min-h-[32px] px-3 rounded-full yaadse-btn-soft text-[11.5px] font-medium inline-flex items-center gap-1 cursor-pointer"
                    >
                      <HugeiconsIcon icon={RefreshIcon} size={12} strokeWidth={2} aria-hidden="true" />
                      <span>Retry scan</span>
                    </button>
                  </div>
                ) : null}
              </div>
            ) : null}

            <div className="flex items-center gap-2 text-[11.5px]">
              <span className="text-[#5E5B54] truncate">{selectedFile.name}</span>
              <button
                type="button"
                onClick={clearScan}
                className="inline-flex items-center gap-1 text-[#141413] font-medium hover:underline underline-offset-2 cursor-pointer shrink-0"
              >
                <HugeiconsIcon icon={Cancel01Icon} size={11} strokeWidth={2.2} aria-hidden="true" />
                <span>Remove</span>
              </button>
            </div>
          </div>
        </div>
      ) : status === 'error' && errorMessage ? (
        <div
          role="alert"
          className="rounded-lg bg-[#FF7850]/16 border border-[#FF7850]/70 px-3 py-2 text-[12px] text-[#141413] font-medium flex items-start gap-1.5"
        >
          <FilledIcon name="alert" size={14} className="text-[#B93A18] mt-0.5" />
          <span>{errorMessage}</span>
        </div>
      ) : null}
    </div>
  );
}
