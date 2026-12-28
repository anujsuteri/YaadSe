// Unified Sarvam AI & Samvaad HTTP gateway client.
// Handles authentication headers, timeouts, structured error extraction, and live diagnostics.

import {
  getEffectiveSamvaadScope,
  refreshSamvaadScopeCache,
  getSamvaadApiKey,
  getSamvaadApiKeySource,
  getSarvamApiKey,
  loadSamvaadConfig,
} from './config.ts';

export const SARVAM_CORE_BASE = 'https://api.sarvam.ai';
export const SAMVAAD_APPS_BASE = 'https://apps.sarvam.ai';

export type SarvamClientResult<T> =
  | { ok: true; status: number; data: T }
  | {
      ok: false;
      status: number;
      rateLimited: boolean;
      unauthorized: boolean;
      timedOut: boolean;
      error: string;
    };

function extractErrorDetail(status: number, rawText: string, parsed: Record<string, unknown>): string {
  if (Array.isArray(parsed.detail)) {
    const joined = parsed.detail
      .map((item) => {
        if (item && typeof item === 'object') {
          const rec = item as { loc?: unknown; msg?: unknown };
          const loc = Array.isArray(rec.loc) ? rec.loc.join('.') : '';
          const msg = typeof rec.msg === 'string' ? rec.msg : JSON.stringify(item);
          return loc ? `${loc}: ${msg}` : msg;
        }
        return String(item);
      })
      .join('; ');
    if (joined.trim()) return joined.slice(0, 450);
  }

  const nestedErr = parsed.error as { message?: unknown; data?: { details?: unknown } } | undefined;
  if (nestedErr && typeof nestedErr === 'object') {
    const parts = [
      typeof nestedErr.message === 'string' ? nestedErr.message : '',
      typeof nestedErr.data?.details === 'string' ? nestedErr.data.details : '',
    ].filter(Boolean);
    if (parts.length > 0) return parts.join(' — ').slice(0, 450);
  }

  if (typeof parsed.detail === 'string' && parsed.detail.trim()) {
    return parsed.detail.trim().slice(0, 450);
  }
  if (typeof parsed.message === 'string' && parsed.message.trim()) {
    return parsed.message.trim().slice(0, 450);
  }
  if (rawText.trim()) {
    return rawText.trim().slice(0, 450);
  }
  return `HTTP ${status}`;
}

async function performRequest<T>(params: {
  url: string;
  method: 'GET' | 'POST';
  headers: Record<string, string>;
  body?: string | FormData;
  timeoutMs: number;
}): Promise<SarvamClientResult<T>> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), params.timeoutMs);

  try {
    const res = await fetch(params.url, {
      method: params.method,
      headers: params.headers,
      body: params.body,
      signal: controller.signal,
    });

    const rawText = await res.text();
    let parsed: Record<string, unknown> = {};
    try {
      parsed = rawText ? (JSON.parse(rawText) as Record<string, unknown>) : {};
    } catch {
      parsed = {};
    }

    if (!res.ok) {
      return {
        ok: false,
        status: res.status,
        rateLimited: res.status === 429,
        unauthorized: res.status === 401 || res.status === 403,
        timedOut: false,
        error: extractErrorDetail(res.status, rawText, parsed),
      };
    }

    return {
      ok: true,
      status: res.status,
      data: parsed as T,
    };
  } catch (err) {
    const timedOut = err instanceof Error && err.name === 'AbortError';
    return {
      ok: false,
      status: timedOut ? 504 : 502,
      rateLimited: false,
      unauthorized: false,
      timedOut,
      error: timedOut ? 'Request timed out.' : 'Network error reaching Sarvam API.',
    };
  } finally {
    clearTimeout(timeout);
  }
}

export async function sarvamCoreJson<T>(params: {
  path: string;
  method?: 'GET' | 'POST';
  body?: Record<string, unknown>;
  timeoutMs?: number;
  apiKey?: string;
}): Promise<SarvamClientResult<T>> {
  const apiKey = params.apiKey ?? getSarvamApiKey();
  if (!apiKey) {
    return {
      ok: false,
      status: 503,
      rateLimited: false,
      unauthorized: true,
      timedOut: false,
      error: 'SARVAM_API_KEY is not configured.',
    };
  }
  const headers: Record<string, string> = {
    'api-subscription-key': apiKey,
  };
  if (params.body) headers['Content-Type'] = 'application/json';

  return performRequest<T>({
    url: `${SARVAM_CORE_BASE}${params.path}`,
    method: params.method ?? (params.body ? 'POST' : 'GET'),
    headers,
    body: params.body ? JSON.stringify(params.body) : undefined,
    timeoutMs: params.timeoutMs ?? 18000,
  });
}

