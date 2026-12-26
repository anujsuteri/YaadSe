import path from 'node:path';
import { Router } from 'express';
import { getDbFilePath, updateDb } from '../store.ts';
import { getApiStatusSnapshot, isUuid } from '../sarvam/config.ts';
import { verifySarvamConnections } from '../sarvam/client.ts';

export function createSystemRouter(): Router {
  const router = Router();

  router.get('/health', (_req, res) => {
    res.json({
      ok: true,
      mode: 'local-json',
      dataFile: path.basename(getDbFilePath()),
    });
  });

  router.get('/status', (_req, res) => {
    res.json(getApiStatusSnapshot());
  });

  router.post('/sarvam/verify', async (_req, res) => {
    const report = await verifySarvamConnections();
    res.status(200).json(report);
  });

  // Save non-secret Samvaad workspace IDs (Org UUID, Workspace UUID, App ID) — never accepts API keys.
  router.put('/sarvam/scope', (req, res) => {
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

    updateDb((db) => {
      db.samvaad_scope = {
        orgId,
        workspaceId,
        ...(appId ? { appId } : db.samvaad_scope?.appId ? { appId: db.samvaad_scope.appId } : {}),
        ...(Number.isInteger(appVersionRaw) && appVersionRaw >= 1
          ? { appVersion: appVersionRaw }
          : db.samvaad_scope?.appVersion
            ? { appVersion: db.samvaad_scope.appVersion }
            : {}),
        updated_at: new Date().toISOString(),
      };
    });

    res.json(getApiStatusSnapshot());
  });

  router.delete('/sarvam/scope', (_req, res) => {
    updateDb((db) => {
      delete db.samvaad_scope;
    });
    res.json(getApiStatusSnapshot());
  });

  return router;
}
