// Latest Sarvam Samvaad (Voice Agents) API client — built from scratch per docs.sarvam.ai.
//
// Base URL: https://apps.sarvam.ai
// Auth header: X-API-Key: <workspace API key>
//
// Endpoints implemented:
//   POST /api/outbounds/v1/orgs/{org_id}/workspaces/{workspace_id}/outbounds
//   GET  /api/analytics/v1/{org_id}/{workspace_id}/{app_id}/attempts
//   GET  /api/analytics/v1/{org_id}/{workspace_id}/{app_id}/transcripts/{interaction_id}
//   GET  /api/analytics/v1/{org_id}/{workspace_id}/{app_id}/interactions
//   GET  /api/app-authoring/v1/orgs/{org_id}/workspaces/{workspace_id}/deployments
//   GET  /api/scheduling/v1/orgs/{org_id}/workspaces/{workspace_id}/webhooks

import {
  appendWebhookToken,
  getEffectiveSamvaadScope,
  getSamvaadApiKey,
  loadSamvaadConfig,
  resolveFallbackWebhookUrl,
  type SamvaadConfig,
} from './config.ts';
import { samvaadAppsJson } from './client.ts';

export { loadSamvaadConfig, type SamvaadConfig };

export type SamvaadVarsTarget =
  | 'metadata_only'
  | 'initial_agent_variables'
  | 'user_initial_agent_variables'
  | 'app_config'
  | 'user_config';

export interface SamvaadCallVars {
  elder_name: string;
  child_name: string;
  medicine_name: string;
  medicine_note: string;
  preferred_language: string;
  last_problem: string;
}

export interface SamvaadPayloadConfig {
  appId: string;
  appVersion: number;
  connectionId: string;
  agentPhoneNumber: string;
  webhookId: string | null;
  webhookUrl: string | null;
  varsTarget: SamvaadVarsTarget;
}

export interface SamvaadOutboundPayload {
  app_config: {
    app_id: string;
    app_version: number;
    connection_config: {
      connection_id: string;
      agent_phone_number: string;
    };
    initial_agent_variables?: SamvaadCallVars;
    agent_variables?: SamvaadCallVars;
  };
  user_config: {
    user_phone_number: string;
    initial_agent_variables?: SamvaadCallVars;
    agent_variables?: SamvaadCallVars;
  };
  webhook_config?: {
    webhook_id?: string;
    url?: string;
    metadata: Record<string, string | number | boolean | null>;
  };
}

/**
 * Builds the latest documented Instant Outbound payload:
 * - `connection_config` (`connection_id`, `agent_phone_number`) lives inside `app_config`
 * - `user_config` carries `user_phone_number`
 * - `webhook_config` sets EITHER `webhook_id` (signed reusable config) OR `url` (mutually exclusive)
 */
export function buildSamvaadOutboundPayload(params: {
  config: SamvaadPayloadConfig;
  toPhoneE164: string;
  vars: SamvaadCallVars;
  metadata: Record<string, string | number | boolean | null>;
}): SamvaadOutboundPayload {
  const { config, toPhoneE164, vars, metadata } = params;

  const appConfig: SamvaadOutboundPayload['app_config'] = {
    app_id: config.appId,
    app_version: config.appVersion,
    connection_config: {
      connection_id: config.connectionId,
      agent_phone_number: config.agentPhoneNumber,
    },
  };

  if (config.varsTarget === 'initial_agent_variables') {
    appConfig.initial_agent_variables = vars;
  } else if (config.varsTarget === 'app_config') {
    appConfig.agent_variables = vars;
  }

  const userConfig: SamvaadOutboundPayload['user_config'] = {
    user_phone_number: toPhoneE164,
  };
  if (config.varsTarget === 'user_initial_agent_variables') {
    userConfig.initial_agent_variables = vars;
  } else if (config.varsTarget === 'user_config') {
    userConfig.agent_variables = vars;
  }

  const payload: SamvaadOutboundPayload = {
    app_config: appConfig,
    user_config: userConfig,
  };

  if (config.webhookUrl) {
    // Sarvam's live Instant Outbound schema currently requires webhook_config.url whenever
    // webhook_config is provided, so prefer the resolved HTTPS URL over webhook_id-only.
    payload.webhook_config = {
      url: config.webhookUrl,
      metadata: {
        ...vars,
        ...metadata,
      },
    };
  } else if (config.webhookId) {
    payload.webhook_config = {
      webhook_id: config.webhookId,
      metadata: {
        ...vars,
        ...metadata,
      },
    };
  }

  return payload;
}

