// Official Sarvam Samvaad Instant Outbound Call client.
// Endpoint: POST https://apps.sarvam.ai/api/outbounds/v1/orgs/:org_id/workspaces/:workspace_id/outbounds
// Header: X-API-Key: <workspace api key>
// Reuses your already published Samvaad agent ("YaadSe") and its connected phone number.
// Never creates a new agent or phone number.

import {
  buildSamvaadOutboundPayload,
  type SamvaadCallVars,
  type SamvaadVarsTarget,
} from './samvaadPayload.ts';

export { buildSamvaadOutboundPayload, type SamvaadCallVars, type SamvaadVarsTarget };

export interface SamvaadConfig {
  apiKey: string;
  orgId: string;
  workspaceId: string;
  appId: string;
  appVersion: number;
  connectionId: string;
  agentPhoneNumber: string;
  webhookId: string | null;
  webhookUrl: string | null;
  varsTarget: SamvaadVarsTarget;
  maxConcurrent: number;
  allowedTestPhone: string | null;
  allowAllPhones: boolean;
}

export function loadSamvaadConfig(): { ok: true; config: SamvaadConfig } | { ok: false; missing: string[] } {
  const apiKey = (
    Deno.env.get('SARVAM_SAMVAAD_API_KEY')?.trim() ||
    Deno.env.get('SARVAM_API_KEY')?.trim() ||
    ''
  );
  const orgId = Deno.env.get('SARVAM_ORG_ID')?.trim() || '';
  const workspaceId = Deno.env.get('SARVAM_WORKSPACE_ID')?.trim() || '';
  const appId = Deno.env.get('SARVAM_AGENT_APP_ID')?.trim() || '';
  const appVersionRaw = Deno.env.get('SARVAM_AGENT_APP_VERSION')?.trim() || '1';
  const connectionId = Deno.env.get('SARVAM_CONNECTION_ID')?.trim() || '';
  const agentPhoneNumber = Deno.env.get('SARVAM_AGENT_PHONE_NUMBER')?.trim() || '';
  const webhookId = Deno.env.get('SARVAM_WEBHOOK_ID')?.trim() || null;
  const webhookUrl = Deno.env.get('SARVAM_WEBHOOK_URL')?.trim() || null;
  // Default to metadata_only because the documented Instant Outbound schema guarantees
  // app_config.{app_id,app_version,connection_config}, user_config.user_phone_number,
  // and webhook_config.{webhook_id|url,metadata}. Opt into initial_agent_variables /
  // app_config / user_config only after confirming your workspace accepts that field.
  const varsTargetRaw = Deno.env.get('SARVAM_VARS_TARGET')?.trim() || 'metadata_only';
  const maxConcurrentRaw = Number(Deno.env.get('SARVAM_MAX_CONCURRENT_CALLS')?.trim() || '1');
  const allowedTestPhone = Deno.env.get('ALLOWED_TEST_PHONE_NUMBER')?.trim() || null;
  const allowAllPhones = Deno.env.get('ALLOW_ALL_PHONE_NUMBERS')?.trim().toLowerCase() === 'true';

  const missing: string[] = [];
  if (!apiKey) missing.push('SARVAM_SAMVAAD_API_KEY (or SARVAM_API_KEY)');
  if (!orgId) missing.push('SARVAM_ORG_ID');
  if (!workspaceId) missing.push('SARVAM_WORKSPACE_ID');
  if (!appId) missing.push('SARVAM_AGENT_APP_ID');
  if (!connectionId) missing.push('SARVAM_CONNECTION_ID');
  if (!agentPhoneNumber) missing.push('SARVAM_AGENT_PHONE_NUMBER');
  if (missing.length > 0) return { ok: false, missing };

  const appVersion = Number.isInteger(Number(appVersionRaw)) && Number(appVersionRaw) >= 1
    ? Number(appVersionRaw)
    : 1;
  const maxConcurrent = Number.isInteger(maxConcurrentRaw) && maxConcurrentRaw >= 1
    ? Math.min(maxConcurrentRaw, 20)
    : 1;
  const varsTarget: SamvaadVarsTarget =
    varsTargetRaw === 'initial_agent_variables' ||
    varsTargetRaw === 'app_config' ||
    varsTargetRaw === 'user_config'
      ? varsTargetRaw
      : 'metadata_only';

  return {
    ok: true,
    config: {
      apiKey,
      orgId,
      workspaceId,
      appId,
      appVersion,
      connectionId,
      agentPhoneNumber,
      webhookId,
      webhookUrl,
      varsTarget,
      maxConcurrent,
      allowedTestPhone,
      allowAllPhones,
    },
  };
}

