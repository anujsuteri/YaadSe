// Single source of truth for YaadSe server-side Sarvam & Samvaad configuration.
// Reads secrets from environment Secrets / server/.env (never VITE_*).
// Non-secret Samvaad workspace IDs (orgId, workspaceId, appId) can optionally be
// saved in the online app_config table and are cached in memory for low-latency lookups.

import { getAppConfig, type SamvaadScopeOverride } from '../store.ts';
import {
  VAPID_PRIVATE_KEY_PATTERN,
  VAPID_PUBLIC_KEY_PATTERN,
  generateVapidKeyPair,
  getValidatedVapidKeys,
} from '../security.ts';
import { getSupabaseConfig, isDatabaseConfigured } from '../supabase.ts';
import { setAppConfig } from '../store.ts';
import type { SamvaadVarsTarget } from './samvaad.ts';

export function cleanEnv(name: string): string {
  const raw = process.env[name]?.trim() || '';
  return raw.replace(/^['"]|['"]$/g, '').trim();
}

export function getSarvamApiKey(): string {
  return cleanEnv('SARVAM_API_KEY');
}

/**
 * Dedicated key for Sarvam Samvaad (apps.sarvam.ai, X-API-Key header).
 * Falls back to SARVAM_API_KEY only when SARVAM_SAMVAAD_API_KEY is unset.
 */
export function getSamvaadApiKey(): string {
  return cleanEnv('SARVAM_SAMVAAD_API_KEY') || cleanEnv('SARVAM_API_KEY');
}

export function getSamvaadApiKeySource(): 'dedicated' | 'fallback' | 'none' {
  if (cleanEnv('SARVAM_SAMVAAD_API_KEY')) return 'dedicated';
  if (cleanEnv('SARVAM_API_KEY')) return 'fallback';
  return 'none';
}

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(value: string): boolean {
  return UUID_PATTERN.test(value.trim());
}

// Lightweight in-memory cache of the remote app_config `samvaad_scope` row.
let cachedScopeOverride: SamvaadScopeOverride | null = null;
let cachedScopeLoadedAt = 0;
const SCOPE_CACHE_TTL_MS = 30_000;

export function setCachedSamvaadScopeOverride(scope: SamvaadScopeOverride | null): void {
  cachedScopeOverride = scope;
  cachedScopeLoadedAt = Date.now();
}

export async function refreshSamvaadScopeCache(force = false): Promise<SamvaadScopeOverride | null> {
  if (!isDatabaseConfigured()) return cachedScopeOverride;
  if (!force && cachedScopeLoadedAt > 0 && Date.now() - cachedScopeLoadedAt < SCOPE_CACHE_TTL_MS) {
    return cachedScopeOverride;
  }
  try {
    const saved = await getAppConfig<SamvaadScopeOverride>('samvaad_scope');
    cachedScopeOverride = saved && typeof saved === 'object' ? saved : null;
    cachedScopeLoadedAt = Date.now();
  } catch {
    // Keep existing cached override if DB is temporarily unreachable or schema not yet applied.
  }
  return cachedScopeOverride;
}

// Optional DB-backed VAPID keys when env vars are completely unset (zero local disk files).
let cachedDbVapidKeys: { publicKey: string; privateKey: string } | null = null;

export async function resolveVapidKeys(): Promise<{
  publicKey: string | null;
  privateKey: string | null;
  configured: boolean;
  publicKeyMalformed: boolean;
  privateKeyMalformed: boolean;
}> {
  const envKeys = getValidatedVapidKeys();
  if (envKeys.configured || envKeys.publicKeyMalformed || envKeys.privateKeyMalformed) {
    return envKeys;
  }
  if (cachedDbVapidKeys) {
    return {
      publicKey: cachedDbVapidKeys.publicKey,
      privateKey: cachedDbVapidKeys.privateKey,
      configured: true,
      publicKeyMalformed: false,
      privateKeyMalformed: false,
    };
  }
  if (!isDatabaseConfigured()) {
    return envKeys;
  }
  try {
    const existing = await getAppConfig<{ publicKey?: unknown; privateKey?: unknown }>('vapid_keys');
    const pub = typeof existing?.publicKey === 'string' ? existing.publicKey.trim() : '';
    const priv = typeof existing?.privateKey === 'string' ? existing.privateKey.trim() : '';
    if (VAPID_PUBLIC_KEY_PATTERN.test(pub) && VAPID_PRIVATE_KEY_PATTERN.test(priv)) {
      cachedDbVapidKeys = { publicKey: pub, privateKey: priv };
      return {
        publicKey: pub,
        privateKey: priv,
        configured: true,
        publicKeyMalformed: false,
        privateKeyMalformed: false,
      };
    }
    const generated = generateVapidKeyPair();
    if (!generated) return envKeys;
    await setAppConfig('vapid_keys', {
      publicKey: generated.publicKey,
      privateKey: generated.privateKey,
    });
    cachedDbVapidKeys = generated;
    return {
      publicKey: generated.publicKey,
      privateKey: generated.privateKey,
      configured: true,
      publicKeyMalformed: false,
      privateKeyMalformed: false,
    };
  } catch {
    return envKeys;
  }
}

export interface EffectiveSamvaadScope {
  orgId: string;
  workspaceId: string;
  appId: string;
  appVersion: number;
  hasLocalOverride: boolean;
}

export function getEffectiveSamvaadScope(): EffectiveSamvaadScope {
  const saved = cachedScopeOverride;

  const envOrgId = cleanEnv('SARVAM_ORG_ID');
  const envWorkspaceId = cleanEnv('SARVAM_WORKSPACE_ID');
  const envAppId = cleanEnv('SARVAM_AGENT_APP_ID');
  const envAppVersion = Number(cleanEnv('SARVAM_AGENT_APP_VERSION') || '1');

  const savedOrgId = typeof saved?.orgId === 'string' && isUuid(saved.orgId) ? saved.orgId.trim() : '';
  const savedWorkspaceId =
    typeof saved?.workspaceId === 'string' && isUuid(saved.workspaceId)
      ? saved.workspaceId.trim()
      : '';
  const savedAppId =
    typeof saved?.appId === 'string' && saved.appId.trim() && !saved.appId.trim().startsWith('sk_')
      ? saved.appId.trim()
      : '';
  const savedAppVersion =
    typeof saved?.appVersion === 'number' && Number.isInteger(saved.appVersion) && saved.appVersion >= 1
      ? saved.appVersion
      : null;

  const orgId = savedOrgId || envOrgId;
  const workspaceId = savedWorkspaceId || envWorkspaceId;
  const appId = savedAppId || envAppId;
  const appVersion =
    savedAppVersion ??
    (Number.isInteger(envAppVersion) && envAppVersion >= 1 ? envAppVersion : 1);

  return {
    orgId,
    workspaceId,
    appId,
    appVersion,
    hasLocalOverride: Boolean(savedOrgId || savedWorkspaceId || savedAppId || savedAppVersion),
  };
}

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

function isPublicHttpsUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    return host !== 'localhost' && host !== '127.0.0.1' && host !== '0.0.0.0';
  } catch {
    return false;
  }
}

