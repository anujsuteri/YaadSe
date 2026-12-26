import { ApiRequestError, apiRequestForm } from './apiClient';
import { getBcp47ForLanguage } from './sarvamExtras';

export const MAX_SCAN_FILE_BYTES = 5 * 1024 * 1024; // 5 MB
export const ACCEPTED_SCAN_MIME_TYPES = ['image/jpeg', 'image/png'] as const;

export type ScanErrorCode =
  | 'unconfigured'
  | 'invalid_file'
  | 'file_too_large'
  | 'unreadable'
  | 'missing_secret'
  | 'unauthorized'
  | 'rate_limited'
  | 'timeout'
  | 'network_error'
  | 'api_error';

export type ScanMedicineResult =
  | {
      ok: true;
      medicine_name: string;
      confidence: number | null;
    }
  | {
      ok: false;
      error: ScanErrorCode;
      message: string;
    };

export function validateScanImageFile(file: File): string | null {
  const mime = file.type.toLowerCase();
  const name = file.name.toLowerCase();
  const hasAllowedExtension =
    name.endsWith('.jpg') || name.endsWith('.jpeg') || name.endsWith('.png');
  const hasAllowedMime = mime === 'image/jpeg' || mime === 'image/png';

  if (!hasAllowedMime && !(mime === '' && hasAllowedExtension)) {
    return 'Please choose a JPG or PNG photo of the medicine pack.';
  }
  if (file.size === 0) {
    return 'That photo appears empty. Please try another photo.';
  }
  if (file.size > MAX_SCAN_FILE_BYTES) {
    return 'Photo must be 5 MB or smaller. Try moving closer or picking a smaller photo.';
  }
  return null;
}

export function isScanEndpointConfigured(): boolean {
  return true;
}

/**
 * Sends a medicine pack photo to `/api/sarvam/scan-medicine`,
 * which calls the official Sarvam Vision Document AI API using server secrets.
 */
export async function scanMedicinePhoto(
  file: File,
  elderLanguage: string,
  signal?: AbortSignal
): Promise<ScanMedicineResult> {
  const fileError = validateScanImageFile(file);
  if (fileError) {
    return {
      ok: false,
      error: file.size > MAX_SCAN_FILE_BYTES ? 'file_too_large' : 'invalid_file',
      message: fileError,
    };
  }

  const formData = new FormData();
  formData.append('file', file);
  formData.append('language', getBcp47ForLanguage(elderLanguage));

  try {
    const payload = await apiRequestForm<{
      ok?: boolean;
      medicine_name?: string;
      confidence?: number | null;
    }>(
      '/api/sarvam/scan-medicine',
      formData,
      signal,
      'Could not reach the local scan service. Make sure npm run dev is running, or type manually.'
    );

    const medicineName =
      payload.ok === true && typeof payload.medicine_name === 'string'
        ? payload.medicine_name.trim()
        : '';

    if (!medicineName) {
      return {
        ok: false,
        error: 'unreadable',
        message:
          'No medicine name was clearly readable in this photo. Try better lighting or type it manually.',
      };
    }

    const confidence =
      typeof payload.confidence === 'number' && Number.isFinite(payload.confidence)
        ? Math.max(0, Math.min(1, payload.confidence))
        : null;

    return {
      ok: true,
      medicine_name: medicineName,
      confidence,
    };
  } catch (err) {
    if (err instanceof ApiRequestError) {
      if (err.aborted) {
        return {
          ok: false,
          error: 'timeout',
          message: 'Scan was cancelled. You can retry or type the name manually.',
        };
      }
      if (err.network) {
        return {
          ok: false,
          error: 'network_error',
          message: err.message,
        };
      }
      const mappedCode: ScanErrorCode =
        typeof err.payload.error === 'string'
          ? (err.payload.error as ScanErrorCode)
          : err.status === 429
            ? 'rate_limited'
            : err.status === 413
              ? 'file_too_large'
              : err.status === 422
                ? 'unreadable'
                : 'api_error';
      return {
        ok: false,
        error: mappedCode,
        message: err.message,
      };
    }

    return {
      ok: false,
      error: 'api_error',
      message: 'Could not scan that photo right now. Please try again or type the name manually.',
    };
  }
}
