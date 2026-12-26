// Sarvam Token Factory (EmbeddingGemma 2) client.
// Official API: POST https://api.sarvam.ai/v2/embeddings (model: "embeddinggemma-2")
//
// Required EmbeddingGemma 2 task prefixes (verified per docs.sarvam.ai):
// - Search query:       "task: search result | query: <query>"
// - Search document:    "title: <title_or_none> | text: <document>"
// - Problem similarity: "task: sentence similarity | query: <text>"

import crypto from 'node:crypto';
import { cleanEnv, getSarvamApiKey } from './config.ts';

export const DEFAULT_EMBEDDINGS_MODEL = 'embeddinggemma-2';
export const SARVAM_EMBEDDINGS_ENDPOINT = 'https://api.sarvam.ai/v2/embeddings';
const EMBEDDINGS_TIMEOUT_MS = 18000;
const MAX_INPUT_CHARS = 4000;

export function formatSearchQueryInput(query: string): string {
  const clean = query.replace(/\s+/g, ' ').trim().slice(0, 800);
  return `task: search result | query: ${clean}`;
}

export function formatSearchDocumentInput(documentText: string, title?: string | null): string {
  const cleanDoc = documentText.replace(/\s+/g, ' ').trim().slice(0, MAX_INPUT_CHARS);
  const cleanTitle = title?.replace(/\s+/g, ' ').trim().slice(0, 120);
  return `title: ${cleanTitle || 'none'} | text: ${cleanDoc}`;
}

export function formatSimilarityInput(text: string): string {
  const clean = text.replace(/\s+/g, ' ').trim().slice(0, 1200);
  return `task: sentence similarity | query: ${clean}`;
}

export function normalizeL2(vector: number[]): number[] {
  let sumSq = 0;
  for (let i = 0; i < vector.length; i++) {
    sumSq += vector[i] * vector[i];
  }
  const norm = Math.sqrt(sumSq);
  if (!Number.isFinite(norm) || norm <= 0) return vector;
  return vector.map((v) => v / norm);
}

export function cosineSimilarity(a: readonly number[], b: readonly number[]): number {
  if (a.length === 0 || a.length !== b.length) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    const va = a[i];
    const vb = b[i];
    dot += va * vb;
    normA += va * va;
    normB += vb * vb;
  }
  if (normA <= 0 || normB <= 0) return 0;
  // Clamp float drift strictly to [-1, 1]
  return Math.max(-1, Math.min(1, dot / (Math.sqrt(normA) * Math.sqrt(normB))));
}

export function hashEmbeddingText(text: string): string {
  return crypto.createHash('sha256').update(text).digest('hex').slice(0, 24);
}

export async function createEmbeddings(params: {
  inputs: string[];
  model?: string;
}): Promise<
  | { ok: true; model: string; vectors: number[][] }
  | { ok: false; status: number; isNotFound: boolean; error: string }
> {
  const apiKey = getSarvamApiKey();
  if (!apiKey) {
    return {
      ok: false,
      status: 503,
      isNotFound: false,
      error: 'SARVAM_API_KEY is not configured in Secrets or server/.env.',
    };
  }

  const cleanInputs = params.inputs.map((s) => s.trim()).filter(Boolean);
  if (cleanInputs.length === 0) {
    return {
      ok: false,
      status: 400,
      isNotFound: false,
      error: 'At least one non-empty text input is required for embeddings.',
    };
  }

  const overrideModel = params.model?.trim() || cleanEnv('SARVAM_EMBEDDINGS_MODEL');
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), EMBEDDINGS_TIMEOUT_MS);

  let status = 502;
  let rawText = '';
  let parsed: {
    model?: unknown;
    data?: Array<{ index?: unknown; embedding?: unknown }>;
    detail?: unknown;
    message?: unknown;
    error?: { message?: unknown };
  } = {};

  try {
    // Sarvam Token Factory (EmbeddingGemma 2)
    const response = await fetch('https://api.sarvam.ai/v2/embeddings', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'api-subscription-key': apiKey,
      },
      body: JSON.stringify({
        ...(overrideModel && overrideModel !== 'embeddinggemma-2'
          ? { model: overrideModel }
          : { model: 'embeddinggemma-2' }),
        input: cleanInputs.length === 1 ? cleanInputs[0] : cleanInputs,
      }),
      signal: controller.signal,
    });

    status = response.status;
    rawText = await response.text();
    try {
      parsed = rawText ? (JSON.parse(rawText) as typeof parsed) : {};
    } catch {
      parsed = {};
    }

    if (!response.ok) {
      const errDetail =
        (typeof parsed.error?.message === 'string' && parsed.error.message) ||
        (typeof parsed.detail === 'string' && parsed.detail) ||
        (typeof parsed.message === 'string' && parsed.message) ||
        rawText.slice(0, 300) ||
        `HTTP ${status}`;
      const unauthorized = status === 401 || status === 403;
      return {
        ok: false,
        status,
        isNotFound: status === 404,
        error:
          status === 404
            ? `Sarvam Token Factory (EmbeddingGemma 2) POST /v2/embeddings returned HTTP 404 (${errDetail}).`
            : unauthorized
              ? `Sarvam Token Factory (EmbeddingGemma 2) rejected SARVAM_API_KEY (${errDetail}).`
              : `Sarvam Token Factory (EmbeddingGemma 2) error (HTTP ${status}): ${errDetail}`,
      };
    }
  } catch (err) {
    const timedOut = err instanceof Error && err.name === 'AbortError';
    return {
      ok: false,
      status: timedOut ? 504 : 502,
      isNotFound: false,
      error: timedOut
        ? 'Sarvam Token Factory (EmbeddingGemma 2) request timed out.'
        : 'Network error reaching https://api.sarvam.ai/v2/embeddings.',
    };
  } finally {
    clearTimeout(timeout);
  }

  const rawData = Array.isArray(parsed.data) ? parsed.data : [];
  if (rawData.length === 0) {
    return {
      ok: false,
      status: 502,
      isNotFound: false,
      error: 'Sarvam Embeddings returned an empty data array.',
    };
  }

  // Sort by returned index to preserve exact input alignment
  const sorted = [...rawData].sort((a, b) => {
    const ia = typeof a.index === 'number' ? a.index : 0;
    const ib = typeof b.index === 'number' ? b.index : 0;
    return ia - ib;
  });

  const vectors: number[][] = [];
  for (const item of sorted) {
    if (!Array.isArray(item.embedding) || item.embedding.length === 0) {
      return {
        ok: false,
        status: 502,
        isNotFound: false,
        error: 'Sarvam Embeddings returned a malformed vector.',
      };
    }
    const nums = item.embedding.map((n) => (typeof n === 'number' && Number.isFinite(n) ? n : 0));
    vectors.push(normalizeL2(nums));
  }

  if (vectors.length !== cleanInputs.length) {
    return {
      ok: false,
      status: 502,
      isNotFound: false,
      error: `Expected ${cleanInputs.length} embedding vectors, got ${vectors.length}.`,
    };
  }

  return {
    ok: true,
    model: typeof parsed.model === 'string' ? parsed.model : 'embeddinggemma-2',
    vectors,
  };
}