export function appendWebhookToken(url: string, token: string): string {
  const cleanUrl = url.trim();
  const cleanToken = token.trim();
  if (!cleanUrl || !cleanToken) return cleanUrl;
  try {
    const parsed = new URL(cleanUrl);
    if (!parsed.searchParams.has('token')) {
      parsed.searchParams.set('token', cleanToken);
    }
    return parsed.toString();
  } catch {
    if (cleanUrl.includes('token=')) return cleanUrl;
    const sep = cleanUrl.includes('?') ? '&' : '?';
    return `${cleanUrl}${sep}token=${encodeURIComponent(cleanToken)}`;
  }
}

export function resolveFallbackWebhookUrl(): string | null {
  const vercelHost =
    cleanEnv('VERCEL_PROJECT_PRODUCTION_URL') || cleanEnv('VERCEL_URL');
  const rawOrigin =
    cleanEnv('APP_URL') ||
    cleanEnv('PUBLIC_APP_URL') ||
    (vercelHost ? (vercelHost.startsWith('http') ? vercelHost : `https://${vercelHost}`) : '');
  if (!rawOrigin || !isPublicHttpsUrl(rawOrigin)) return null;
  try {
    return `${new URL(rawOrigin).origin}/api/webhooks/samvaad`;
  } catch {
    return null;
  }
}

