import { Router } from 'express';
import {
  LOCAL_OWNER_ID,
  newId,
  normalizeE164India,
  readDb,
  updateDb,
  type ElderRecord,
  type FamilyRecord,
} from '../store.ts';
import { normalizeSupportedLanguageCode } from '../sarvam/languages.ts';
import { dispatchLocalPushAlerts } from '../push.ts';
import { isValidTimeHHMM, validatePushEndpointUrl } from '../security.ts';
import { triggerDueCallsCheckSoon } from '../cron.ts';

export function createWorkspaceRouter(): Router {
  const router = Router();

  // ---------------------------------------------------------------------------
  // Elder CRUD
  // ---------------------------------------------------------------------------
  router.get('/elder', (_req, res) => {
    const db = readDb();
    const elder = db.elders[0] ?? null;
    res.json({ ok: true, elder });
  });

  router.put('/elder', (req, res) => {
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

    const saved = updateDb<ElderRecord>((db) => {
      const nowIso = new Date().toISOString();
      const existing = db.elders[0];
      if (existing) {
        const nextConsentAt = consentGiven ? existing.consent_recorded_at ?? nowIso : null;
        existing.display_name = displayName;
        existing.full_name = fullName;
        existing.child_name = childName || 'Family';
        existing.phone_e164 = phoneE164;
        existing.preferred_language = preferredLanguage;
        existing.consent_given = consentGiven;
        existing.consent_recorded_at = nextConsentAt;
        existing.consent_note = consentGiven ? consentNote : null;
        if (hasCallsPaused) {
          existing.calls_paused = callsPausedVal;
          existing.paused_reason = callsPausedVal ? pausedReasonVal : null;
          existing.paused_at = callsPausedVal ? existing.paused_at ?? nowIso : null;
        }
        existing.updated_at = nowIso;
        return existing;
      }

      const record: ElderRecord = {
        id: newId(),
        owner_id: LOCAL_OWNER_ID,
        display_name: displayName,
        full_name: fullName,
        child_name: childName || 'Family',
        phone_e164: phoneE164,
        preferred_language: preferredLanguage,
        timezone: 'Asia/Kolkata',
        consent_given: consentGiven,
        consent_recorded_at: consentGiven ? nowIso : null,
        consent_note: consentGiven ? consentNote : null,
        calls_paused: hasCallsPaused ? callsPausedVal : false,
        paused_reason: hasCallsPaused && callsPausedVal ? pausedReasonVal : null,
        paused_at: hasCallsPaused && callsPausedVal ? nowIso : null,
        created_at: nowIso,
        updated_at: nowIso,
      };
      db.elders.push(record);
      return record;
    });

    if (saved.consent_given && !saved.calls_paused) {
      triggerDueCallsCheckSoon();
    }
    res.json({ ok: true, elder: saved });
  });

  router.post('/elder/resume', (req, res) => {
    const elderId = typeof req.body?.elderId === 'string' ? req.body.elderId.trim() : '';
    const updated = updateDb<ElderRecord | null>((db) => {
      const elder = elderId ? db.elders.find((e) => e.id === elderId) : db.elders[0];
      if (!elder) return null;
      elder.calls_paused = false;
      elder.paused_reason = null;
      elder.paused_at = null;
      elder.updated_at = new Date().toISOString();
      return elder;
    });
    if (!updated) {
      res.status(404).json({ ok: false, error: 'Elder record not found.' });
      return;
    }
    triggerDueCallsCheckSoon();
    res.json({ ok: true, elder: updated });
  });

  // ---------------------------------------------------------------------------
  // Medicines & call times CRUD
  // ---------------------------------------------------------------------------
  router.get('/medicines', (_req, res) => {
    const db = readDb();
    const elder = db.elders[0];
    const medicines = elder
      ? db.medicines.filter((m) => m.elder_id === elder.id && m.is_active)
      : [];
    const rows = medicines.map((m) => ({
      ...m,
      call_times: db.call_times
        .filter((ct) => ct.medicine_id === m.id && ct.is_active)
        .sort((a, b) => a.time_hhmm.localeCompare(b.time_hhmm)),
    }));
    res.json({ ok: true, medicines: rows });
  });

  router.post('/medicines', (req, res) => {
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

    const created = updateDb((db) => {
      const elder = requestedElderId
        ? db.elders.find((e) => e.id === requestedElderId)
        : db.elders[0];
      if (!elder) return null;

      const nowIso = new Date().toISOString();
      const medId = newId();
      const med = {
        id: medId,
        owner_id: LOCAL_OWNER_ID,
        elder_id: elder.id,
        medicine_name: name,
        note,
        is_active: true,
        created_at: nowIso,
        updated_at: nowIso,
      };
      db.medicines.push(med);
      const callTimes = times.map((t) => {
        const ct = {
          id: newId(),
          owner_id: LOCAL_OWNER_ID,
          elder_id: elder.id,
          medicine_id: medId,
          time_hhmm: t,
          is_active: true,
          created_at: nowIso,
        };
        db.call_times.push(ct);
        return ct;
      });
      return { ...med, call_times: callTimes };
    });

    if (!created) {
      res.status(400).json({ ok: false, error: 'Save the elder profile before adding medicines.' });
      return;
    }
    triggerDueCallsCheckSoon();
    res.status(201).json({ ok: true, medicine: created });
  });

  router.put('/medicines/:id', (req, res) => {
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

    const updated = updateDb((db) => {
      const med = db.medicines.find((m) => m.id === medId && m.is_active);
      if (!med) return null;
      const nowIso = new Date().toISOString();
      med.medicine_name = name;
      med.note = note;
      med.updated_at = nowIso;

      db.call_times = db.call_times.filter((ct) => ct.medicine_id !== medId);
      const callTimes = times.map((t) => {
        const ct = {
          id: newId(),
          owner_id: LOCAL_OWNER_ID,
          elder_id: med.elder_id,
          medicine_id: medId,
          time_hhmm: t,
          is_active: true,
          created_at: nowIso,
        };
        db.call_times.push(ct);
        return ct;
      });
      return { ...med, call_times: callTimes };
    });

    if (!updated) {
      res.status(404).json({ ok: false, error: 'Medicine not found.' });
      return;
    }
    triggerDueCallsCheckSoon();
    res.json({ ok: true, medicine: updated });
  });

  router.delete('/medicines/:id', (req, res) => {
    const medId = String(req.params.id || '');
    const removed = updateDb<boolean>((db) => {
      const med = db.medicines.find((m) => m.id === medId && m.is_active);
      if (!med) return false;
      med.is_active = false;
      med.updated_at = new Date().toISOString();
      for (const ct of db.call_times) {
        if (ct.medicine_id === medId) ct.is_active = false;
      }
      return true;
    });
    if (!removed) {
      res.status(404).json({ ok: false, error: 'Medicine not found.' });
      return;
    }
    res.json({ ok: true });
  });

  router.delete('/schedule', (req, res) => {
    const clearElder =
      req.query.clearElder === 'true' ||
      (req.body && typeof req.body === 'object' && (req.body as Record<string, unknown>).clearElder === true);

    const result = updateDb<{ removedMedicines: number; clearedElder: boolean }>((db) => {
      const elder = db.elders[0];
      if (!elder) {
        return { removedMedicines: 0, clearedElder: false };
      }

      let removedMedicines = 0;
      const nowIso = new Date().toISOString();
      for (const med of db.medicines) {
        if (med.elder_id === elder.id && med.is_active) {
          med.is_active = false;
          med.updated_at = nowIso;
          removedMedicines++;
        }
      }
      for (const ct of db.call_times) {
        if (ct.elder_id === elder.id && ct.is_active) {
          ct.is_active = false;
        }
      }

      let clearedElder = false;
      if (clearElder) {
        db.elders = db.elders.filter((e) => e.id !== elder.id);
        db.medicines = db.medicines.filter((m) => m.elder_id !== elder.id);
        db.call_times = db.call_times.filter((ct) => ct.elder_id !== elder.id);
        clearedElder = true;
      }

      return { removedMedicines, clearedElder };
    });

    res.json({ ok: true, ...result });
  });

  // ---------------------------------------------------------------------------
  // Health issues
  // ---------------------------------------------------------------------------
  router.get('/health-issues', (_req, res) => {
    const db = readDb();
    const issues = [...db.health_issues]
      .sort((a, b) => b.reported_at.localeCompare(a.reported_at))
      .slice(0, 30);
    res.json({ ok: true, issues });
  });

  router.post('/health-issues/:id/resolve', (req, res) => {
    const issueId = String(req.params.id || '');
    const updated = updateDb<boolean>((db) => {
      const issue = db.health_issues.find((i) => i.id === issueId);
      if (!issue) return false;
      issue.status = 'resolved';
      issue.resolved_at = new Date().toISOString();
      issue.resolution_note = 'Marked resolved by family.';
      return true;
    });
    if (!updated) {
      res.status(404).json({ ok: false, error: 'Issue not found.' });
      return;
    }
    res.json({ ok: true });
  });

  // ---------------------------------------------------------------------------
  // Family contacts CRUD
  // ---------------------------------------------------------------------------
  router.get('/family', (_req, res) => {
    const db = readDb();
    const elder = db.elders[0];
    const members = elder
      ? db.family
          .filter((f) => f.elder_id === elder.id)
          .sort((a, b) => a.created_at.localeCompare(b.created_at))
      : [];
    res.json({ ok: true, family: members });
  });

  router.post('/family', (req, res) => {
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

    const created = updateDb<FamilyRecord | null>((db) => {
      const elder = db.elders[0];
      if (!elder) return null;
      const nowIso = new Date().toISOString();
      const row: FamilyRecord = {
        id: newId(),
        owner_id: LOCAL_OWNER_ID,
        elder_id: elder.id,
        full_name: fullName,
        relation,
        phone_e164: phoneE164,
        problem_alerts_enabled: body.problemAlertsEnabled !== false,
        no_answer_alerts_enabled: body.noAnswerAlertsEnabled !== false,
        notification_status: 'pending',
        preferred_summary_language: preferredSummaryLanguage,
        created_at: nowIso,
        updated_at: nowIso,
      };
      db.family.push(row);
      return row;
    });

    if (!created) {
      res
        .status(400)
        .json({ ok: false, error: 'Save the elder profile before adding family contacts.' });
      return;
    }
    res.status(201).json({ ok: true, member: created });
  });

  router.put('/family/:id', (req, res) => {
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

    const updated = updateDb<FamilyRecord | null>((db) => {
      const row = db.family.find((f) => f.id === memberId);
      if (!row) return null;
      row.full_name = fullName;
      row.relation = relation;
      row.phone_e164 = phoneE164;
      row.problem_alerts_enabled = body.problemAlertsEnabled !== false;
      row.no_answer_alerts_enabled = body.noAnswerAlertsEnabled !== false;
      row.preferred_summary_language = preferredSummaryLanguage;
      row.updated_at = new Date().toISOString();
      return row;
    });

    if (!updated) {
      res.status(404).json({ ok: false, error: 'Family member not found.' });
      return;
    }
    res.json({ ok: true, member: updated });
  });

  router.patch('/family/:id/alert', (req, res) => {
    const memberId = String(req.params.id || '');
    const field = req.body?.field;
    const value = Boolean(req.body?.value);
    if (field !== 'problem_alerts_enabled' && field !== 'no_answer_alerts_enabled') {
      res.status(400).json({ ok: false, error: 'Invalid alert field.' });
      return;
    }
    const ok = updateDb<boolean>((db) => {
      const row = db.family.find((f) => f.id === memberId);
      if (!row) return false;
      if (field === 'problem_alerts_enabled') {
        row.problem_alerts_enabled = value;
      } else {
        row.no_answer_alerts_enabled = value;
      }
      row.updated_at = new Date().toISOString();
      return true;
    });
    if (!ok) {
      res.status(404).json({ ok: false, error: 'Family member not found.' });
      return;
    }
    res.json({ ok: true });
  });

  router.delete('/family/:id', (req, res) => {
    const memberId = String(req.params.id || '');
    const ok = updateDb<boolean>((db) => {
      const before = db.family.length;
      db.family = db.family.filter((f) => f.id !== memberId);
      return db.family.length < before;
    });
    if (!ok) {
      res.status(404).json({ ok: false, error: 'Family member not found.' });
      return;
    }
    res.json({ ok: true });
  });

  // ---------------------------------------------------------------------------
  // Web Push subscriptions & test alert
  // ---------------------------------------------------------------------------
  router.post('/push/subscribe', (req, res) => {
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

    updateDb((db) => {
      const existing = db.push_subscriptions.find((s) => s.endpoint === endpoint);
      if (existing) {
        existing.p256dh = p256dh;
        existing.auth = auth;
        existing.elder_id = elderId ?? db.elders[0]?.id ?? null;
        existing.user_agent = userAgent;
        existing.is_active = true;
        existing.last_error = null;
        return;
      }
      db.push_subscriptions.push({
        id: newId(),
        owner_id: LOCAL_OWNER_ID,
        elder_id: elderId ?? db.elders[0]?.id ?? null,
        endpoint,
        p256dh,
        auth,
        user_agent: userAgent,
        is_active: true,
        last_error: null,
        created_at: new Date().toISOString(),
      });
    });

    res.json({ ok: true });
  });

  router.post('/push/unsubscribe', (req, res) => {
    const endpoint = typeof req.body?.endpoint === 'string' ? req.body.endpoint.trim() : '';
    if (!endpoint) {
      res.status(400).json({ ok: false, error: 'endpoint is required.' });
      return;
    }
    updateDb((db) => {
      const sub = db.push_subscriptions.find((s) => s.endpoint === endpoint);
      if (sub) sub.is_active = false;
    });
    res.json({ ok: true });
  });

  router.post('/push/test', async (_req, res) => {
    const db = readDb();
    const elder = db.elders[0];
    const result = await dispatchLocalPushAlerts({
      elderId: elder?.id ?? null,
      payload: {
        title: 'YaadSe test alert',
        body: 'Phone notifications are working on this device.',
        tag: `yaadse-test-${Date.now()}`,
        url: '/family',
        urgency: 'normal',
        kind: 'test',
      },
    });
    if (result.skipped) {
      res.status(503).json({ ok: false, ...result, error: result.skipped });
      return;
    }
    res.json({ ok: true, ...result });
  });

  return router;
}
