import { Router } from 'express';
import { readDb } from '../store.ts';
import { getDueCallSlotForNow, initiateYaadSeCall, runDueCallsTick } from '../dispatch.ts';
import { MIN_AGE_FOR_POLL_MS, reconcileStaleDialingCalls } from '../reconcile.ts';
import { loadSamvaadConfig } from '../sarvam/config.ts';
import { samvaadAppsJson } from '../sarvam/client.ts';
import { listSamvaadInteractions } from '../sarvam/samvaad.ts';
import { summarizeTranscriptWithSarvam105B } from '../sarvam/sarvam105b.ts';
import { classifyCallWithPrism } from '../sarvam/prism.ts';
import { combineTriageWithKeywordBackup } from '../sarvam/languages.ts';
import {
  computeProblemRecurrence,
  semanticSearchCalls,
} from '../sarvam/vectorStore.ts';

function redactSensitive(obj: unknown): unknown {
  if (!obj || typeof obj !== 'object') return obj;
  if (Array.isArray(obj)) return obj.map(redactSensitive);
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj as Record<string, unknown>)) {
    if (/phone|number|key|secret|token|auth/i.test(k)) {
      out[k] = typeof v === 'string' && v.length > 4 ? `***${v.slice(-4)}` : '[redacted]';
    } else {
      out[k] = redactSensitive(v);
    }
  }
  return out;
}

