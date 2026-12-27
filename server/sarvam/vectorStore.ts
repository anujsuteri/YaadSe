// Local persistent vector store for YaadSe call history & problem recurrence.
// Stores 768-dimension EmbeddingGemma 2 vectors in a local JSON file alongside yaadse-db.json
// using atomic temp-file writes, deduplicated by content hash so vectors are computed once.

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { getDbFilePath, type CallRecord } from '../store.ts';
import {
  cosineSimilarity,
  createEmbeddings,
  DEFAULT_EMBEDDINGS_MODEL,
  formatSearchDocumentInput,
  formatSearchQueryInput,
  formatSimilarityInput,
  hashEmbeddingText,
} from './embeddings.ts';

// Empirically calibrated on live Sarvam EmbeddingGemma 2 scores across Hindi & English calls:
// - Cross-lingual semantic matches (e.g. "knee pain walking" <-> "बाएं घुटने में दर्द", "चक्कर आना" <-> "dizzy")
//   score ~0.73 - 0.86, while unrelated call summaries score <= 0.70.
export const SEARCH_MIN_SIMILARITY = 0.72;

// - Symmetric "task: sentence similarity | query:" compares short problem statements.
//   Genuine same-problem pairs (EN<->EN & EN<->HI) score ~0.875 - 0.91+,
//   while distinct problems (dizziness vs acidity/knee) score <= 0.845.
export const PROBLEM_RECURRENCE_THRESHOLD = 0.87;

const EMBED_BATCH_SIZE = 24;

export interface StoredCallVector {
  call_id: string;
  elder_id: string;
  model: string;
  doc_hash: string;
  doc_vector: number[];
  problem_text: string | null;
  problem_hash: string | null;
  problem_vector: number[] | null;
  updated_at: string;
}

export interface VectorStoreSchema {
  version: 1;
  model: string;
  vectors: Record<string, StoredCallVector>;
}

export function getVectorsFilePath(): string {
  const dbPath = getDbFilePath();
  if (/\.json$/i.test(dbPath)) {
    return dbPath.replace(/\.json$/i, '.vectors.json');
  }
  return `${dbPath}.vectors.json`;
}

function emptyVectorStore(model = DEFAULT_EMBEDDINGS_MODEL): VectorStoreSchema {
  return {
    version: 1,
    model,
    vectors: {},
  };
}

let vectorCache: {
  filePath: string;
  mtimeMs: number;
  size: number;
  data: VectorStoreSchema;
} | null = null;

let ensureEmbeddingsQueue: Promise<void> = Promise.resolve();

export function readVectorStore(): VectorStoreSchema {
  const filePath = getVectorsFilePath();
  let stat: fs.Stats;
  try {
    stat = fs.statSync(filePath);
  } catch (err) {
    if ((err as NodeJS.ErrnoException)?.code === 'ENOENT') {
      vectorCache = null;
      return emptyVectorStore();
    }
    return emptyVectorStore();
  }

  if (
    vectorCache &&
    vectorCache.filePath === filePath &&
    vectorCache.mtimeMs === stat.mtimeMs &&
    vectorCache.size === stat.size
  ) {
    return structuredClone(vectorCache.data);
  }

  try {
    const raw = fs.readFileSync(filePath, 'utf8');
    const parsed = JSON.parse(raw) as Partial<VectorStoreSchema>;
    const vectors =
      parsed.vectors && typeof parsed.vectors === 'object' && !Array.isArray(parsed.vectors)
        ? (parsed.vectors as Record<string, StoredCallVector>)
        : {};
    const store: VectorStoreSchema = {
      version: 1,
      model: typeof parsed.model === 'string' && parsed.model ? parsed.model : DEFAULT_EMBEDDINGS_MODEL,
      vectors,
    };
    vectorCache = {
      filePath,
      mtimeMs: stat.mtimeMs,
      size: stat.size,
      data: store,
    };
    return structuredClone(store);
  } catch {
    return emptyVectorStore();
  }
}

