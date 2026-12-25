export const MAX_SCAN_FILE_BYTES = 5 * 1024 * 1024; // 5 MB
export const ACCEPTED_SCAN_MIME_TYPES = ['image/jpeg', 'image/png'] as const;

const LANGUAGE_TO_BCP47: Record<string, string> = {
  English: 'en-IN',
  Hindi: 'hi-IN',
  Bengali: 'bn-IN',
  Tamil: 'ta-IN',
  Telugu: 'te-IN',
  Marathi: 'mr-IN',
  Gujarati: 'gu-IN',
  Kannada: 'kn-IN',
  Punjabi: 'pa-IN',
  Spanish: 'en-IN',
};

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
  const baseUrl = import.meta.env.VITE_SUPABASE_URL?.trim();
  const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim();
  return Boolean(baseUrl && anonKey);
}

/**
 * Sends a medicine pack photo to the Supabase Edge Function `scan-medicine`,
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

  const supabaseUrl = import.meta.env.VITE_SUPABASE_URL?.trim().replace(/\/+$/, '');
  const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim();

  if (!supabaseUrl || !supabaseAnonKey) {
    return {
      ok: false,
      error: 'unconfigured',
      message:
        'Scan backend is not connected yet. Deploy the scan-medicine Edge Function with SARVAM_API_KEY, or type the medicine name manually.',
    };
  }

  const languageCode = LANGUAGE_TO_BCP47[elderLanguage] ?? 'en-IN';
  const formData = new FormData();
  formData.append('file', file);
  formData.append('language', languageCode);

  const { getAccessToken } = await import('./supabaseClient');
  const accessToken = await getAccessToken();
  if (!accessToken) {
    return {
      ok: false,
      error: 'unauthorized',
      message: 'Please sign in before scanning a medicine photo.',
    };
  }

  let response: Response;
  try {
    response = await fetch(`${supabaseUrl}/functions/v1/scan-medicine`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        apikey: supabaseAnonKey,
      },
      body: formData,
      signal,
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      return {
        ok: false,
        error: 'timeout',
        message: 'Scan was cancelled. You can retry or type the name manually.',
      };
    }
    return {
      ok: false,
      error: 'network_error',
      message:
        'Could not reach the scan service. Check your connection and try again, or type manually.',
    };
  }

  let payload: Record<string, unknown> | null = null;
  try {
    payload = (await response.json()) as Record<string, unknown>;
  } catch {
    payload = null;
  }

  if (!response.ok || !payload || payload.ok !== true) {
    const serverCode =
      payload && typeof payload.error === 'string'
        ? (payload.error as ScanErrorCode)
        : response.status === 429
          ? 'rate_limited'
          : response.status === 413
            ? 'file_too_large'
            : response.status === 422
              ? 'unreadable'
              : 'api_error';

    const serverMessage =
      payload && typeof payload.message === 'string' && payload.message.trim()
        ? payload.message
        : 'Could not scan that photo right now. Please try again or type the name manually.';

    return {
      ok: false,
      error: serverCode,
      message: serverMessage,
    };
  }

  const medicineName =
    typeof payload.medicine_name === 'string' ? payload.medicine_name.trim() : '';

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
}
