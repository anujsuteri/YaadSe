// Sarvam Vision Document AI API client (Node.js).
// Official API: POST https://api.sarvam.ai/doc-ai/v1/job/extract

import { sarvamCoreForm, sarvamCoreJson } from './client.ts';
import { getSarvamApiKey } from './config.ts';
import { ALLOWED_BCP47_CODES } from './languages.ts';

const DOC_AI_PREFIX = '/doc-ai/v1';
const POLL_INTERVAL_MS = 1200;
const MAX_POLL_ATTEMPTS = 22;
const JOB_ID_PATTERN = /^[a-zA-Z0-9_-]{8,128}$/;

const MEDICINE_NAME_SCHEMA = JSON.stringify({
  type: 'object',
  properties: {
    medicine_name: {
      type: 'string',
      description:
        'Exact printed brand or product name of the medicine on the pack, strip, bottle, or box. Do not include dosage instructions, schedule, or medical advice. Return null if no medicine name is clearly readable.',
    },
  },
});

export function detectImageMime(bytes: Uint8Array): 'image/jpeg' | 'image/png' | null {
  if (bytes.length < 12) return null;
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'image/jpeg';
  }
  if (
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return 'image/png';
  }
  return null;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function scanMedicineImageBuffer(params: {
  bytes: Uint8Array;
  language?: string;
}): Promise<
  | { ok: true; medicine_name: string; confidence: number | null }
  | { ok: false; status: number; error: string; message: string }
> {
  const apiKey = getSarvamApiKey();
  if (!apiKey) {
    return {
      ok: false,
      status: 503,
      error: 'missing_secret',
      message: 'Medicine scan is not configured yet. Add SARVAM_API_KEY in Secrets or server/.env.',
    };
  }

  const detectedMime = detectImageMime(params.bytes);
  if (!detectedMime) {
    return {
      ok: false,
      status: 400,
      error: 'invalid_file',
      message: 'Only JPG and PNG photos are supported.',
    };
  }

  const language =
    params.language && ALLOWED_BCP47_CODES.has(params.language) ? params.language : 'en-IN';
  const ext = detectedMime === 'image/png' ? 'png' : 'jpg';

  const outbound = new FormData();
  outbound.append(
    'file',
    new Blob([Buffer.from(params.bytes)], { type: detectedMime }),
    `medicine-label.${ext}`
  );
  outbound.append('schema', MEDICINE_NAME_SCHEMA);
  outbound.append('language', language);
  outbound.append('output_format', 'json');
  outbound.append('mode', 'basic');

  const submitRes = await sarvamCoreForm<{ job_id?: unknown }>({
    path: `${DOC_AI_PREFIX}/job/extract`,
    formData: outbound,
    apiKey,
    timeoutMs: 20000,
  });

  if (!submitRes.ok) {
    return mapError(submitRes.status, submitRes.timedOut);
  }

  const rawJobId = submitRes.data?.job_id;
  const jobId = typeof rawJobId === 'string' && JOB_ID_PATTERN.test(rawJobId) ? rawJobId : '';

  if (!jobId) {
    return {
      ok: false,
      status: 502,
      error: 'api_error',
      message: 'Sarvam Vision did not return a valid scan job ID.',
    };
  }

  const encodedJobId = encodeURIComponent(jobId);
  let terminalStatus = '';

  for (let attempt = 0; attempt < MAX_POLL_ATTEMPTS; attempt++) {
    await sleep(attempt === 0 ? 900 : POLL_INTERVAL_MS);
    const statusRes = await sarvamCoreJson<{ status?: unknown }>({
      path: `${DOC_AI_PREFIX}/job/${encodedJobId}/status`,
      method: 'GET',
      apiKey,
      timeoutMs: 10000,
    });

    if (!statusRes.ok) {
      if (statusRes.unauthorized || statusRes.rateLimited) {
        return mapError(statusRes.status, statusRes.timedOut);
      }
      continue;
    }

    const state =
      typeof statusRes.data?.status === 'string' ? statusRes.data.status.toLowerCase() : '';
    if (
      state === 'completed' ||
      state === 'partially_completed' ||
      state === 'failed' ||
      state === 'rejected'
    ) {
      terminalStatus = state;
      break;
    }
  }

  if (!terminalStatus) {
    return {
      ok: false,
      status: 504,
      error: 'timeout',
      message: 'Scanning took too long. Try a closer, clearer photo or type the name.',
    };
  }

  if (terminalStatus === 'failed' || terminalStatus === 'rejected') {
    return {
      ok: false,
      status: 422,
      error: 'unreadable',
      message:
        'Could not read text from this photo. Try better lighting, hold the strip flat, or type the name.',
    };
  }

  const resultsRes = await sarvamCoreJson<{
    result?: { medicine_name?: unknown } | null;
    annotations?: { medicine_name?: { confidence?: unknown } | null } | null;
  }>({
    path: `${DOC_AI_PREFIX}/job/${encodedJobId}/results`,
    method: 'GET',
    apiKey,
    timeoutMs: 15000,
  });

  if (!resultsRes.ok) {
    return mapError(resultsRes.status, resultsRes.timedOut);
  }

  const payload = resultsRes.data;
  const raw =
    typeof payload?.result?.medicine_name === 'string'
      ? payload.result.medicine_name.replace(/\s+/g, ' ').trim().slice(0, 120)
      : '';
  if (!raw || raw.toLowerCase() === 'null') {
    return {
      ok: false,
      status: 422,
      error: 'unreadable',
      message: 'No medicine name was clearly readable in this photo. Try better light or type it.',
    };
  }

  const rawConf = payload?.annotations?.medicine_name?.confidence;
  const confidence =
    typeof rawConf === 'number' && Number.isFinite(rawConf)
      ? Math.max(0, Math.min(1, rawConf))
      : null;

  return { ok: true, medicine_name: raw, confidence };
}

function mapError(status: number, timedOut = false) {
  if (timedOut || status === 504) {
    return {
      ok: false as const,
      status: 504,
      error: 'timeout',
      message: 'Scanning timed out. Try a closer, clearer photo or type the name.',
    };
  }
  if (status === 401 || status === 403) {
    return {
      ok: false as const,
      status: 502,
      error: 'unauthorized',
      message: 'Sarvam Vision rejected the API key. Check SARVAM_API_KEY in Secrets or server/.env.',
    };
  }
  if (status === 413) {
    return {
      ok: false as const,
      status: 413,
      error: 'file_too_large',
      message: 'That photo is too large. Please upload a JPG or PNG under 5 MB.',
    };
  }
  if (status === 429) {
    return {
      ok: false as const,
      status: 429,
      error: 'rate_limited',
      message: 'Scan service is busy right now. Please wait a moment and try again.',
    };
  }
  return {
    ok: false as const,
    status: status === 400 || status === 422 ? 422 : 502,
    error: status === 400 || status === 422 ? 'unreadable' : 'api_error',
    message: 'Could not read that photo. Try a clear, well-lit JPG or PNG or type the name.',
  };
}