export async function sarvamCoreForm<T>(params: {
  path: string;
  formData: FormData;
  timeoutMs?: number;
  apiKey?: string;
}): Promise<SarvamClientResult<T>> {
  const apiKey = params.apiKey ?? getSarvamApiKey();
  if (!apiKey) {
    return {
      ok: false,
      status: 503,
      rateLimited: false,
      unauthorized: true,
      timedOut: false,
      error: 'SARVAM_API_KEY is not configured.',
    };
  }
  return performRequest<T>({
    url: `${SARVAM_CORE_BASE}${params.path}`,
    method: 'POST',
    headers: { 'api-subscription-key': apiKey },
    body: params.formData,
    timeoutMs: params.timeoutMs ?? 20000,
  });
}

export async function samvaadAppsJson<T>(params: {
  path: string;
  method?: 'GET' | 'POST';
  body?: Record<string, unknown>;
  timeoutMs?: number;
  apiKey?: string;
}): Promise<SarvamClientResult<T>> {
  const apiKey = params.apiKey ?? getSamvaadApiKey();
  if (!apiKey) {
    return {
      ok: false,
      status: 503,
      rateLimited: false,
      unauthorized: true,
      timedOut: false,
      error: 'SARVAM_SAMVAAD_API_KEY (or SARVAM_API_KEY) is not configured.',
    };
  }
  const headers: Record<string, string> = {
    'X-API-Key': apiKey,
  };
  if (params.body) headers['Content-Type'] = 'application/json';

  return performRequest<T>({
    url: `${SAMVAAD_APPS_BASE}${params.path}`,
    method: params.method ?? (params.body ? 'POST' : 'GET'),
    headers,
    body: params.body ? JSON.stringify(params.body) : undefined,
    timeoutMs: params.timeoutMs ?? 15000,
  });
}

export interface SarvamVerificationReport {
  ok: boolean;
  checkedAt: string;
  coreApi: {
    ok: boolean;
    status: number;
    message: string;
  };
  samvaadWorkspace: {
    ok: boolean;
    status: number;
    message: string;
    orgId: string | null;
    workspaceId: string | null;
    appId: string | null;
    deploymentCount: number | null;
    webhookCount: number | null;
    webhooks: Array<{ webhook_id: string; name: string; url: string }> | null;
  };
}

/**
 * Live credential & workspace verification:
 * 1) Core Sarvam API (`api.sarvam.ai/translate`) verifies `SARVAM_API_KEY`.
 * 2) Samvaad Workspace (`apps.sarvam.ai/api/app-authoring/v1/orgs/:org_id/workspaces/:workspace_id/deployments`)
 *    verifies that `SARVAM_API_KEY` belongs to the configured `SARVAM_ORG_ID` + `SARVAM_WORKSPACE_ID`.
 * 3) Also checks `GET /api/scheduling/v1/orgs/:org_id/workspaces/:workspace_id/webhooks` for registered webhooks.
 */