export function loadSamvaadConfig():
  | { ok: true; config: SamvaadConfig }
  | { ok: false; missing: string[]; invalid: string[]; reason: string } {
  const apiKey = getSamvaadApiKey();
  const scope = getEffectiveSamvaadScope();
  const { orgId, workspaceId, appId, appVersion } = scope;
  const connectionId = cleanEnv('SARVAM_CONNECTION_ID');
  const agentPhoneNumber = cleanEnv('SARVAM_AGENT_PHONE_NUMBER').replace(/\s+/g, '');
  const webhookId = cleanEnv('SARVAM_WEBHOOK_ID') || null;

  const explicitWebhookUrl = cleanEnv('SARVAM_WEBHOOK_URL');
  let webhookUrl: string | null =
    explicitWebhookUrl && isPublicHttpsUrl(explicitWebhookUrl)
      ? explicitWebhookUrl
      : resolveFallbackWebhookUrl();
  const webhookSecretToken = cleanEnv('WEBHOOK_SECRET_TOKEN');
  if (webhookUrl && webhookSecretToken) {
    webhookUrl = appendWebhookToken(webhookUrl, webhookSecretToken);
  }

  const varsTargetRaw = cleanEnv('SARVAM_VARS_TARGET') || 'initial_agent_variables';
  const maxConcurrentRaw = Number(cleanEnv('SARVAM_MAX_CONCURRENT_CALLS') || '1');
  const allowedTestPhone = cleanEnv('ALLOWED_TEST_PHONE_NUMBER').replace(/\s+/g, '') || null;
  const allowAllPhones = cleanEnv('ALLOW_ALL_PHONE_NUMBERS').toLowerCase() === 'true';

  const missing: string[] = [];
  if (!apiKey) missing.push('SARVAM_SAMVAAD_API_KEY');
  if (!orgId) missing.push('SARVAM_ORG_ID');
  if (!workspaceId) missing.push('SARVAM_WORKSPACE_ID');
  if (!appId) missing.push('SARVAM_AGENT_APP_ID');
  if (!connectionId) missing.push('SARVAM_CONNECTION_ID');
  if (!agentPhoneNumber) missing.push('SARVAM_AGENT_PHONE_NUMBER');

  const invalid: string[] = [];
  if (orgId && !isUuid(orgId)) {
    invalid.push(
      orgId.startsWith('sk_')
        ? 'SARVAM_ORG_ID contains an sk_ API key instead of an Organization UUID'
        : 'SARVAM_ORG_ID must be a valid UUID'
    );
  }
  if (workspaceId && !isUuid(workspaceId)) {
    invalid.push(
      workspaceId.startsWith('sk_')
        ? 'SARVAM_WORKSPACE_ID contains an sk_ API key instead of a Workspace UUID'
        : 'SARVAM_WORKSPACE_ID must be a valid UUID'
    );
  }

  if (missing.length > 0 || invalid.length > 0) {
    const parts: string[] = [];
    if (missing.length > 0) parts.push(`Missing Secrets: ${missing.join(', ')}`);
    if (invalid.length > 0) parts.push(invalid.join('; '));
    return {
      ok: false,
      missing,
      invalid,
      reason: parts.join(' · '),
    };
  }

  const maxConcurrent =
    Number.isInteger(maxConcurrentRaw) && maxConcurrentRaw >= 1
      ? Math.min(maxConcurrentRaw, 20)
      : 1;
  const varsTarget: SamvaadVarsTarget =
    varsTargetRaw === 'metadata_only' ||
    varsTargetRaw === 'user_initial_agent_variables' ||
    varsTargetRaw === 'app_config' ||
    varsTargetRaw === 'user_config'
      ? varsTargetRaw
      : 'initial_agent_variables';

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

export interface ApiStatusSnapshot {
  ok: true;
  databaseConfigured: boolean;
  databaseMissing: string[];
  sarvamKeyConfigured: boolean;
  samvaadKeyConfigured: boolean;
  samvaadKeySource: 'dedicated' | 'fallback' | 'none';
  samvaadConfigured: boolean;
  samvaadMissing: string[];
  samvaadInvalid: string[];
  samvaadScope: {
    orgId: string | null;
    workspaceId: string | null;
    appId: string | null;
    appVersion: number;
    hasLocalOverride: boolean;
  };
  webhookTokenConfigured: boolean;
  webhookHmacConfigured: boolean;
  webhookIdConfigured: boolean;
  webhookUrlConfigured: boolean;
  testNumberGuardActive: boolean;
  allowedTestPhoneConfigured: boolean;
  cronEnabled: boolean;
  cronSecretConfigured: boolean;
  vapidConfigured: boolean;
  vapidPublicKey: string | null;
  vapidMisconfigured: boolean;
}

export async function getApiStatusSnapshot(): Promise<ApiStatusSnapshot> {
  await refreshSamvaadScopeCache();
  const dbCfg = getSupabaseConfig();
  const samvaad = loadSamvaadConfig();
  const scope = getEffectiveSamvaadScope();
  const samvaadKeySource = getSamvaadApiKeySource();
  const vapid = await resolveVapidKeys();
  const allowAllPhones = cleanEnv('ALLOW_ALL_PHONE_NUMBERS').toLowerCase() === 'true';
  const allowedTestPhoneSet = Boolean(cleanEnv('ALLOWED_TEST_PHONE_NUMBER'));

  return {
    ok: true,
    databaseConfigured: dbCfg.configured,
    databaseMissing: [...dbCfg.missing, ...dbCfg.invalid],
    sarvamKeyConfigured: Boolean(getSarvamApiKey()),
    samvaadKeyConfigured: samvaadKeySource !== 'none',
    samvaadKeySource,
    samvaadConfigured: samvaad.ok,
    samvaadMissing: samvaad.ok ? [] : samvaad.missing,
    samvaadInvalid: samvaad.ok ? [] : samvaad.invalid,
    samvaadScope: {
      orgId: scope.orgId && !scope.orgId.startsWith('sk_') ? scope.orgId : null,
      workspaceId:
        scope.workspaceId && !scope.workspaceId.startsWith('sk_') ? scope.workspaceId : null,
      appId: scope.appId && !scope.appId.startsWith('sk_') ? scope.appId : null,
      appVersion: scope.appVersion,
      hasLocalOverride: scope.hasLocalOverride,
    },
    webhookTokenConfigured: Boolean(cleanEnv('WEBHOOK_SECRET_TOKEN')),
    webhookHmacConfigured: Boolean(cleanEnv('SARVAM_WEBHOOK_SECRET')),
    webhookIdConfigured: Boolean(cleanEnv('SARVAM_WEBHOOK_ID')),
    webhookUrlConfigured: Boolean(cleanEnv('SARVAM_WEBHOOK_URL')),
    testNumberGuardActive: !allowAllPhones,
    allowedTestPhoneConfigured: allowedTestPhoneSet,
    cronEnabled: cleanEnv('DISABLE_CRON').toLowerCase() !== 'true',
    cronSecretConfigured: Boolean(cleanEnv('CRON_SECRET')),
    vapidConfigured: vapid.configured,
    vapidPublicKey: vapid.publicKey,
    vapidMisconfigured: vapid.publicKeyMalformed || vapid.privateKeyMalformed,
  };
}
