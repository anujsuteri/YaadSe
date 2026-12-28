// Online persistent vector store for YaadSe call history & problem recurrence.
// Stores 768-dimension EmbeddingGemma 2 vectors in PostgreSQL (`call_vectors`),
// deduplicated by SHA-256 content hash so embeddings are computed once.

import {
  DEFAULT_OWNER_ID,
  listCallVectorsByIds,
  upsertCallVectors,
  type CallRecord,
  type CallVectorRecord,
} from '../store.ts';
import {
  cosineSimilarity,
  createEmbeddings,
  DEFAULT_EMBEDDINGS_MODEL,
  formatSearchDocumentInput,
  formatSearchQueryInput,
  formatSimilarityInput,
  hashEmbeddingText,
} from './embeddings.ts';

export const SEARCH_MIN_SIMILARITY = 0.72;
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

export interface VectorStoreSnapshot {
  model: string;
  vectors: Record<string, StoredCallVector>;
}

export type VectorRepository = {
  loadByIds: (callIds: string[]) => Promise<Map<string, CallVectorRecord>>;
  saveBatch: (rows: CallVectorRecord[]) => Promise<void>;
};

const defaultVectorRepository: VectorRepository = {
  loadByIds: listCallVectorsByIds,
  saveBatch: upsertCallVectors,
};

let ensureEmbeddingsQueue: Promise<void> = Promise.resolve();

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
  if (
    cleanProblem &&
    (!cleanSummary || !cleanSummary.toLowerCase().includes(cleanProblem.toLowerCase()))
  ) {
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
  } else if (
    call.medicine_name?.trim() &&
    !parts.join(' ').toLowerCase().includes(call.medicine_name.trim().toLowerCase())
  ) {
    parts.push(`(${call.medicine_name.trim()})`);
  }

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
  embedFn: EmbedInputsFn = createEmbeddings,
  repo: VectorRepository = defaultVectorRepository
): Promise<
  | {
      ok: true;
      store: VectorStoreSnapshot;
      embeddedCount: number;
      cachedCount: number;
    }
  | {
      ok: false;
      status: number;
      isNotFound: boolean;
      error: string;
      store: VectorStoreSnapshot;
    }
> {
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  const previous = ensureEmbeddingsQueue;
  ensureEmbeddingsQueue = previous.then(() => gate);
  await previous;

  try {
    return await ensureCallEmbeddingsUnlocked(calls, embedFn, repo);
  } finally {
    release();
  }
}

async function ensureCallEmbeddingsUnlocked(
  calls: CallRecord[],
  embedFn: EmbedInputsFn,
  repo: VectorRepository
): Promise<
  | {
      ok: true;
      store: VectorStoreSnapshot;
      embeddedCount: number;
      cachedCount: number;
    }
  | {
      ok: false;
      status: number;
      isNotFound: boolean;
      error: string;
      store: VectorStoreSnapshot;
    }
> {
  const existingMap = await repo.loadByIds(calls.map((c) => c.id));
  const store: VectorStoreSnapshot = {
    model: DEFAULT_EMBEDDINGS_MODEL,
    vectors: {},
  };
  for (const [id, row] of existingMap) {
    store.vectors[id] = {
      call_id: row.call_id,
      elder_id: row.elder_id,
      model: row.model,
      doc_hash: row.doc_hash,
      doc_vector: row.doc_vector,
      problem_text: row.problem_text,
      problem_hash: row.problem_hash,
      problem_vector: row.problem_vector,
      updated_at: row.updated_at,
    };
  }

  let cachedCount = 0;
  let embeddedCount = 0;
  const dirtyRows = new Map<string, CallVectorRecord>();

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
      const updated: StoredCallVector = {
        ...existing,
        problem_text: null,
        problem_hash: null,
        problem_vector: null,
        updated_at: new Date().toISOString(),
      };
      store.vectors[call.id] = updated;
      dirtyRows.set(call.id, { ...updated, owner_id: call.owner_id || DEFAULT_OWNER_ID });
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

  if (pending.length === 0) {
    if (dirtyRows.size > 0) {
      await repo.saveBatch(Array.from(dirtyRows.values()));
    }
    return { ok: true, store, embeddedCount: 0, cachedCount };
  }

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
      if (dirtyRows.size > 0) {
        await repo.saveBatch(Array.from(dirtyRows.values()));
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
    store.model = embedRes.model;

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
      dirtyRows.set(job.call.id, { ...next, owner_id: job.call.owner_id || DEFAULT_OWNER_ID });
    });
    embeddedCount += chunk.length;
  }

  if (dirtyRows.size > 0) {
    await repo.saveBatch(Array.from(dirtyRows.values()));
  }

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
  repo?: VectorRepository;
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
  const ensured = await ensureCallEmbeddings(params.calls, embedFn, params.repo);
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
  repo?: VectorRepository;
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
    return {
      ok: true,
      model: DEFAULT_EMBEDDINGS_MODEL,
      vectorCount: 0,
      recurrenceByCallId: {},
    };
  }

  const ensured = await ensureCallEmbeddings(
    params.calls,
    params.embedFn ?? createEmbeddings,
    params.repo
  );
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