export function createCallsRouter(): Router {
  const router = Router();

  router.get('/calls', async (req, res) => {
    const syncRequested = req.query.sync === 'true';
    const preDb = readDb();
    const nowMs = Date.now();
    const hasStaleDialing = preDb.calls.some((c) => {
      if (c.call_status !== 'dialing' && c.call_status !== 'connected') return false;
      const refMs = Date.parse(c.called_at || c.updated_at || c.created_at);
      return !Number.isFinite(refMs) || nowMs - refMs >= MIN_AGE_FOR_POLL_MS;
    });

    if (syncRequested && hasStaleDialing) {
      await reconcileStaleDialingCalls({ force: true }).catch(() => undefined);
    } else if (hasStaleDialing) {
      void reconcileStaleDialingCalls().catch(() => undefined);
    }

    const db = readDb();
    const rawLimit = Number(req.query.limit ?? 100);
    const rawOffset = Number(req.query.offset ?? 0);
    const limit = Number.isFinite(rawLimit)
      ? Math.max(1, Math.min(500, Math.floor(rawLimit)))
      : 100;
    const offset = Number.isFinite(rawOffset) ? Math.max(0, Math.floor(rawOffset)) : 0;

    const sorted = [...db.calls].sort((a, b) => b.called_at.localeCompare(a.called_at));
    const calls = sorted.slice(offset, offset + limit);
    res.json({ ok: true, calls, total: sorted.length, limit, offset });
  });

  router.post('/calls/reconcile', async (req, res) => {
    const reconcile = await reconcileStaleDialingCalls({ force: true });
    const drain = req.body && typeof req.body === 'object' && (req.body as Record<string, unknown>).drain === true;
    const tick = drain ? await runDueCallsTick() : null;
    res.json({ ok: true, reconcile, tick });
  });

  router.get('/calls/diagnostics', async (_req, res) => {
    const cfg = loadSamvaadConfig();
    const db = readDb();
    const now = new Date();

    const interactionsRes = await listSamvaadInteractions({ limit: 10, includeTranscript: false });

    let deployments: unknown = null;
    if (cfg.ok) {
      const depRes = await samvaadAppsJson<unknown>({
        path: `/api/app-authoring/v1/orgs/${encodeURIComponent(cfg.config.orgId)}/workspaces/${encodeURIComponent(
          cfg.config.workspaceId
        )}/deployments`,
        method: 'GET',
        apiKey: cfg.config.apiKey,
        timeoutMs: 8000,
      });
      deployments = depRes.ok ? redactSensitive(depRes.data) : { error: depRes.error, status: depRes.status };
    }

    const activeCallTimes = db.call_times
      .filter((ct) => ct.is_active)
      .map((ct) => ({
        id: ct.id,
        time_hhmm: ct.time_hhmm,
        due_now: getDueCallSlotForNow(ct, now),
      }));

    res.json({
      ok: true,
      serverUtc: now.toISOString(),
      configOk: cfg.ok,
      configSummary: cfg.ok
        ? {
            orgId: cfg.config.orgId,
            workspaceId: cfg.config.workspaceId,
            appId: cfg.config.appId,
            appVersion: cfg.config.appVersion,
            hasConnectionId: Boolean(cfg.config.connectionId),
            agentPhoneSuffix: cfg.config.agentPhoneNumber.slice(-4),
            webhookId: cfg.config.webhookId,
            webhookUrlConfigured: Boolean(cfg.config.webhookUrl),
            varsTarget: cfg.config.varsTarget,
            maxConcurrent: cfg.config.maxConcurrent,
            allowAllPhones: cfg.config.allowAllPhones,
          }
        : cfg.reason,
      activeCallTimes,
      interactions: interactionsRes.ok
        ? { ok: true, count: interactionsRes.interactions.length, items: redactSensitive(interactionsRes.interactions) }
        : interactionsRes,
      deployments,
    });
  });

  // Sarvam Token Factory (EmbeddingGemma 2) semantic search over local call history vectors
  router.post('/calls/search', async (req, res) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const query = typeof body.query === 'string' ? body.query.trim() : '';
    if (!query || query.length < 2 || query.length > 400) {
      res.status(400).json({
        ok: false,
        error: 'Search query must be between 2 and 400 characters.',
      });
      return;
    }

    const db = readDb();
    const sortedCalls = [...db.calls]
      .sort((a, b) => b.called_at.localeCompare(a.called_at))
      .slice(0, 200);

    const result = await semanticSearchCalls({
      query,
      calls: sortedCalls,
    });

    if (!result.ok) {
      res.status(result.status).json(result);
      return;
    }

    res.json({
      ok: true,
      model: result.model,
      vector_count: result.vectorCount,
      query,
      matches: result.matches,
    });
  });

  router.get('/calls/recurrence', async (_req, res) => {
    const db = readDb();
    const sortedCalls = [...db.calls]
      .sort((a, b) => b.called_at.localeCompare(a.called_at))
      .slice(0, 200);

    const result = await computeProblemRecurrence({
      calls: sortedCalls,
    });

    if (!result.ok) {
      res.status(result.status).json(result);
      return;
    }

    res.json({
      ok: true,
      model: result.model,
      vector_count: result.vectorCount,
      recurrence_by_call_id: result.recurrenceByCallId,
    });
  });

  router.post('/calls/start', async (req, res) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const db = readDb();
    const requestedElderId = typeof body.elder_id === 'string' ? body.elder_id.trim() : '';
    const elder = requestedElderId
      ? db.elders.find((e) => e.id === requestedElderId)
      : db.elders[0];

    if (!elder) {
      res.status(404).json({
        ok: false,
        status: 'failed',
        reason: 'Elder profile not found. Save Elder settings first.',
      });
      return;
    }

    const medicineName =
      typeof body.medicine_name === 'string' && body.medicine_name.trim()
        ? body.medicine_name.trim().slice(0, 120)
        : 'Scheduled medicine';
    const medicineNote =
      typeof body.medicine_note === 'string' ? body.medicine_note.trim().slice(0, 200) : '';
    const overrideChildName =
      typeof body.child_name === 'string' && body.child_name.trim()
        ? body.child_name.trim().slice(0, 80)
        : null;
    const overrideLastProblem =
      typeof body.last_problem === 'string' ? body.last_problem.trim().slice(0, 240) : null;
    const overrideLanguage =
      typeof body.preferred_language === 'string' && body.preferred_language.trim()
        ? body.preferred_language.trim().slice(0, 40)
        : elder.preferred_language;

    const outcome = await initiateYaadSeCall({
      elder: { ...elder, preferred_language: overrideLanguage },
      medicineId: typeof body.medicine_id === 'string' ? body.medicine_id : null,
      callTimeId: typeof body.call_time_id === 'string' ? body.call_time_id : null,
      medicineName,
      medicineNote,
      overrideChildName,
      overrideLastProblem,
      isTestData: body.is_test_data === true,
    });

    const httpStatus = outcome.ok
      ? 200
      : outcome.status === 'skipped_no_consent' ||
          outcome.status === 'skipped_paused' ||
          outcome.status === 'skipped_test_guard'
        ? 403
        : outcome.status === 'config_missing'
          ? 503
          : 502;

    res.status(httpStatus).json(outcome);
  });

  router.post('/calls/summarize', async (req, res) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const transcript = typeof body.transcript === 'string' ? body.transcript.trim() : '';
    if (!transcript || transcript.length < 5 || transcript.length > 20000) {
      res
        .status(400)
        .json({ ok: false, error: 'Transcript must be between 5 and 20,000 characters.' });
      return;
    }

    const medicineName =
      typeof body.medicine_name === 'string' && body.medicine_name.trim()
        ? body.medicine_name.trim().slice(0, 120)
        : null;
    const lastProblem =
      typeof body.last_problem === 'string' && body.last_problem.trim()
        ? body.last_problem.trim().slice(0, 240)
        : null;

    const ai = await summarizeTranscriptWithSarvam105B({
      transcript,
      medicineName,
      lastProblem,
    });
    const prismResult = await classifyCallWithPrism({
      transcript,
      summary: ai.output.summary,
      medicineTaken: ai.output.medicine_taken,
      problem: ai.output.problem,
    });
    const triage = combineTriageWithKeywordBackup({
      prism: prismResult.answer,
      urgentKeywordHit: ai.urgentKeywordHit,
      modelUrgent: ai.output.urgent,
      hasProblem: Boolean(ai.output.problem),
      medicineTaken: ai.output.medicine_taken,
    });

    res.json({
      ok: true,
      review_status: ai.reviewStatus,
      summary: ai.output,
      triage,
      urgent_keyword_hit: ai.urgentKeywordHit,
      stop_keyword_hit: ai.stopKeywordHit,
      error: ai.rawError,
      prism_error: prismResult.error,
    });
  });

  return router;
}