export function checkTestNumberGuard(
  targetPhoneE164: string,
  config: Pick<SamvaadConfig, 'allowAllPhones' | 'allowedTestPhone'>
): { allowed: true } | { allowed: false; reason: string } {
  if (config.allowAllPhones) return { allowed: true };
  if (!config.allowedTestPhone) {
    return {
      allowed: false,
      reason: 'ALLOWED_TEST_PHONE_NUMBER is not set. Set your test number in Supabase secrets before placing calls.',
    };
  }
  const normalize = (p: string) => p.replace(/\s+/g, '');
  if (normalize(targetPhoneE164) !== normalize(config.allowedTestPhone)) {
    return {
      allowed: false,
      reason: 'Safety guard active: only ALLOWED_TEST_PHONE_NUMBER can be called until ALLOW_ALL_PHONE_NUMBERS=true.',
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
  const url = `https://apps.sarvam.ai/api/outbounds/v1/orgs/${encodeURIComponent(
    config.orgId
  )}/workspaces/${encodeURIComponent(config.workspaceId)}/outbounds`;

  const body = buildSamvaadOutboundPayload({ config, toPhoneE164, vars, metadata });

  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'X-API-Key': config.apiKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    });

    const text = await res.text();
    let parsed: Record<string, unknown> = {};
    try {
      parsed = text ? (JSON.parse(text) as Record<string, unknown>) : {};
    } catch {
      parsed = {};
    }

    if (res.status === 429) {
      return {
        ok: false,
        rateLimited: true,
        status: 429,
        error: 'Samvaad concurrency limit reached (HTTP 429); call queued.',
      };
    }

    if (!res.ok) {
      const detail =
        typeof parsed.detail === 'string'
          ? parsed.detail
          : typeof parsed.message === 'string'
            ? parsed.message
            : `Samvaad HTTP ${res.status}`;
      return {
        ok: false,
        rateLimited: false,
        status: res.status,
        error: detail.slice(0, 300),
      };
    }

    const attemptId = typeof parsed.attempt_id === 'string' ? parsed.attempt_id : '';
    if (!attemptId) {
      return {
        ok: false,
        rateLimited: false,
        status: 502,
        error: 'Samvaad response did not include attempt_id.',
      };
    }

    return { ok: true, attemptId, raw: parsed };
  } catch {
    return {
      ok: false,
      rateLimited: false,
      status: 502,
      error: 'Network error calling Sarvam Samvaad outbound API.',
    };
  }
}

export interface SarvamTranscriptMessage {
  turn_id?: number;
  role?: string;
  content?: string;
  text?: string;
  en_text?: string;
  language_name?: string;
}

// Official Analytics API:
// GET https://apps.sarvam.ai/api/analytics/v1/:org_id/:workspace_id/:app_id/transcripts/:interaction_id
// Header: X-API-Key: <workspace api key>
// interaction_id format: <YYYYMMDD>/<unique-id> (sent URL-encoded as %2F).
export async function fetchSarvamInteractionTranscript(params: {
  interactionId: string;
  appIdOverride?: string | null;
}): Promise<{ ok: true; messages: SarvamTranscriptMessage[] } | { ok: false; error: string }> {
  const apiKey = (
    Deno.env.get('SARVAM_SAMVAAD_API_KEY')?.trim() ||
    Deno.env.get('SARVAM_API_KEY')?.trim() ||
    ''
  );
  const orgId = Deno.env.get('SARVAM_ORG_ID')?.trim() || '';
  const workspaceId = Deno.env.get('SARVAM_WORKSPACE_ID')?.trim() || '';
  const appId = params.appIdOverride?.trim() || Deno.env.get('SARVAM_AGENT_APP_ID')?.trim() || '';

  if (!apiKey || !orgId || !workspaceId || !appId) {
    return {
      ok: false,
      error: 'Missing SARVAM_ORG_ID / SARVAM_WORKSPACE_ID / SARVAM_AGENT_APP_ID / API key for transcript fetch.',
    };
  }

  const url = `https://apps.sarvam.ai/api/analytics/v1/${encodeURIComponent(
    orgId
  )}/${encodeURIComponent(workspaceId)}/${encodeURIComponent(
    appId
  )}/transcripts/${encodeURIComponent(params.interactionId)}`;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10000);
  try {
    const res = await fetch(url, {
      method: 'GET',
      headers: {
        'X-API-Key': apiKey,
      },
      signal: controller.signal,
    });
    if (!res.ok) {
      return { ok: false, error: `Analytics transcript API HTTP ${res.status}` };
    }
    const payload = (await res.json()) as { messages?: unknown };
    const messages = Array.isArray(payload?.messages)
      ? (payload.messages as SarvamTranscriptMessage[])
      : [];
    return { ok: true, messages };
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      return { ok: false, error: 'Analytics transcript API timed out.' };
    }
    return { ok: false, error: 'Network error fetching transcript from Sarvam Analytics API.' };
  } finally {
    clearTimeout(timeout);
  }
}