export function writeVectorStore(store: VectorStoreSchema): void {
  const filePath = getVectorsFilePath();
  const dir = path.dirname(filePath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  const uniqueSuffix = `${process.pid}.${Date.now()}.${crypto.randomBytes(6).toString('hex')}`;
  const tmpPath = `${filePath}.${uniqueSuffix}.tmp`;
  try {
    fs.writeFileSync(tmpPath, JSON.stringify(store), 'utf8');
    fs.renameSync(tmpPath, filePath);
  } catch (err) {
    try {
      if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
    } catch {
      // Ignore cleanup failure
    }
    throw err;
  }
  try {
    const stat = fs.statSync(filePath);
    vectorCache = {
      filePath,
      mtimeMs: stat.mtimeMs,
      size: stat.size,
      data: structuredClone(store),
    };
  } catch {
    vectorCache = null;
  }
}

export function buildCallEmbeddingSource(call: CallRecord): {
  title: string | null;
  docText: string;
  docInput: string;
  docHash: string;
  problemText: string | null;
  problemInput: string | null;
  problemHash: string | null;
} {
  const parts: string[] = [];
  const cleanSummary = call.summary?.replace(/\s+/g, ' ').trim();
  const cleanProblem = call.problem?.replace(/\s+/g, ' ').trim();
  const cleanMood = call.mood?.replace(/\s+/g, ' ').trim();
  const cleanFood = call.food?.replace(/\s+/g, ' ').trim();

  if (cleanSummary) parts.push(cleanSummary);
  if (cleanProblem && (!cleanSummary || !cleanSummary.toLowerCase().includes(cleanProblem.toLowerCase()))) {
    parts.push(cleanProblem);
  }
  if (!cleanSummary) {
    if (cleanMood) parts.push(cleanMood);
    if (cleanFood) parts.push(cleanFood);
    if (call.transcript?.trim()) {
      parts.push(call.transcript.replace(/\s+/g, ' ').trim().slice(0, 1200));
    }
  }

  if (parts.length === 0) {
    const med = call.medicine_name?.trim() || 'medicine';
    parts.push(`${med} check-in: ${call.medicine_taken}, call ${call.call_status}`);
  } else if (call.medicine_name?.trim() && !parts.join(' ').toLowerCase().includes(call.medicine_name.trim().toLowerCase())) {
    parts.push(`(${call.medicine_name.trim()})`);
  }

  // Keep EmbeddingGemma 2 title as "none" so brand drug names don't drown out cross-lingual symptom search
  const title: string | null = null;
  const docText = parts.join(' ');
  const docInput = formatSearchDocumentInput(docText, title);
  const docHash = hashEmbeddingText(docInput);

  const problemText = call.problem?.replace(/\s+/g, ' ').trim() || null;
  const problemInput = problemText ? formatSimilarityInput(problemText) : null;
  const problemHash = problemInput ? hashEmbeddingText(problemInput) : null;

  return {
    title,
    docText,
    docInput,
    docHash,
    problemText,
    problemInput,
    problemHash,
  };
}

export type EmbedInputsFn = typeof createEmbeddings;

export async function ensureCallEmbeddings(
  calls: CallRecord[],
  embedFn: EmbedInputsFn = createEmbeddings
): Promise<{
  ok: true;
  store: VectorStoreSchema;
  embeddedCount: number;
  cachedCount: number;
} | {
  ok: false;
  status: number;
  isNotFound: boolean;
  error: string;
  store: VectorStoreSchema;
}> {
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  const previous = ensureEmbeddingsQueue;
  ensureEmbeddingsQueue = previous.then(() => gate);
  await previous;

  try {
    return await ensureCallEmbeddingsUnlocked(calls, embedFn);
  } finally {
    release();
  }
}

async function ensureCallEmbeddingsUnlocked(
  calls: CallRecord[],
  embedFn: EmbedInputsFn = createEmbeddings
): Promise<{
  ok: true;
  store: VectorStoreSchema;
  embeddedCount: number;
  cachedCount: number;
} | {
  ok: false;
  status: number;
  isNotFound: boolean;
  error: string;
  store: VectorStoreSchema;
}> {
  const store = readVectorStore();
  let cachedCount = 0;
  let embeddedCount = 0;
  let mutated = false;

  interface PendingJob {
    call: CallRecord;
    source: ReturnType<typeof buildCallEmbeddingSource>;
    needDoc: boolean;
    needProblem: boolean;
  }

  const pending: PendingJob[] = [];
  for (const call of calls) {
    const source = buildCallEmbeddingSource(call);
    const existing = store.vectors[call.id];
    const hasDoc = Boolean(
      existing &&
        existing.model === DEFAULT_EMBEDDINGS_MODEL &&
        existing.doc_hash === source.docHash &&
        Array.isArray(existing.doc_vector) &&
        existing.doc_vector.length > 0
    );
    const hasProblem =
      source.problemHash === null
        ? Boolean(existing && existing.problem_hash === null)
        : Boolean(
            existing &&
              existing.model === DEFAULT_EMBEDDINGS_MODEL &&
              existing.problem_hash === source.problemHash &&
              Array.isArray(existing.problem_vector) &&
              existing.problem_vector.length > 0
          );

    if (hasDoc && hasProblem) {
      cachedCount++;
      continue;
    }

    if (hasDoc && !hasProblem && source.problemHash === null && existing) {
      store.vectors[call.id] = {
        ...existing,
        problem_text: null,
        problem_hash: null,
        problem_vector: null,
        updated_at: new Date().toISOString(),
      };
      mutated = true;
      cachedCount++;
      continue;
    }

    pending.push({
      call,
      source,
      needDoc: !hasDoc,
      needProblem: !hasProblem && source.problemInput !== null,
    });
  }

  // Prune vectors for deleted calls so local file stays clean
  const validCallIds = new Set(calls.map((c) => c.id));
  for (const storedId of Object.keys(store.vectors)) {
    if (!validCallIds.has(storedId)) {
      delete store.vectors[storedId];
      mutated = true;
    }
  }

  if (pending.length === 0) {
    if (mutated) {
      writeVectorStore(store);
    }
    return { ok: true, store, embeddedCount: 0, cachedCount };
  }

  // Flatten pending texts into batches for POST /v2/embeddings
  const batchItems: Array<{
    jobIndex: number;
    kind: 'doc' | 'problem';
    text: string;
  }> = [];

  pending.forEach((job, jobIndex) => {
    if (job.needDoc) {
      batchItems.push({ jobIndex, kind: 'doc', text: job.source.docInput });
    }
    if (job.needProblem && job.source.problemInput) {
      batchItems.push({ jobIndex, kind: 'problem', text: job.source.problemInput });
    }
  });

  for (let start = 0; start < batchItems.length; start += EMBED_BATCH_SIZE) {
    const chunk = batchItems.slice(start, start + EMBED_BATCH_SIZE);
    const embedRes = await embedFn({
      inputs: chunk.map((item) => item.text),
    });

    if (!embedRes.ok) {
      // Persist any batches that succeeded earlier before returning the error
      if (embeddedCount > 0) {
        writeVectorStore(store);
      }
      return {
        ok: false,
        status: embedRes.status,
        isNotFound: embedRes.isNotFound,
        error: embedRes.error,
        store,
      };
    }

    const nowIso = new Date().toISOString();
    chunk.forEach((item, idx) => {
      const job = pending[item.jobIndex];
      const existing = store.vectors[job.call.id];
      const next: StoredCallVector = existing
        ? { ...existing, elder_id: job.call.elder_id, model: embedRes.model, updated_at: nowIso }
        : {
            call_id: job.call.id,
            elder_id: job.call.elder_id,
            model: embedRes.model,
            doc_hash: job.source.docHash,
            doc_vector: [],
            problem_text: job.source.problemText,
            problem_hash: job.source.problemHash,
            problem_vector: null,
            updated_at: nowIso,
          };

      if (item.kind === 'doc') {
        next.doc_hash = job.source.docHash;
        next.doc_vector = embedRes.vectors[idx];
      } else {
        next.problem_text = job.source.problemText;
        next.problem_hash = job.source.problemHash;
        next.problem_vector = embedRes.vectors[idx];
      }

      if (job.source.problemHash === null) {
        next.problem_text = null;
        next.problem_hash = null;
        next.problem_vector = null;
      }

      store.vectors[job.call.id] = next;
    });
    embeddedCount += chunk.length;
  }

  writeVectorStore(store);
  return { ok: true, store, embeddedCount, cachedCount };
}

export interface SemanticSearchMatch {
  call_id: string;
  similarity: number;
}

export async function semanticSearchCalls(params: {
  query: string;
  calls: CallRecord[];
  minSimilarity?: number;
  limit?: number;
  embedFn?: EmbedInputsFn;
}): Promise<
  | {
      ok: true;
      model: string;
      vectorCount: number;
      matches: SemanticSearchMatch[];
    }
  | {
      ok: false;
      status: number;
      isNotFound: boolean;
      error: string;
    }
> {
  const cleanQuery = params.query.replace(/\s+/g, ' ').trim();
  if (!cleanQuery) {
    return {
      ok: false,
      status: 400,
      isNotFound: false,
      error: 'Search query cannot be empty.',
    };
  }

  if (params.calls.length === 0) {
    return {
      ok: true,
      model: DEFAULT_EMBEDDINGS_MODEL,
      vectorCount: 0,
      matches: [],
    };
  }

  const embedFn = params.embedFn ?? createEmbeddings;
  const ensured = await ensureCallEmbeddings(params.calls, embedFn);
  if (!ensured.ok) {
    return {
      ok: false,
      status: ensured.status,
      isNotFound: ensured.isNotFound,
      error: ensured.error,
    };
  }

  const queryInput = formatSearchQueryInput(cleanQuery);
  const queryRes = await embedFn({ inputs: [queryInput] });
  if (!queryRes.ok) {
    return {
      ok: false,
      status: queryRes.status,
      isNotFound: queryRes.isNotFound,
      error: queryRes.error,
    };
  }

  const queryVec = queryRes.vectors[0];
  const minSimilarity = params.minSimilarity ?? SEARCH_MIN_SIMILARITY;
  const limit = params.limit ?? 25;

  const matches: SemanticSearchMatch[] = [];
  for (const call of params.calls) {
    const entry = ensured.store.vectors[call.id];
    if (!entry || entry.doc_vector.length === 0) continue;
    const score = cosineSimilarity(queryVec, entry.doc_vector);
    if (score >= minSimilarity) {
      matches.push({
        call_id: call.id,
        similarity: Number(score.toFixed(4)),
      });
    }
  }

  matches.sort((a, b) => b.similarity - a.similarity);

  return {
    ok: true,
    model: queryRes.model,
    vectorCount: Object.keys(ensured.store.vectors).length,
    matches: matches.slice(0, limit),
  };
}

export interface ProblemRecurrenceEntry {
  call_id: string;
  count: number;
  related_call_ids: string[];
  top_similarity: number;
}

export async function computeProblemRecurrence(params: {
  calls: CallRecord[];
  threshold?: number;
  embedFn?: EmbedInputsFn;
}): Promise<
  | {
      ok: true;
      model: string;
      vectorCount: number;
      recurrenceByCallId: Record<string, ProblemRecurrenceEntry>;
    }
  | {
      ok: false;
      status: number;
      isNotFound: boolean;
      error: string;
    }
> {
  const callsWithProblems = params.calls.filter((c) => Boolean(c.problem?.trim()));
  if (callsWithProblems.length === 0) {
    const currentStore = readVectorStore();
    return {
      ok: true,
      model: DEFAULT_EMBEDDINGS_MODEL,
      vectorCount: Object.keys(currentStore.vectors).length,
      recurrenceByCallId: {},
    };
  }

  const ensured = await ensureCallEmbeddings(params.calls, params.embedFn ?? createEmbeddings);
  if (!ensured.ok) {
    return {
      ok: false,
      status: ensured.status,
      isNotFound: ensured.isNotFound,
      error: ensured.error,
    };
  }

  const threshold = params.threshold ?? PROBLEM_RECURRENCE_THRESHOLD;
  const recurrenceByCallId: Record<string, ProblemRecurrenceEntry> = {};

  for (const call of callsWithProblems) {
    const vecA = ensured.store.vectors[call.id]?.problem_vector;
    if (!vecA || vecA.length === 0) continue;

    const relatedIds: string[] = [];
    let topSimilarity = 0;

    for (const other of callsWithProblems) {
      if (other.id === call.id) continue;
      if (other.elder_id && call.elder_id && other.elder_id !== call.elder_id) continue;

      const vecB = ensured.store.vectors[other.id]?.problem_vector;
      if (!vecB || vecB.length === 0) continue;

      const sim = cosineSimilarity(vecA, vecB);
      if (sim >= threshold) {
        relatedIds.push(other.id);
        if (sim > topSimilarity) topSimilarity = sim;
      }
    }

    if (relatedIds.length > 0) {
      recurrenceByCallId[call.id] = {
        call_id: call.id,
        count: relatedIds.length + 1,
        related_call_ids: relatedIds,
        top_similarity: Number(topSimilarity.toFixed(4)),
      };
    }
  }

  return {
    ok: true,
    model: ensured.store.model,
    vectorCount: Object.keys(ensured.store.vectors).length,
    recurrenceByCallId,
  };
}
