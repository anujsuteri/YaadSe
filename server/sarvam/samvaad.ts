// Official Sarvam Samvaad Instant Outbound Call & Analytics transcript client.
// Outbounds: POST /api/outbounds/v1/orgs/:org_id/workspaces/:workspace_id/outbounds
// Analytics: GET  /api/analytics/v1/:org_id/:workspace_id/:app_id/transcripts/:interaction_id

import {
  getEffectiveSamvaadScope,
  getSarvamApiKey,
  loadSamvaadConfig,
  type SamvaadConfig,
} from './config.ts';
import { samvaadAppsJson } from './client.ts';
import {
  buildSamvaadOutboundPayload,
  type SamvaadCallVars,
  type SamvaadVarsTarget,
} from './samvaadPayload.ts';

export {
  loadSamvaadConfig,
  buildSamvaadOutboundPayload,
  type SamvaadConfig,
  type SamvaadCallVars,
  type SamvaadVarsTarget,
};

export function checkTestNumberGuard(
  targetPhoneE164: string,
  config: Pick<SamvaadConfig, 'allowAllPhones' | 'allowedTestPhone'>
): { allowed: true } | { allowed: false; reason: string } {
  if (config.allowAllPhones) return { allowed: true };
  if (!config.allowedTestPhone) {
    return {
      allowed: false,
      reason:
        'ALLOWED_TEST_PHONE_NUMBER is not set. Add your test number in Secrets or server/.env before placing calls.',
    };
  }
  const normalize = (p: string) => p.replace(/\s+/g, '');
  if (normalize(targetPhoneE164) !== normalize(config.allowedTestPhone)) {
    return {
      allowed: false,
      reason:
        'Safety guard active: only ALLOWED_TEST_PHONE_NUMBER can be called until ALLOW_ALL_PHONE_NUMBERS=true.',
    };
  }
  return { allowed: true };
}

export async function placeSamvaadOutboundCall(params: {
  config: SamvaadConfig;
  toPhoneE164: string;
  vars: SamvaadCallVars;
  metadata: Record<string, string | number | boolean | null>;
}): Promise<
  | { ok: true; attemptId: string; raw: Record<string, unknown> }
  | { ok: false; rateLimited: boolean; status: number; error: string }
> {
  const { config, toPhoneE164, vars, metadata } = params;
  const body = buildSamvaadOutboundPayload({ config, toPhoneE164, vars, metadata });

  const res = await samvaadAppsJson<Record<string, unknown>>({
    path: `/api/outbounds/v1/orgs/${encodeURIComponent(
      config.orgId
    )}/workspaces/${encodeURIComponent(config.workspaceId)}/outbounds`,
    method: 'POST',
    body,
    apiKey: config.apiKey,
    timeoutMs: 15000,
  });

  if (!res.ok) {
    if (res.rateLimited) {
      return {
        ok: false,
        rateLimited: true,
        status: 429,
        error: 'Samvaad concurrency limit reached (HTTP 429); call queued.',
      };
    }

    const detail = res.unauthorized
      ? `Samvaad HTTP ${res.status} (${res.error}): Key rejected for org="${config.orgId}" workspace="${config.workspaceId}".`
      : res.error;

    return {
      ok: false,
      rateLimited: false,
      status: res.status,
      error: detail.slice(0, 450),
    };
  }

  const attemptId = typeof res.data.attempt_id === 'string' ? res.data.attempt_id : '';
  if (!attemptId) {
    return {
      ok: false,
      rateLimited: false,
      status: 502,
      error: 'Samvaad response did not include attempt_id.',
    };
  }

  return { ok: true, attemptId, raw: res.data };
}

export interface SarvamTranscriptMessage {
  turn_id?: number;
  role?: string;
  content?: string;
  text?: string;
  en_text?: string;
  language_name?: string;
}

export async function fetchSarvamInteractionTranscript(params: {
  interactionId: string;
  appIdOverride?: string | null;
}): Promise<{ ok: true; messages: SarvamTranscriptMessage[] } | { ok: false; error: string }> {
  const apiKey = getSarvamApiKey();
  const scope = getEffectiveSamvaadScope();
  const orgId = scope.orgId;
  const workspaceId = scope.workspaceId;
  const appId = params.appIdOverride?.trim() || scope.appId;

  if (!apiKey || !orgId || !workspaceId || !appId) {
    return {
      ok: false,
      error:
        'Missing SARVAM_API_KEY / SARVAM_ORG_ID / SARVAM_WORKSPACE_ID / SARVAM_AGENT_APP_ID for transcript fetch.',
    };
  }

  const res = await samvaadAppsJson<{ messages?: unknown }>({
    path: `/api/analytics/v1/${encodeURIComponent(orgId)}/${encodeURIComponent(
      workspaceId
    )}/${encodeURIComponent(appId)}/transcripts/${encodeURIComponent(params.interactionId)}`,
    method: 'GET',
    apiKey,
    timeoutMs: 10000,
  });

  if (!res.ok) {
    return { ok: false, error: `Analytics transcript API HTTP ${res.status}: ${res.error}` };
  }

  const messages = Array.isArray(res.data?.messages)
    ? (res.data.messages as SarvamTranscriptMessage[])
    : [];
  return { ok: true, messages };
}