export async function verifySarvamConnections(): Promise<SarvamVerificationReport> {
  const coreKey = getSarvamApiKey();
  const samvaadKey = getSamvaadApiKey();
  const samvaadKeySource = getSamvaadApiKeySource();
  const samvaadKeyLabel =
    samvaadKeySource === 'dedicated'
      ? 'SARVAM_SAMVAAD_API_KEY'
      : samvaadKeySource === 'fallback'
        ? 'SARVAM_API_KEY (fallback)'
        : 'SARVAM_SAMVAAD_API_KEY';
  await refreshSamvaadScopeCache();
  const scope = getEffectiveSamvaadScope();
  const orgId = scope.orgId && !scope.orgId.startsWith('sk_') ? scope.orgId : null;
  const workspaceId =
    scope.workspaceId && !scope.workspaceId.startsWith('sk_') ? scope.workspaceId : null;
  const appId = scope.appId && !scope.appId.startsWith('sk_') ? scope.appId : null;
  const checkedAt = new Date().toISOString();

  let coreApi: SarvamVerificationReport['coreApi'];
  if (!coreKey) {
    coreApi = {
      ok: false,
      status: 503,
      message: 'SARVAM_API_KEY is missing from Secrets / server/.env.',
    };
  } else {
    const coreRes = await sarvamCoreJson<{ translated_text?: unknown }>({
      path: '/translate',
      method: 'POST',
      body: {
        input: 'ok',
        source_language_code: 'en-IN',
        target_language_code: 'hi-IN',
        model: 'sarvam-translate:v1',
      },
      timeoutMs: 10000,
      apiKey: coreKey,
    });
    coreApi = coreRes.ok
      ? { ok: true, status: coreRes.status, message: 'SARVAM_API_KEY accepted by api.sarvam.ai.' }
      : {
          ok: false,
          status: coreRes.status,
          message: coreRes.unauthorized
            ? `Key rejected by api.sarvam.ai (${coreRes.error}). Check SARVAM_API_KEY.`
            : `Core API check failed (HTTP ${coreRes.status}: ${coreRes.error}).`,
        };
  }

  if (!samvaadKey) {
    return {
      ok: false,
      checkedAt,
      coreApi,
      samvaadWorkspace: {
        ok: false,
        status: 503,
        message: 'SARVAM_SAMVAAD_API_KEY is missing from Secrets / server/.env.',
        orgId,
        workspaceId,
        appId,
        deploymentCount: null,
        webhookCount: null,
        webhooks: null,
      },
    };
  }

  const samvaadCfg = loadSamvaadConfig();
  if (!samvaadCfg.ok) {
    return {
      ok: false,
      checkedAt,
      coreApi,
      samvaadWorkspace: {
        ok: false,
        status: 400,
        message: samvaadCfg.reason,
        orgId,
        workspaceId,
        appId,
        deploymentCount: null,
        webhookCount: null,
        webhooks: null,
      },
    };
  }

  const depRes = await samvaadAppsJson<unknown>({
    path: `/api/app-authoring/v1/orgs/${encodeURIComponent(
      samvaadCfg.config.orgId
    )}/workspaces/${encodeURIComponent(samvaadCfg.config.workspaceId)}/deployments`,
    method: 'GET',
    timeoutMs: 10000,
    apiKey: samvaadKey,
  });

  let samvaadWorkspace: SarvamVerificationReport['samvaadWorkspace'];
  if (depRes.ok) {
    const depBody = depRes.data as Record<string, unknown>;
    const list = Array.isArray(depRes.data)
      ? depRes.data
      : Array.isArray(depBody?.deployments)
        ? depBody.deployments
        : Array.isArray(depBody?.items)
          ? depBody.items
          : Array.isArray(depBody?.data)
            ? depBody.data
            : [];

    const whRes = await samvaadAppsJson<unknown>({
      path: `/api/scheduling/v1/orgs/${encodeURIComponent(
        samvaadCfg.config.orgId
      )}/workspaces/${encodeURIComponent(samvaadCfg.config.workspaceId)}/webhooks`,
      method: 'GET',
      timeoutMs: 8000,
      apiKey: samvaadKey,
    });
    const whBody = whRes.ok ? (whRes.data as Record<string, unknown>) : null;
    const webhookList = whRes.ok
      ? Array.isArray(whRes.data)
        ? whRes.data
        : Array.isArray(whBody?.webhooks)
          ? whBody.webhooks
          : Array.isArray(whBody?.items)
            ? whBody.items
            : Array.isArray(whBody?.data)
              ? whBody.data
              : []
      : null;

    const webhookSummaries = Array.isArray(webhookList)
      ? webhookList
          .map((item) => {
            if (!item || typeof item !== 'object') return null;
            const rec = item as Record<string, unknown>;
            const id =
              typeof rec.webhook_id === 'string'
                ? rec.webhook_id
                : typeof rec.id === 'string'
                  ? rec.id
                  : '';
            if (!id) return null;
            return {
              webhook_id: id,
              name: typeof rec.name === 'string' ? rec.name : 'Webhook',
              url: typeof rec.url === 'string' ? rec.url : '',
            };
          })
          .filter((x): x is { webhook_id: string; name: string; url: string } => x !== null)
      : null;

    samvaadWorkspace = {
      ok: true,
      status: depRes.status,
      message: `${samvaadKeyLabel} authorized for org & workspace (${list.length} deployment${list.length === 1 ? '' : 's'}${webhookList ? `, ${webhookList.length} webhook${webhookList.length === 1 ? '' : 's'}` : ''} found).`,
      orgId,
      workspaceId,
      appId,
      deploymentCount: list.length,
      webhookCount: webhookList ? webhookList.length : null,
      webhooks: webhookSummaries,
    };
  } else {
    samvaadWorkspace = {
      ok: false,
      status: depRes.status,
      message: depRes.unauthorized
        ? `${samvaadKeyLabel} rejected for workspace "${samvaadCfg.config.workspaceId}" in org "${samvaadCfg.config.orgId}" (${depRes.error}). Add a key created inside that workspace to SARVAM_SAMVAAD_API_KEY.`
        : `Samvaad check failed (HTTP ${depRes.status}: ${depRes.error}).`,
      orgId,
      workspaceId,
      appId,
      deploymentCount: null,
      webhookCount: null,
      webhooks: null,
    };
  }

  return {
    ok: coreApi.ok && samvaadWorkspace.ok,
    checkedAt,
    coreApi,
    samvaadWorkspace,
  };
}
