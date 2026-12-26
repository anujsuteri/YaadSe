// Sarvam EmbeddingGemma 2 client via unified Sarvam gateway.
// Official API: POST https://api.sarvam.ai/v2/embeddings (model: "embeddinggemma-2")
//
// Required EmbeddingGemma 2 task prefixes (verified per docs.sarvam.ai):
// - Search query:       "task: search result | query: <query>"
// - Search document:    "title: <title_or_none> | text: <document>"
// - Problem similarity: "task: sentence similarity | query: <text>"

import crypto from 'node:crypto';
import { sarvamCoreJson } from './client.ts';
import { cleanEnv, getSarvamApiKey } from './config.ts';

export const DEFAULT_EMBEDDINGS_MODEL = 'embeddinggemma-2';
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

  const model = params.model?.trim() || cleanEnv('SARVAM_EMBEDDINGS_MODEL') || DEFAULT_EMBEDDINGS_MODEL;

  const res = await sarvamCoreJson<{
    model?: unknown;
    data?: Array<{ index?: unknown; embedding?: unknown }>;
  }>({
    path: '/v2/embeddings',
    method: 'POST',
    apiKey,
    timeoutMs: EMBEDDINGS_TIMEOUT_MS,
    body: {
      model,
      input: cleanInputs.length === 1 ? cleanInputs[0] : cleanInputs,
    },
  });

  if (!res.ok) {
    return {
      ok: false,
      status: res.status,
      isNotFound: res.status === 404,
      error:
        res.status === 404
          ? `Sarvam Embeddings endpoint POST /v2/embeddings returned HTTP 404 (${res.error}).`
          : res.unauthorized
            ? `Sarvam Embeddings rejected SARVAM_API_KEY (${res.error}).`
            : `Sarvam Embeddings error (HTTP ${res.status}): ${res.error}`,
    };
  }

  const rawData = Array.isArray(res.data?.data) ? res.data.data : [];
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
    model: typeof res.data?.model === 'string' ? res.data.model : model,
    vectors,
  };
}
