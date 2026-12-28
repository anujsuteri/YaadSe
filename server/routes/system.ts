import { Router } from 'express';
import {
  deleteAppConfig,
  getAppConfig,
  setAppConfig,
  type SamvaadScopeOverride,
} from '../store.ts';
import {
  getApiStatusSnapshot,
  isUuid,
  setCachedSamvaadScopeOverride,
} from '../sarvam/config.ts';
import { verifySarvamConnections } from '../sarvam/client.ts';
import { runDueCallsTick } from '../dispatch.ts';
import { verifyCronSecretHeader } from '../security.ts';
import { checkDatabaseHealth, handleRouteDbError } from '../supabase.ts';
import { extractBearerToken, requireAdmin, requireAuth, verifyAccessToken } from '../auth.ts';

export function createSystemRouter(): Router {
  const router = Router();

  router.get('/health', async (_req, res) => {
    const db = await checkDatabaseHealth();
    const ok = db.configured && db.reachable && db.schemaReady;
    res.status(ok ? 200 : 503).json({
      ok,
      databaseConfigured: db.configured,
      databaseReachable: db.reachable,
      schemaReady: db.schemaReady,
      ...(db.error ? { error: db.error } : {}),
    });
  });

  router.get('/status', async (req, res) => {
    const snapshot = await getApiStatusSnapshot();
    const token = extractBearerToken(req);
    const user = token ? await verifyAccessToken(token) : null;
    if (user?.isAdmin) {
      res.json(snapshot);
      return;
    }
    // Non-admin / anonymous callers receive only safe readiness flags (no workspace IDs or secret diagnostics).
    res.json({
      ok: snapshot.ok,
      databaseConfigured: snapshot.databaseConfigured,
      sarvamKeyConfigured: snapshot.sarvamKeyConfigured,
      samvaadConfigured: snapshot.samvaadConfigured,
      samvaadMissing: [],
      webhookTokenConfigured: snapshot.webhookTokenConfigured,
      webhookHmacConfigured: snapshot.webhookHmacConfigured,
      testNumberGuardActive: snapshot.testNumberGuardActive,
      allowedTestPhoneConfigured: snapshot.allowedTestPhoneConfigured,
      cronEnabled: snapshot.cronEnabled,
      vapidConfigured: snapshot.vapidConfigured,
      vapidPublicKey: snapshot.vapidPublicKey,
      vapidMisconfigured: snapshot.vapidMisconfigured,
    });
  });

  // External scheduler endpoint (e.g. pg_cron / cron-job.org), protected by CRON_SECRET.
  router.post('/cron/tick', async (req, res) => {
    const auth = verifyCronSecretHeader(req);
    if (!auth.ok) {
      res.status(auth.status).json({ ok: false, error: auth.reason });
      return;
    }
    try {
      const summary = await runDueCallsTick();
      if (summary.skipped_db_unconfigured) {
        res.status(503).json({
          ok: false,
          code: 'database_not_configured',
          error: 'Online database is not configured yet.',
          summary,
        });
        return;
      }
      res.json({ ok: true, summary });
    } catch (err) {
      if (handleRouteDbError(res, err)) return;
      res.status(500).json({ ok: false, error: 'Scheduled tick failed.' });
    }
  });

  router.post('/sarvam/verify', requireAuth, requireAdmin, async (_req, res) => {
    const report = await verifySarvamConnections();
    res.status(200).json(report);
  });

  // Save non-secret Samvaad workspace IDs (Org UUID, Workspace UUID, App ID) — never accepts API keys.
  router.put('/sarvam/scope', requireAuth, requireAdmin, async (req, res) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const orgId = typeof body.orgId === 'string' ? body.orgId.trim() : '';
    const workspaceId = typeof body.workspaceId === 'string' ? body.workspaceId.trim() : '';
    const appId = typeof body.appId === 'string' ? body.appId.trim().slice(0, 120) : '';
    const appVersionRaw =
      typeof body.appVersion === 'number'
        ? body.appVersion
        : typeof body.appVersion === 'string'
          ? Number(body.appVersion)
          : NaN;

    if (orgId.startsWith('sk_') || workspaceId.startsWith('sk_') || appId.startsWith('sk_')) {
      res.status(400).json({
        ok: false,
        error: 'Do not paste an sk_ API key here. API keys belong only in Secrets (SARVAM_API_KEY).',
      });
      return;
    }

    if (!isUuid(orgId) || !isUuid(workspaceId)) {
      res.status(400).json({
        ok: false,
        error: 'Enter valid UUIDs for both Organization ID and Workspace ID.',
      });
      return;
    }

    try {
      const existing = await getAppConfig<SamvaadScopeOverride>('samvaad_scope');
      const next: SamvaadScopeOverride = {
        orgId,
        workspaceId,
        ...(appId ? { appId } : existing?.appId ? { appId: existing.appId } : {}),
        ...(Number.isInteger(appVersionRaw) && appVersionRaw >= 1
          ? { appVersion: appVersionRaw }
          : existing?.appVersion
            ? { appVersion: existing.appVersion }
            : {}),
        updated_at: new Date().toISOString(),
      };
      await setAppConfig('samvaad_scope', next as Record<string, unknown>);
      setCachedSamvaadScopeOverride(next);
      res.json(await getApiStatusSnapshot());
    } catch (err) {
      if (handleRouteDbError(res, err)) return;
      res.status(500).json({ ok: false, error: 'Could not save workspace IDs.' });
    }
  });

  router.delete('/sarvam/scope', requireAuth, requireAdmin, async (_req, res) => {
    try {
      await deleteAppConfig('samvaad_scope');
      setCachedSamvaadScopeOverride(null);
      res.json(await getApiStatusSnapshot());
    } catch (err) {
      if (handleRouteDbError(res, err)) return;
      res.status(500).json({ ok: false, error: 'Could not reset workspace IDs.' });
    }
  });

  return router;
}
