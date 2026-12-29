import { Router } from 'express';
import {
  clearElderSchedule,
  createFamilyMember,
  createMedicineWithTimes,
  deleteFamilyMember,
  getElderById,
  getPrimaryElder,
  listElders,
  listFamilyMembers,
  listHealthIssues,
  listMedicinesWithTimes,
  normalizeE164India,
  resolveHealthIssueById,
  resumeElder,
  softDeleteMedicine,
  toggleFamilyAlert,
  updateFamilyMember,
  updateMedicineWithTimes,
  upsertPrimaryElder,
  upsertPushSubscription,
  deactivatePushSubscription,
  getAppConfig,
  setAppConfig,
} from '../store.ts';
import { normalizeSupportedLanguageCode } from '../sarvam/languages.ts';
import { DEFAULT_V4_SPEAKER, isValidBulbulV4Speaker } from '../sarvam/tts.ts';
import { dispatchLocalPushAlerts } from '../push.ts';
import { isValidTimeHHMM, validatePushEndpointUrl } from '../security.ts';
import { triggerDueCallsCheckSoon } from '../cron.ts';
import { handleRouteDbError } from '../supabase.ts';
import { requireAuth, type AuthenticatedRequest } from '../auth.ts';

export function createWorkspaceRouter(): Router {
  const router = Router();
  router.use(requireAuth);

  // ---------------------------------------------------------------------------
  // Elder CRUD
  // ---------------------------------------------------------------------------
  router.get('/elders', async (req: AuthenticatedRequest, res) => {
    try {
      const elders = await listElders(req.authUser!.id);
      res.json({ ok: true, elders });
    } catch (err) {
      if (handleRouteDbError(res, err)) return;
      res.status(500).json({ ok: false, error: 'Could not load elder profiles.' });
    }
  });

  router.get('/elder', async (req: AuthenticatedRequest, res) => {
    const requestedElderId = typeof req.query.elderId === 'string' ? req.query.elderId.trim() : '';
    try {
      const ownerId = req.authUser!.id;
      const elder = requestedElderId
        ? await getElderById(requestedElderId, ownerId)
        : await getPrimaryElder(ownerId);
      res.json({ ok: true, elder });
    } catch (err) {
      if (handleRouteDbError(res, err)) return;
      res.status(500).json({ ok: false, error: 'Could not load elder profile.' });
    }
  });

  router.put('/elder', async (req, res) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const displayName =
      typeof body.displayName === 'string' ? body.displayName.trim().slice(0, 80) : '';
    const fullName =
      typeof body.fullName === 'string' ? body.fullName.trim().slice(0, 120) : '';
    const childName =
      typeof body.childName === 'string' ? body.childName.trim().slice(0, 80) : '';
    const phoneInput = typeof body.phone === 'string' ? body.phone.trim() : '';
    const preferredLanguage =
      typeof body.preferredLanguage === 'string' &&
      normalizeSupportedLanguageCode(body.preferredLanguage)
        ? body.preferredLanguage.trim()
        : 'Hindi';
    const consentGiven = Boolean(body.consentGiven);
    const consentNote =
      typeof body.consentNote === 'string' ? body.consentNote.trim().slice(0, 300) : null;
    const hasCallsPaused = typeof body.callsPaused === 'boolean';
    const callsPausedVal = hasCallsPaused ? Boolean(body.callsPaused) : false;
    const pausedReasonVal =
      typeof body.pausedReason === 'string' && body.pausedReason.trim()
        ? body.pausedReason.trim().slice(0, 200)
        : 'Paused by family';

    if (!displayName || !fullName) {
      res.status(400).json({ ok: false, error: 'Elder name and nickname are required.' });
      return;
    }
    const phoneE164 = normalizeE164India(phoneInput);
    if (!phoneE164) {
      res.status(400).json({ ok: false, error: 'Enter a valid 10-digit Indian mobile number.' });
      return;
    }

    const requestedElderId =
      typeof body.elderId === 'string' && body.elderId.trim() ? body.elderId.trim() : undefined;

    try {
      const saved = await upsertPrimaryElder({
        ownerId: (req as AuthenticatedRequest).authUser!.id,
        elderId: requestedElderId,
        displayName,
        fullName,
        childName,
        phoneE164,
        preferredLanguage,
        consentGiven,
        consentNote,
        hasCallsPaused,
        callsPaused: callsPausedVal,
        pausedReason: pausedReasonVal,
      });

      if (saved.consent_given && !saved.calls_paused) {
        triggerDueCallsCheckSoon();
      }
      res.json({ ok: true, elder: saved });
    } catch (err) {
      if (handleRouteDbError(res, err)) return;
      res.status(500).json({ ok: false, error: 'Could not save elder profile.' });
    }
  });

  router.post('/elder/resume', async (req: AuthenticatedRequest, res) => {
    const elderId = typeof req.body?.elderId === 'string' ? req.body.elderId.trim() : '';
    try {
      const updated = await resumeElder(elderId || undefined, req.authUser!.id);
      if (!updated) {
        res.status(404).json({ ok: false, error: 'Elder record not found.' });
        return;
      }
      triggerDueCallsCheckSoon();
      res.json({ ok: true, elder: updated });
    } catch (err) {
      if (handleRouteDbError(res, err)) return;
      res.status(500).json({ ok: false, error: 'Could not resume calls.' });
    }
  });

  // ---------------------------------------------------------------------------
  // Medicines & call times CRUD
  // ---------------------------------------------------------------------------
  router.get('/medicines', async (req: AuthenticatedRequest, res) => {
    const requestedElderId = typeof req.query.elderId === 'string' ? req.query.elderId.trim() : '';
    try {
      const ownerId = req.authUser!.id;
      const elder = requestedElderId
        ? await getElderById(requestedElderId, ownerId)
        : await getPrimaryElder(ownerId);
      const rows = elder ? await listMedicinesWithTimes(elder.id, ownerId) : [];
      res.json({ ok: true, medicines: rows });
    } catch (err) {
      if (handleRouteDbError(res, err)) return;
      res.status(500).json({ ok: false, error: 'Could not load medicines.' });
    }
  });

  router.post('/medicines', async (req, res) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const name = typeof body.name === 'string' ? body.name.trim().slice(0, 120) : '';
    const note = typeof body.note === 'string' ? body.note.trim().slice(0, 200) : '';
    const times = Array.isArray(body.times)
      ? Array.from(
          new Set(
            body.times
              .map((t) => (typeof t === 'string' ? t.trim() : ''))
              .filter((t) => isValidTimeHHMM(t))
          )
        ).slice(0, 12)
      : [];
    const requestedElderId = typeof body.elderId === 'string' ? body.elderId.trim() : '';

    if (!name) {
      res.status(400).json({ ok: false, error: 'Medicine name is required.' });
      return;
    }
    if (times.length === 0) {
      res.status(400).json({ ok: false, error: 'Add at least one valid HH:MM call time.' });
      return;
    }

    try {
      const created = await createMedicineWithTimes({
        ownerId: (req as AuthenticatedRequest).authUser!.id,
        elderId: requestedElderId || undefined,
        name,
        note,
        times,
      });

      if (!created) {
        res.status(400).json({ ok: false, error: 'Save the elder profile before adding medicines.' });
        return;
      }
      triggerDueCallsCheckSoon();
      res.status(201).json({ ok: true, medicine: created });
    } catch (err) {
      if (handleRouteDbError(res, err)) return;
      res.status(500).json({ ok: false, error: 'Could not save medicine.' });
    }
  });

  router.put('/medicines/:id', async (req, res) => {
    const medId = String(req.params.id || '');
    const body = (req.body ?? {}) as Record<string, unknown>;
    const name = typeof body.name === 'string' ? body.name.trim().slice(0, 120) : '';
    const note = typeof body.note === 'string' ? body.note.trim().slice(0, 200) : '';
    const times = Array.isArray(body.times)
      ? Array.from(
          new Set(
            body.times
              .map((t) => (typeof t === 'string' ? t.trim() : ''))
              .filter((t) => isValidTimeHHMM(t))
          )
        ).slice(0, 12)
      : [];

    if (!name || times.length === 0) {
      res
        .status(400)
        .json({ ok: false, error: 'Medicine name and at least one call time are required.' });
      return;
    }

    try {
      const updated = await updateMedicineWithTimes({
        ownerId: (req as AuthenticatedRequest).authUser!.id,
        medicineId: medId,
        name,
        note,
        times,
      });

      if (!updated) {
        res.status(404).json({ ok: false, error: 'Medicine not found.' });
        return;
      }
      triggerDueCallsCheckSoon();
      res.json({ ok: true, medicine: updated });
    } catch (err) {
      if (handleRouteDbError(res, err)) return;
      res.status(500).json({ ok: false, error: 'Could not update medicine.' });
    }
  });

  router.delete('/medicines/:id', async (req: AuthenticatedRequest, res) => {
    const medId = String(req.params.id || '');
    try {
      const removed = await softDeleteMedicine(medId, req.authUser!.id);
      if (!removed) {
        res.status(404).json({ ok: false, error: 'Medicine not found.' });
        return;
      }
      res.json({ ok: true });
    } catch (err) {
      if (handleRouteDbError(res, err)) return;
      res.status(500).json({ ok: false, error: 'Could not delete medicine.' });
    }
  });

  router.delete('/schedule', async (req, res) => {
    const clearElder =
      req.query.clearElder === 'true' ||
      (req.body &&
        typeof req.body === 'object' &&
        (req.body as Record<string, unknown>).clearElder === true);

    try {
      const result = await clearElderSchedule({
        ownerId: (req as AuthenticatedRequest).authUser!.id,
        clearElder,
      });
      res.json({ ok: true, ...result });
    } catch (err) {
      if (handleRouteDbError(res, err)) return;
      res.status(500).json({ ok: false, error: 'Could not clear schedule.' });
    }
  });

  // ---------------------------------------------------------------------------
  // Health issues
  // ---------------------------------------------------------------------------
  router.get('/health-issues', async (req: AuthenticatedRequest, res) => {
    const rawLimit = Number(req.query.limit ?? 30);
    const limit = Number.isFinite(rawLimit) ? Math.max(1, Math.min(200, Math.floor(rawLimit))) : 30;
    try {
      const issues = await listHealthIssues(req.authUser!.id, limit);
      res.json({ ok: true, issues });
    } catch (err) {
      if (handleRouteDbError(res, err)) return;
      res.status(500).json({ ok: false, error: 'Could not load health issues.' });
    }
  });

  router.post('/health-issues/:id/resolve', async (req: AuthenticatedRequest, res) => {
    const issueId = String(req.params.id || '');
    try {
      const updated = await resolveHealthIssueById(issueId, req.authUser!.id);
      if (!updated) {
        res.status(404).json({ ok: false, error: 'Issue not found.' });
        return;
      }
      res.json({ ok: true });
    } catch (err) {
      if (handleRouteDbError(res, err)) return;
      res.status(500).json({ ok: false, error: 'Could not resolve health issue.' });
    }
  });

  // ---------------------------------------------------------------------------
  // Family contacts CRUD
  // ---------------------------------------------------------------------------
  router.get('/family', async (req: AuthenticatedRequest, res) => {
    const requestedElderId = typeof req.query.elderId === 'string' ? req.query.elderId.trim() : '';
    try {
      const ownerId = req.authUser!.id;
      const elder = requestedElderId
        ? await getElderById(requestedElderId, ownerId)
        : await getPrimaryElder(ownerId);
      const members = elder ? await listFamilyMembers(elder.id, ownerId) : [];
      res.json({ ok: true, family: members });
    } catch (err) {
      if (handleRouteDbError(res, err)) return;
      res.status(500).json({ ok: false, error: 'Could not load family contacts.' });
    }
  });

  router.post('/family', async (req, res) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const fullName =
      typeof body.fullName === 'string' ? body.fullName.trim().slice(0, 100) : '';
    const relation =
      typeof body.relation === 'string' ? body.relation.trim().slice(0, 60) : '';
    const phoneInput = typeof body.phone === 'string' ? body.phone.trim() : '';
    const preferredSummaryLanguage =
      typeof body.preferredSummaryLanguage === 'string' &&
      normalizeSupportedLanguageCode(body.preferredSummaryLanguage)
        ? body.preferredSummaryLanguage.trim()
        : 'English';

    if (!fullName || !relation) {
      res.status(400).json({ ok: false, error: 'Name and relation are required.' });
      return;
    }
    const phoneE164 = normalizeE164India(phoneInput);
    if (!phoneE164) {
      res.status(400).json({ ok: false, error: 'Enter a valid 10-digit Indian mobile number.' });
      return;
    }

    const requestedElderId =
      typeof body.elderId === 'string' && body.elderId.trim() ? body.elderId.trim() : undefined;

    try {
      const created = await createFamilyMember({
        ownerId: (req as AuthenticatedRequest).authUser!.id,
        elderId: requestedElderId,
        fullName,
        relation,
        phoneE164,
        problemAlertsEnabled: body.problemAlertsEnabled !== false,
        noAnswerAlertsEnabled: body.noAnswerAlertsEnabled !== false,
        preferredSummaryLanguage,
      });

      if (!created) {
        res
          .status(400)
          .json({ ok: false, error: 'Save the elder profile before adding family contacts.' });
        return;
      }
      res.status(201).json({ ok: true, member: created });
    } catch (err) {
      if (handleRouteDbError(res, err)) return;
      res.status(500).json({ ok: false, error: 'Could not add family contact.' });
    }
  });

  router.put('/family/:id', async (req, res) => {
    const memberId = String(req.params.id || '');
    const body = (req.body ?? {}) as Record<string, unknown>;
    const fullName =
      typeof body.fullName === 'string' ? body.fullName.trim().slice(0, 100) : '';
    const relation =
      typeof body.relation === 'string' ? body.relation.trim().slice(0, 60) : '';
    const phoneInput = typeof body.phone === 'string' ? body.phone.trim() : '';
    const preferredSummaryLanguage =
      typeof body.preferredSummaryLanguage === 'string' &&
      normalizeSupportedLanguageCode(body.preferredSummaryLanguage)
        ? body.preferredSummaryLanguage.trim()
        : 'English';

    const phoneE164 = normalizeE164India(phoneInput);
    if (!fullName || !relation || !phoneE164) {
      res.status(400).json({
        ok: false,
        error: 'Valid name, relation, and 10-digit mobile number are required.',
      });
      return;
    }

    try {
      const updated = await updateFamilyMember({
        ownerId: (req as AuthenticatedRequest).authUser!.id,
        id: memberId,
        fullName,
        relation,
        phoneE164,
        problemAlertsEnabled: body.problemAlertsEnabled !== false,
        noAnswerAlertsEnabled: body.noAnswerAlertsEnabled !== false,
        preferredSummaryLanguage,
      });

      if (!updated) {
        res.status(404).json({ ok: false, error: 'Family member not found.' });
        return;
      }
      res.json({ ok: true, member: updated });
    } catch (err) {
      if (handleRouteDbError(res, err)) return;
      res.status(500).json({ ok: false, error: 'Could not update family contact.' });
    }
  });

  router.patch('/family/:id/alert', async (req, res) => {
    const memberId = String(req.params.id || '');
    const field = req.body?.field;
    const value = Boolean(req.body?.value);
    if (field !== 'problem_alerts_enabled' && field !== 'no_answer_alerts_enabled') {
      res.status(400).json({ ok: false, error: 'Invalid alert field.' });
      return;
    }
    try {
      const ok = await toggleFamilyAlert(
        memberId,
        field,
        value,
        (req as AuthenticatedRequest).authUser!.id
      );
      if (!ok) {
        res.status(404).json({ ok: false, error: 'Family member not found.' });
        return;
      }
      res.json({ ok: true });
    } catch (err) {
      if (handleRouteDbError(res, err)) return;
      res.status(500).json({ ok: false, error: 'Could not update alert preference.' });
    }
  });

  router.delete('/family/:id', async (req: AuthenticatedRequest, res) => {
    const memberId = String(req.params.id || '');
    try {
      const ok = await deleteFamilyMember(memberId, req.authUser!.id);
      if (!ok) {
        res.status(404).json({ ok: false, error: 'Family member not found.' });
        return;
      }
      res.json({ ok: true });
    } catch (err) {
      if (handleRouteDbError(res, err)) return;
      res.status(500).json({ ok: false, error: 'Could not remove family contact.' });
    }
  });

  // ---------------------------------------------------------------------------
  // Web Push subscriptions & test alert
  // ---------------------------------------------------------------------------
  router.post('/push/subscribe', async (req, res) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const endpoint = typeof body.endpoint === 'string' ? body.endpoint.trim() : '';
    const p256dh = typeof body.p256dh === 'string' ? body.p256dh.trim() : '';
    const auth = typeof body.auth === 'string' ? body.auth.trim() : '';
    const elderId =
      typeof body.elderId === 'string' && body.elderId.trim() ? body.elderId.trim() : null;
    const userAgent = typeof body.userAgent === 'string' ? body.userAgent.slice(0, 200) : '';

    if (!endpoint || !p256dh || !auth || p256dh.length > 256 || auth.length > 128) {
      res.status(400).json({ ok: false, error: 'Invalid push subscription payload.' });
      return;
    }

    const endpointCheck = validatePushEndpointUrl(endpoint);
    if (!endpointCheck.ok) {
      res.status(400).json({ ok: false, error: endpointCheck.reason });
      return;
    }

    try {
      await upsertPushSubscription({
        ownerId: (req as AuthenticatedRequest).authUser!.id,
        elderId,
        endpoint,
        p256dh,
        auth,
        userAgent,
      });
      res.json({ ok: true });
    } catch (err) {
      if (handleRouteDbError(res, err)) return;
      res.status(500).json({ ok: false, error: 'Could not save push subscription.' });
    }
  });

  router.post('/push/unsubscribe', async (req: AuthenticatedRequest, res) => {
    const endpoint = typeof req.body?.endpoint === 'string' ? req.body.endpoint.trim() : '';
    if (!endpoint) {
      res.status(400).json({ ok: false, error: 'endpoint is required.' });
      return;
    }
    try {
      await deactivatePushSubscription(endpoint, req.authUser!.id);
      res.json({ ok: true });
    } catch (err) {
      if (handleRouteDbError(res, err)) return;
      res.status(500).json({ ok: false, error: 'Could not remove push subscription.' });
    }
  });

  router.post('/push/test', async (req: AuthenticatedRequest, res) => {
    try {
      const ownerId = req.authUser!.id;
      const elder = await getPrimaryElder(ownerId);
      const result = await dispatchLocalPushAlerts({
        elderId: elder?.id ?? null,
        ownerId,
        payload: {
          title: 'YaadSe test alert',
          body: 'Phone notifications are working on this device.',
          tag: `yaadse-test-${Date.now()}`,
          url: '/dashboard/family',
          urgency: 'normal',
          kind: 'test',
        },
      });
      if (result.skipped) {
        res.status(503).json({ ok: false, ...result, error: result.skipped });
        return;
      }
      res.json({ ok: true, ...result });
    } catch (err) {
      if (handleRouteDbError(res, err)) return;
      res.status(500).json({ ok: false, error: 'Could not send test push notification.' });
    }
  });

  // ---------------------------------------------------------------------------
  // Voice preference (saved per family owner for demos, previews, and call metadata)
  // ---------------------------------------------------------------------------
  router.get('/voice-preference', async (req: AuthenticatedRequest, res) => {
    const ownerId = req.authUser!.id;
    try {
      const saved = await getAppConfig<{ speaker?: string; updated_at?: string }>(
        `voice_pref:${ownerId}`
      );
      const speaker =
        saved && typeof saved.speaker === 'string' && isValidBulbulV4Speaker(saved.speaker)
          ? saved.speaker
          : null;
      res.json({
        ok: true,
        speaker,
        defaultSpeaker: DEFAULT_V4_SPEAKER,
        updatedAt: saved?.updated_at ?? null,
      });
    } catch (err) {
      if (handleRouteDbError(res, err)) return;
      res.status(500).json({ ok: false, error: 'Could not load voice preference.' });
    }
  });

  router.put('/voice-preference', async (req: AuthenticatedRequest, res) => {
    const ownerId = req.authUser!.id;
    const rawSpeaker = typeof req.body?.speaker === 'string' ? req.body.speaker.trim() : '';
    if (!rawSpeaker || !isValidBulbulV4Speaker(rawSpeaker)) {
      res.status(400).json({
        ok: false,
        error: 'Please choose a valid voice speaker.',
      });
      return;
    }
    try {
      const updatedAt = new Date().toISOString();
      await setAppConfig(`voice_pref:${ownerId}`, {
        speaker: rawSpeaker,
        updated_at: updatedAt,
      });
      res.json({ ok: true, speaker: rawSpeaker, updatedAt });
    } catch (err) {
      if (handleRouteDbError(res, err)) return;
      res.status(500).json({ ok: false, error: 'Could not save voice preference.' });
    }
  });

  return router;
}