function extractWebhookHttpsUrl(record: Record<string, unknown> | undefined): string {
  if (!record) return '';
  for (const key of ['url', 'webhook_url', 'endpoint_url', 'callback_url', 'target_url']) {
    const val = record[key];
    if (typeof val === 'string' && val.trim().toLowerCase().startsWith('https://')) {
      return val.trim();
    }
  }
  return '';
}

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
  const endpointPath = `/api/outbounds/v1/orgs/${encodeURIComponent(
    config.orgId
  )}/workspaces/${encodeURIComponent(config.workspaceId)}/outbounds`;

  let activeConfig: SamvaadConfig = { ...config };
  let body = buildSamvaadOutboundPayload({ config: activeConfig, toPhoneE164, vars, metadata });

  let res = await samvaadAppsJson<Record<string, unknown>>({
    path: endpointPath,
    method: 'POST',
    body: body as unknown as Record<string, unknown>,
    apiKey: activeConfig.apiKey,
    timeoutMs: 15000,
  });

  // Live Instant Outbound schema requires `webhook_config.url` whenever `webhook_config` is sent.
  // If Sarvam returns 422 requiring `webhook_config.url`, resolve an HTTPS URL from:
  // (1) configured webhookUrl, (2) stored webhook lookup, (3) APP_URL/PUBLIC_APP_URL/VERCEL_URL,
  // or retry once without webhook_config so the call can still proceed (Analytics reconciles outcome).
  if (!res.ok && res.status === 422 && /webhook_config\.url/i.test(res.error)) {
    let resolvedUrl = activeConfig.webhookUrl?.trim() || '';
    const token = process.env.WEBHOOK_SECRET_TOKEN?.trim().replace(/^['"]|['"]$/g, '') || '';

    if (!resolvedUrl && activeConfig.webhookId) {
      const whLookup = await listSamvaadWebhooks({
        orgId: activeConfig.orgId,
        workspaceId: activeConfig.workspaceId,
        apiKey: activeConfig.apiKey,
      });
      if (whLookup.ok) {
        const matched = whLookup.webhooks.find(
          (w) => w.webhook_id === activeConfig.webhookId || w.id === activeConfig.webhookId
        );
        resolvedUrl = extractWebhookHttpsUrl(matched);
      }
    }

    if (!resolvedUrl) {
      resolvedUrl = resolveFallbackWebhookUrl() || '';
    }

    if (resolvedUrl && token) {
      resolvedUrl = appendWebhookToken(resolvedUrl, token);
    }

    if (resolvedUrl && resolvedUrl !== body.webhook_config?.url) {
      activeConfig = { ...activeConfig, webhookId: null, webhookUrl: resolvedUrl };
      body = buildSamvaadOutboundPayload({
        config: activeConfig,
        toPhoneE164,
        vars,
        metadata,
      });
      res = await samvaadAppsJson<Record<string, unknown>>({
        path: endpointPath,
        method: 'POST',
        body: body as unknown as Record<string, unknown>,
        apiKey: activeConfig.apiKey,
        timeoutMs: 15000,
      });
    } else if (body.webhook_config) {
      activeConfig = { ...activeConfig, webhookId: null, webhookUrl: null };
      const withoutWebhook: SamvaadOutboundPayload = {
        app_config: body.app_config,
        user_config: body.user_config,
      };
      console.warn(
        '[yaadse] Samvaad rejected webhook_config.url; retrying outbound call without webhook_config (outcomes will sync via Analytics reconciliation). Set SARVAM_WEBHOOK_URL or APP_URL in Secrets for instant callbacks.'
      );
      res = await samvaadAppsJson<Record<string, unknown>>({
        path: endpointPath,
        method: 'POST',
        body: withoutWebhook as unknown as Record<string, unknown>,
        apiKey: activeConfig.apiKey,
        timeoutMs: 15000,
      });
    }
  }

  // If Sarvam rejects variable placement (422 mentioning initial_agent_variables / agent_variables / extra inputs),
  // gracefully try alternative variable targets before falling back to metadata_only.
  if (
    !res.ok &&
    res.status === 422 &&
    /(initial_agent_variables|agent_variables|extra_forbidden|extra inputs)/i.test(res.error)
  ) {
    const candidates: SamvaadVarsTarget[] = [
      'initial_agent_variables',
      'user_initial_agent_variables',
      'user_config',
      'app_config',
      'metadata_only',
    ].filter((t): t is SamvaadVarsTarget => t !== activeConfig.varsTarget);

    for (const nextTarget of candidates) {
      console.warn(
        `[yaadse] Samvaad 422 on varsTarget=${activeConfig.varsTarget} (${res.error.slice(0, 180)}); retrying with varsTarget=${nextTarget}.`
      );
      activeConfig = { ...activeConfig, varsTarget: nextTarget };
      const retryBody = buildSamvaadOutboundPayload({
        config: activeConfig,
        toPhoneE164,
        vars,
        metadata,
      });
      res = await samvaadAppsJson<Record<string, unknown>>({
        path: endpointPath,
        method: 'POST',
        body: retryBody as unknown as Record<string, unknown>,
        apiKey: activeConfig.apiKey,
        timeoutMs: 15000,
      });
      if (res.ok || res.status !== 422) break;
    }
  }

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
  const apiKey = getSamvaadApiKey();
  const scope = getEffectiveSamvaadScope();
  const orgId = scope.orgId;
  const workspaceId = scope.workspaceId;
  const appId = params.appIdOverride?.trim() || scope.appId;

  if (!apiKey || !orgId || !workspaceId || !appId) {
    return {
      ok: false,
      error:
        'Missing SARVAM_SAMVAAD_API_KEY / SARVAM_ORG_ID / SARVAM_WORKSPACE_ID / SARVAM_AGENT_APP_ID for transcript fetch.',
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

export async function listSamvaadInteractions(params?: {
  limit?: number;
  includeTranscript?: boolean;
  appIdOverride?: string | null;
  startDatetime?: string;
  endDatetime?: string;
}): Promise<{ ok: true; interactions: Record<string, unknown>[] } | { ok: false; status: number; error: string }> {
  const apiKey = getSamvaadApiKey();
  const scope = getEffectiveSamvaadScope();
  const appId = params?.appIdOverride?.trim() || scope.appId;

  if (!apiKey || !scope.orgId || !scope.workspaceId || !appId) {
    return {
      ok: false,
      status: 400,
      error:
        'Missing SARVAM_SAMVAAD_API_KEY / SARVAM_ORG_ID / SARVAM_WORKSPACE_ID / SARVAM_AGENT_APP_ID.',
    };
  }

  const now = new Date();
  const startDt = params?.startDatetime || new Date(now.getTime() - 24 * 60 * 60 * 1000).toISOString();
  const endDt = params?.endDatetime || new Date(now.getTime() + 5 * 60 * 1000).toISOString();

  const qs = new URLSearchParams();
  qs.set('start_datetime', startDt);
  qs.set('end_datetime', endDt);
  if (params?.includeTranscript) qs.set('include_transcript', 'true');
  if (params?.limit && Number.isInteger(params.limit) && params.limit > 0) {
    qs.set('limit', String(Math.min(params.limit, 100)));
  }
  const suffix = `?${qs.toString()}`;

  const res = await samvaadAppsJson<{
    interactions?: unknown[];
    items?: unknown[];
    data?: unknown[];
  }>({
    path: `/api/analytics/v1/${encodeURIComponent(scope.orgId)}/${encodeURIComponent(
      scope.workspaceId
    )}/${encodeURIComponent(appId)}/interactions${suffix}`,
    method: 'GET',
    apiKey,
    timeoutMs: 10000,
  });

  if (!res.ok) {
    return { ok: false, status: res.status, error: res.error };
  }

  const list = Array.isArray(res.data?.interactions)
    ? res.data.interactions
    : Array.isArray(res.data?.items)
      ? res.data.items
      : Array.isArray(res.data?.data)
        ? res.data.data
        : [];
  return { ok: true, interactions: list as Record<string, unknown>[] };
}

export async function listSamvaadAttempts(params?: {
  limit?: number;
  appIdOverride?: string | null;
  startDatetime?: string;
  endDatetime?: string;
}): Promise<{ ok: true; attempts: Record<string, unknown>[] } | { ok: false; status: number; error: string }> {
  const apiKey = getSamvaadApiKey();
  const scope = getEffectiveSamvaadScope();
  const appId = params?.appIdOverride?.trim() || scope.appId;

  if (!apiKey || !scope.orgId || !scope.workspaceId || !appId) {
    return {
      ok: false,
      status: 400,
      error:
        'Missing SARVAM_SAMVAAD_API_KEY / SARVAM_ORG_ID / SARVAM_WORKSPACE_ID / SARVAM_AGENT_APP_ID.',
    };
  }

  const now = new Date();
  const startDt = params?.startDatetime || new Date(now.getTime() - 24 * 60 * 60 * 1000).toISOString();
  const endDt = params?.endDatetime || new Date(now.getTime() + 5 * 60 * 1000).toISOString();

  const qs = new URLSearchParams();
  qs.set('start_datetime', startDt);
  qs.set('end_datetime', endDt);
  if (params?.limit && Number.isInteger(params.limit) && params.limit > 0) {
    qs.set('limit', String(Math.min(params.limit, 100)));
  }
  const suffix = `?${qs.toString()}`;

  const res = await samvaadAppsJson<{
    attempts?: unknown[];
    items?: unknown[];
    data?: unknown[];
  }>({
    path: `/api/analytics/v1/${encodeURIComponent(scope.orgId)}/${encodeURIComponent(
      scope.workspaceId
    )}/${encodeURIComponent(appId)}/attempts${suffix}`,
    method: 'GET',
    apiKey,
    timeoutMs: 10000,
  });

  if (!res.ok) {
    return { ok: false, status: res.status, error: res.error };
  }

  const list = Array.isArray(res.data?.attempts)
    ? res.data.attempts
    : Array.isArray(res.data?.items)
      ? res.data.items
      : Array.isArray(res.data?.data)
        ? res.data.data
        : [];
  return { ok: true, attempts: list as Record<string, unknown>[] };
}

export async function listSamvaadWebhooks(params: {
  orgId: string;
  workspaceId: string;
  apiKey?: string;
}): Promise<{ ok: true; webhooks: Record<string, unknown>[] } | { ok: false; status: number; error: string }> {
  const res = await samvaadAppsJson<unknown>({
    path: `/api/scheduling/v1/orgs/${encodeURIComponent(
      params.orgId
    )}/workspaces/${encodeURIComponent(params.workspaceId)}/webhooks`,
    method: 'GET',
    apiKey: params.apiKey,
    timeoutMs: 10000,
  });

  if (!res.ok) {
    return { ok: false, status: res.status, error: res.error };
  }

  const body = res.data as Record<string, unknown>;
  const list = Array.isArray(res.data)
    ? res.data
    : Array.isArray(body?.webhooks)
      ? body.webhooks
      : Array.isArray(body?.items)
        ? body.items
        : Array.isArray(body?.data)
          ? body.data
          : [];
  return { ok: true, webhooks: list as Record<string, unknown>[] };
}

export interface SamvaadAgentVoiceInfo {
  speaker: string | null;
  model: string | null;
  perLanguageVoices: Record<string, string>;
  sourceEndpoint: string | null;
}

function extractVoiceFieldsDeep(
  input: unknown,
  found: {
    speaker: string | null;
    model: string | null;
    perLanguageVoices: Record<string, string>;
  },
  depth = 0
): void {
  if (!input || typeof input !== 'object' || depth > 8) return;
  if (Array.isArray(input)) {
    for (const item of input) extractVoiceFieldsDeep(item, found, depth + 1);
    return;
  }
  const obj = input as Record<string, unknown>;
  for (const [rawKey, val] of Object.entries(obj)) {
    const k = rawKey.toLowerCase();
    // Never touch secret/prompt/key fields
    if (/key|secret|token|password|prompt|instruction/.test(k)) continue;

    if (typeof val === 'string' && val.trim()) {
      const v = val.trim();
      if (
        !found.speaker &&
        /^(speaker|speaker_id|voice|voice_id|tts_speaker|default_speaker|default_voice|bulbul_speaker)$/.test(k) &&
        /^[a-z0-9_-]{2,64}$/i.test(v)
      ) {
        found.speaker = v;
      }
      if (
        !found.model &&
        /^(tts_model|voice_model|speech_model)$/.test(k) &&
        /bulbul/i.test(v)
      ) {
        found.model = v;
      }
      if (
        !found.model &&
        k === 'model' &&
        /bulbul/i.test(v)
      ) {
        found.model = v;
      }
    } else if (val && typeof val === 'object') {
      if (/per_language|language_voice|voice_map|speaker_map/.test(k) && !Array.isArray(val)) {
        for (const [langCode, speakerVal] of Object.entries(val as Record<string, unknown>)) {
          if (typeof speakerVal === 'string' && /^[a-z0-9_-]{2,64}$/i.test(speakerVal.trim())) {
            found.perLanguageVoices[langCode.toLowerCase()] = speakerVal.trim();
          }
        }
      }
      extractVoiceFieldsDeep(val, found, depth + 1);
    }
  }
}

export async function fetchSamvaadAgentVoice(): Promise<SamvaadAgentVoiceInfo> {
  const empty: SamvaadAgentVoiceInfo = {
    speaker: null,
    model: null,
    perLanguageVoices: {},
    sourceEndpoint: null,
  };

  const loaded = loadSamvaadConfig();
  if (!loaded.ok) return empty;
  const { apiKey, orgId, workspaceId, appId, appVersion } = loaded.config;
  if (!apiKey || !orgId || !workspaceId || !appId) return empty;

  const candidates = [
    `/api/app-authoring/v1/orgs/${encodeURIComponent(orgId)}/workspaces/${encodeURIComponent(workspaceId)}/apps/${encodeURIComponent(appId)}/versions/${encodeURIComponent(String(appVersion))}`,
    `/api/app-authoring/v1/orgs/${encodeURIComponent(orgId)}/workspaces/${encodeURIComponent(workspaceId)}/apps/${encodeURIComponent(appId)}`,
    `/api/app-authoring/v1/orgs/${encodeURIComponent(orgId)}/workspaces/${encodeURIComponent(workspaceId)}/deployments`,
  ];

  for (const candidatePath of candidates) {
    const res = await samvaadAppsJson<unknown>({
      path: candidatePath,
      method: 'GET',
      apiKey,
      timeoutMs: 6000,
    });
    if (!res.ok) continue;

    const extracted = {
      speaker: null as string | null,
      model: null as string | null,
      perLanguageVoices: {} as Record<string, string>,
    };
    extractVoiceFieldsDeep(res.data, extracted);
    if (extracted.speaker || Object.keys(extracted.perLanguageVoices).length > 0) {
      return {
        ...extracted,
        sourceEndpoint: candidatePath.includes('/deployments')
          ? 'deployments'
          : candidatePath.includes('/versions/')
            ? 'app_version'
            : 'app',
      };
    }
  }

  return empty;
}

