import { validateIndiaPhone } from '@/data/schedule';
import { ApiRequestError, apiRequestJson } from './apiClient';
import {
  cachedFetch,
  invalidateCache,
  peekCached,
  setCached,
} from './dashboardCache';

export const DEFAULT_OWNER_ID = 'default-family';

export interface ElderRecord {
  id: string;
  owner_id: string;
  display_name: string;
  full_name: string;
  child_name: string;
  phone_e164: string;
  preferred_language: string;
  timezone: string;
  consent_given: boolean;
  consent_recorded_at: string | null;
  consent_note: string | null;
  calls_paused: boolean;
  paused_reason: string | null;
  paused_at: string | null;
}

export interface MedicineWithTimes {
  id: string;
  elder_id: string;
  medicine_name: string;
  note: string;
  is_active: boolean;
  call_times: string[]; // "HH:MM"
}

export interface HealthIssueRecord {
  id: string;
  elder_id: string;
  source_call_id: string | null;
  resolved_call_id: string | null;
  summary: string;
  severity: 'problem' | 'urgent';
  status: 'open' | 'resolved';
  reported_at: string;
  resolved_at: string | null;
  resolution_note: string | null;
}

export interface FamilyDbRecord {
  id: string;
  elder_id: string;
  full_name: string;
  relation: string;
  phone_e164: string;
  problem_alerts_enabled: boolean;
  no_answer_alerts_enabled: boolean;
  notification_status: 'enabled' | 'pending' | 'blocked';
}

export interface CallDbRecord {
  id: string;
  elder_id: string;
  elder_uuid: string | null;
  medicine_id: string | null;
  call_time_id: string | null;
  medicine_name: string | null;
  medicine_note: string | null;
  transcript: string;
  language: string;
  called_at: string;
  dose_date: string | null;
  scheduled_time_hhmm: string | null;
  duration_seconds: number | null;
  attempts: number;
  attempt_number: number;
  call_status: string;
  medicine_taken: 'yes' | 'no' | 'unclear';
  summary: string | null;
  mood: string | null;
  food: string | null;
  problem: string | null;
  urgent: boolean;
  urgent_keyword_hit: string | null;
  triage_level?: 'normal' | 'follow-up' | 'urgent' | null;
  triage_confidence?: number | null;
  triage_probabilities?: Record<string, number> | null;
  triage_source?: 'prism' | 'keyword_backup' | 'hybrid' | 'none' | null;
  stop_requested: boolean;
  review_status: 'ready' | 'needs_review';
  outputs_source: string;
  raw_model_error: string | null;
  is_test_data: boolean;
}

export interface ServerStatusResponse {
  ok: boolean;
  databaseConfigured?: boolean;
  databaseMissing?: string[];
  sarvamKeyConfigured: boolean;
  samvaadKeyConfigured?: boolean;
  samvaadKeySource?: 'dedicated' | 'fallback' | 'none';
  samvaadConfigured: boolean;
  samvaadMissing: string[];
  samvaadInvalid?: string[];
  samvaadScope?: {
    orgId: string | null;
    workspaceId: string | null;
    appId: string | null;
    appVersion: number;
    hasLocalOverride?: boolean;
  };
  webhookTokenConfigured: boolean;
  webhookHmacConfigured: boolean;
  testNumberGuardActive: boolean;
  allowedTestPhoneConfigured: boolean;
  cronEnabled: boolean;
  cronSecretConfigured?: boolean;
  vapidConfigured: boolean;
  vapidPublicKey: string | null;
  vapidMisconfigured?: boolean;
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
    webhookCount?: number | null;
    webhooks?: Array<{ webhook_id: string; name: string; url: string }> | null;
  };
}

export function formatPhoneDisplay(e164: string): string {
  const digits = e164.replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) {
    return `+91 ${digits.slice(2, 7)} ${digits.slice(7)}`;
  }
  return e164;
}

export function toE164India(input: string): string | null {
  const formatted = validateIndiaPhone(input);
  if (!formatted) return null;
  return formatted.replace(/\s+/g, '');
}

const CALLS_CACHE_KEY = 'calls:list';
const ELDERS_CACHE_KEY = 'elders:list';
const ISSUES_CACHE_KEY = 'health-issues:open';
const STATUS_CACHE_KEY = 'server:status';
const RECURRENCE_CACHE_KEY = 'calls:recurrence';

function medicinesCacheKey(elderId?: string): string {
  return `medicines:${elderId || 'primary'}`;
}

function familyCacheKey(elderId?: string): string {
  return `family:${elderId || 'primary'}`;
}

export function peekServerStatus(): ServerStatusResponse | null {
  return peekCached<ServerStatusResponse>(STATUS_CACHE_KEY);
}

export async function fetchServerStatus(options?: {
  force?: boolean;
}): Promise<ServerStatusResponse | null> {
  try {
    return await cachedFetch(
      STATUS_CACHE_KEY,
      () => apiRequestJson<ServerStatusResponse>('/api/status'),
      { maxAgeMs: 60_000, force: options?.force }
    );
  } catch {
    return peekServerStatus();
  }
}

export async function verifySarvamConnection(): Promise<SarvamVerificationReport> {
  return apiRequestJson<SarvamVerificationReport>('/api/sarvam/verify', {
    method: 'POST',
  });
}

export async function saveSamvaadScope(params: {
  orgId: string;
  workspaceId: string;
  appId?: string;
}): Promise<ServerStatusResponse> {
  const res = await apiRequestJson<ServerStatusResponse>('/api/sarvam/scope', {
    method: 'PUT',
    body: JSON.stringify(params),
  });
  setCached(STATUS_CACHE_KEY, res);
  return res;
}

export async function clearSamvaadScope(): Promise<ServerStatusResponse> {
  const res = await apiRequestJson<ServerStatusResponse>('/api/sarvam/scope', {
    method: 'DELETE',
  });
  setCached(STATUS_CACHE_KEY, res);
  return res;
}

export function peekElders(): ElderRecord[] | null {
  return peekCached<ElderRecord[]>(ELDERS_CACHE_KEY);
}

export async function fetchElders(options?: { force?: boolean }): Promise<ElderRecord[]> {
  return cachedFetch(
    ELDERS_CACHE_KEY,
    async () => {
      const data = await apiRequestJson<{ ok: true; elders: ElderRecord[] }>('/api/elders');
      return data.elders ?? [];
    },
    { maxAgeMs: 30_000, force: options?.force }
  );
}

export function peekPrimaryElder(elderId?: string): ElderRecord | null {
  const list = peekElders();
  if (!list || list.length === 0) return null;
  if (elderId) return list.find((e) => e.id === elderId) ?? null;
  return list[0] ?? null;
}

export async function fetchPrimaryElder(
  elderId?: string,
  options?: { force?: boolean }
): Promise<ElderRecord | null> {
  if (!options?.force) {
    const cached = peekElders();
    if (cached) {
      return elderId ? cached.find((e) => e.id === elderId) ?? null : cached[0] ?? null;
    }
  }
  const list = await fetchElders(options);
  if (elderId) {
    const found = list.find((e) => e.id === elderId);
    if (found) return found;
  }
  if (!elderId) {
    return list[0] ?? null;
  }
  const qs = `?elderId=${encodeURIComponent(elderId)}`;
  const data = await apiRequestJson<{ ok: true; elder: ElderRecord | null }>(`/api/elder${qs}`);
  return data.elder ?? null;
}

export async function upsertElder(params: {
  id?: string | null;
  fullName: string;
  displayName?: string;
  childName: string;
  phoneInput: string;
  preferredLanguage: string;
  consentGiven: boolean;
  consentNote?: string;
  previousConsentAt?: string | null;
  callsPaused?: boolean;
  pausedReason?: string | null;
}): Promise<ElderRecord> {
  const phoneE164 = toE164India(params.phoneInput);
  if (!phoneE164) throw new Error('Enter a valid +91 10-digit Indian phone number.');

  const fullName = params.fullName.trim();
  if (!fullName) throw new Error('Please enter your elder’s name.');
  const displayName =
    params.displayName?.trim() ||
    fullName.match(/\(([^)]+)\)/)?.[1]?.trim() ||
    fullName.split(/\s+/)[0] ||
    fullName;

  const data = await apiRequestJson<{ ok: true; elder: ElderRecord }>('/api/elder', {
    method: 'PUT',
    body: JSON.stringify({
      ...(params.id ? { elderId: params.id } : {}),
      displayName,
      fullName,
      childName: (params.childName.trim() || 'Family').slice(0, 80),
      phone: phoneE164,
      preferredLanguage: params.preferredLanguage,
      consentGiven: params.consentGiven,
      consentNote:
        params.consentNote?.trim() || (params.consentGiven ? 'Recorded in Schedule screen' : null),
      ...(typeof params.callsPaused === 'boolean'
        ? { callsPaused: params.callsPaused, pausedReason: params.pausedReason ?? null }
        : {}),
    }),
  });
  const cached = peekElders();
  if (cached) {
    const idx = cached.findIndex((e) => e.id === data.elder.id);
    if (idx >= 0) {
      const next = [...cached];
      next[idx] = data.elder;
      setCached(ELDERS_CACHE_KEY, next);
    } else {
      setCached(ELDERS_CACHE_KEY, [...cached, data.elder]);
    }
  } else {
    invalidateCache(ELDERS_CACHE_KEY);
  }
  return data.elder;
}

export async function resumeElderCalls(elderId: string): Promise<void> {
  await apiRequestJson('/api/elder/resume', {
    method: 'POST',
    body: JSON.stringify({ elderId }),
  });
  const cached = peekElders();
  if (cached) {
    setCached(
      ELDERS_CACHE_KEY,
      cached.map((e) =>
        e.id === elderId ? { ...e, calls_paused: false, paused_reason: null, paused_at: null } : e
      )
    );
  }
}

function normalizeMedicineRow(raw: {
  id: string;
  elder_id: string;
  medicine_name: string;
  note: string;
  is_active: boolean;
  call_times?: Array<string | { time_hhmm: string }>;
}): MedicineWithTimes {
  const times = Array.isArray(raw.call_times)
    ? raw.call_times
        .map((ct) => (typeof ct === 'string' ? ct : ct.time_hhmm))
        .filter(Boolean)
        .sort()
    : [];
  return {
    id: raw.id,
    elder_id: raw.elder_id,
    medicine_name: raw.medicine_name,
    note: raw.note ?? '',
    is_active: raw.is_active,
    call_times: times,
  };
}

export function peekMedicinesWithTimes(elderId?: string): MedicineWithTimes[] | null {
  return (
    peekCached<MedicineWithTimes[]>(medicinesCacheKey(elderId)) ??
    (elderId ? peekCached<MedicineWithTimes[]>(medicinesCacheKey(undefined)) : null)
  );
}

export async function fetchMedicinesWithTimes(
  elderId?: string,
  options?: { force?: boolean }
): Promise<MedicineWithTimes[]> {
  return cachedFetch(
    medicinesCacheKey(elderId),
    async () => {
      const qs = elderId ? `?elderId=${encodeURIComponent(elderId)}` : '';
      const data = await apiRequestJson<{
        ok: true;
        medicines: Array<{
          id: string;
          elder_id: string;
          medicine_name: string;
          note: string;
          is_active: boolean;
          call_times: Array<string | { time_hhmm: string }>;
        }>;
      }>(`/api/medicines${qs}`);
      const list = (data.medicines ?? []).map(normalizeMedicineRow);
      if (!elderId && list[0]?.elder_id) {
        setCached(medicinesCacheKey(list[0].elder_id), list);
      }
      return list;
    },
    { maxAgeMs: 25_000, force: options?.force }
  );
}

export async function saveMedicineWithTimes(params: {
  id?: string | null;
  elderId: string;
  medicineName: string;
  note: string;
  callTimes: string[];
}): Promise<MedicineWithTimes> {
  const cleanTimes = Array.from(
    new Set(params.callTimes.filter((t) => /^([01]\d|2[0-3]):[0-5]\d$/.test(t)))
  ).sort();
  if (cleanTimes.length === 0) throw new Error('Add at least one valid HH:MM call time.');

  const payload = {
    elderId: params.elderId,
    name: params.medicineName.trim(),
    note: params.note.trim(),
    times: cleanTimes,
  };

  const data = params.id
    ? await apiRequestJson<{
        ok: true;
        medicine: Parameters<typeof normalizeMedicineRow>[0];
      }>(`/api/medicines/${encodeURIComponent(params.id)}`, {
        method: 'PUT',
        body: JSON.stringify(payload),
      })
    : await apiRequestJson<{
        ok: true;
        medicine: Parameters<typeof normalizeMedicineRow>[0];
      }>('/api/medicines', {
        method: 'POST',
        body: JSON.stringify(payload),
      });

  const normalized = normalizeMedicineRow(data.medicine);
  invalidateCache('medicines:');
  return normalized;
}

export async function deleteMedicine(medicineId: string): Promise<void> {
  await apiRequestJson(`/api/medicines/${encodeURIComponent(medicineId)}`, {
    method: 'DELETE',
  });
  invalidateCache('medicines:');
}

export async function clearSchedule(options?: {
  clearElder?: boolean;
}): Promise<{ removedMedicines: number; clearedElder: boolean }> {
  const clearElder = Boolean(options?.clearElder);
  const data = await apiRequestJson<{
    ok: true;
    removedMedicines: number;
    clearedElder: boolean;
  }>(`/api/schedule${clearElder ? '?clearElder=true' : ''}`, {
    method: 'DELETE',
    body: JSON.stringify({ clearElder }),
  });
  invalidateCache('medicines:');
  if (clearElder) invalidateCache(ELDERS_CACHE_KEY);
  return {
    removedMedicines: data.removedMedicines ?? 0,
    clearedElder: Boolean(data.clearedElder),
  };
}

export function peekCalls(limit = 120): CallDbRecord[] | null {
  const cached = peekCached<CallDbRecord[]>(CALLS_CACHE_KEY);
  return cached ? cached.slice(0, limit) : null;
}

export async function fetchCalls(
  limit = 60,
  options?: { sync?: boolean; force?: boolean }
): Promise<CallDbRecord[]> {
  const sync = Boolean(options?.sync);
  const force = Boolean(options?.force) || sync;
  const all = await cachedFetch(
    CALLS_CACHE_KEY,
    async () => {
      const qs = sync ? '?sync=true' : '';
      const data = await apiRequestJson<{ ok: true; calls: CallDbRecord[] }>(`/api/calls${qs}`);
      return data.calls ?? [];
    },
    { maxAgeMs: 20_000, force }
  );
  return all.slice(0, limit);
}

export interface SemanticSearchMatch {
  call_id: string;
  similarity: number;
}

export interface SemanticSearchResponse {
  ok: true;
  model: string;
  vector_count: number;
  query: string;
  matches: SemanticSearchMatch[];
}

export async function searchCallsSemantic(query: string): Promise<SemanticSearchResponse> {
  return apiRequestJson<SemanticSearchResponse>(
    '/api/calls/search',
    {
      method: 'POST',
      body: JSON.stringify({ query }),
    },
    'Could not reach call search.'
  );
}

export interface ProblemRecurrenceEntry {
  call_id: string;
  count: number;
  related_call_ids: string[];
  top_similarity: number;
}

export interface ProblemRecurrenceResponse {
  ok: true;
  model: string;
  vector_count: number;
  recurrence_by_call_id: Record<string, ProblemRecurrenceEntry>;
}

export function peekProblemRecurrence(): ProblemRecurrenceResponse | null {
  return peekCached<ProblemRecurrenceResponse>(RECURRENCE_CACHE_KEY);
}

export async function fetchProblemRecurrence(options?: {
  force?: boolean;
}): Promise<ProblemRecurrenceResponse> {
  return cachedFetch(
    RECURRENCE_CACHE_KEY,
    () =>
      apiRequestJson<ProblemRecurrenceResponse>(
        '/api/calls/recurrence',
        undefined,
        'Could not load recurring problem counts.'
      ),
    { maxAgeMs: 60_000, force: options?.force }
  );
}

export function peekOpenHealthIssues(): HealthIssueRecord[] | null {
  return peekCached<HealthIssueRecord[]>(ISSUES_CACHE_KEY);
}

export async function fetchOpenHealthIssues(options?: {
  force?: boolean;
}): Promise<HealthIssueRecord[]> {
  return cachedFetch(
    ISSUES_CACHE_KEY,
    async () => {
      const data = await apiRequestJson<{ ok: true; issues: HealthIssueRecord[] }>(
        '/api/health-issues'
      );
      return (data.issues ?? []).filter((i) => i.status === 'open');
    },
    { maxAgeMs: 20_000, force: options?.force }
  );
}

export async function resolveHealthIssue(issueId: string): Promise<void> {
  await apiRequestJson(`/api/health-issues/${encodeURIComponent(issueId)}/resolve`, {
    method: 'POST',
  });
  const cached = peekOpenHealthIssues();
  if (cached) {
    setCached(
      ISSUES_CACHE_KEY,
      cached.filter((i) => i.id !== issueId)
    );
  }
}

export function peekFamilyMembers(elderId?: string): FamilyDbRecord[] | null {
  return (
    peekCached<FamilyDbRecord[]>(familyCacheKey(elderId)) ??
    (elderId ? peekCached<FamilyDbRecord[]>(familyCacheKey(undefined)) : null)
  );
}

export async function fetchFamilyMembers(
  elderId?: string,
  options?: { force?: boolean }
): Promise<FamilyDbRecord[]> {
  return cachedFetch(
    familyCacheKey(elderId),
    async () => {
      const qs = elderId ? `?elderId=${encodeURIComponent(elderId)}` : '';
      const data = await apiRequestJson<{ ok: true; family: FamilyDbRecord[] }>(`/api/family${qs}`);
      const list = data.family ?? [];
      if (!elderId && list[0]?.elder_id) {
        setCached(familyCacheKey(list[0].elder_id), list);
      }
      return list;
    },
    { maxAgeMs: 25_000, force: options?.force }
  );
}

export async function saveFamilyMember(params: {
  id?: string | null;
  elderId?: string;
  fullName: string;
  relation: string;
  phoneInput: string;
  problemAlertsEnabled: boolean;
  noAnswerAlertsEnabled: boolean;
}): Promise<FamilyDbRecord> {
  const phoneE164 = toE164India(params.phoneInput);
  if (!phoneE164) throw new Error('Enter a valid +91 10-digit Indian phone number.');

  const payload = {
    ...(params.elderId ? { elderId: params.elderId } : {}),
    fullName: params.fullName.trim(),
    relation: params.relation.trim(),
    phone: phoneE164,
    problemAlertsEnabled: params.problemAlertsEnabled,
    noAnswerAlertsEnabled: params.noAnswerAlertsEnabled,
  };

  const data = params.id
    ? await apiRequestJson<{ ok: true; member: FamilyDbRecord }>(
        `/api/family/${encodeURIComponent(params.id)}`,
        {
          method: 'PUT',
          body: JSON.stringify(payload),
        }
      )
    : await apiRequestJson<{ ok: true; member: FamilyDbRecord }>('/api/family', {
        method: 'POST',
        body: JSON.stringify(payload),
      });

  invalidateCache('family:');
  return data.member;
}

export async function deleteFamilyMember(id: string): Promise<void> {
  await apiRequestJson(`/api/family/${encodeURIComponent(id)}`, { method: 'DELETE' });
  invalidateCache('family:');
}

export async function toggleFamilyAlertField(
  id: string,
  field: 'problem_alerts_enabled' | 'no_answer_alerts_enabled',
  nextValue: boolean
): Promise<void> {
  await apiRequestJson(`/api/family/${encodeURIComponent(id)}/alert`, {
    method: 'PATCH',
    body: JSON.stringify({ field, value: nextValue }),
  });
  invalidateCache('family:');
}

export function prefetchSectionData(
  section: 'today' | 'schedule' | 'history' | 'family' | 'notifications' | 'profile'
): void {
  const primaryElderId = peekPrimaryElder()?.id;
  if (section === 'today') {
    void fetchElders();
    void fetchCalls(120);
    void fetchOpenHealthIssues();
    void fetchMedicinesWithTimes(primaryElderId);
    return;
  }
  if (section === 'schedule') {
    void fetchElders();
    void fetchMedicinesWithTimes(primaryElderId);
    return;
  }
  if (section === 'history') {
    void fetchCalls(100);
    return;
  }
  if (section === 'family') {
    void fetchElders();
    void fetchServerStatus();
    void fetchFamilyMembers(primaryElderId);
    return;
  }
  if (section === 'notifications') {
    void fetchElders();
    void fetchCalls(80);
    void fetchOpenHealthIssues();
  }
}

export async function triggerStartCall(params: {
  elderId: string;
  medicineName: string;
  medicineNote?: string;
  childName?: string;
  preferredLanguage?: string;
  isTestData?: boolean;
}): Promise<{
  ok: boolean;
  status?: string;
  reason?: string;
  error?: string;
  call_id?: string | null;
}> {
  try {
    const data = await apiRequestJson<{
      ok?: boolean;
      status?: string;
      reason?: string;
      error?: string;
      call_id?: string | null;
    }>(
      '/api/calls/start',
      {
        method: 'POST',
        body: JSON.stringify({
          elder_id: params.elderId,
          medicine_name: params.medicineName,
          medicine_note: params.medicineNote ?? '',
          child_name: params.childName,
          preferred_language: params.preferredLanguage,
          is_test_data: params.isTestData === true,
        }),
      },
      'Could not reach the YaadSe server. Please try again in a moment.'
    );
    if (data.ok === true) {
      invalidateCache(CALLS_CACHE_KEY);
      invalidateCache(RECURRENCE_CACHE_KEY);
    }
    return {
      ok: data.ok === true,
      status: data.status,
      reason: data.reason,
      error: data.error,
      call_id: data.call_id ?? null,
    };
  } catch (err) {
    if (err instanceof ApiRequestError) {
      return {
        ok: false,
        status: typeof err.payload.status === 'string' ? err.payload.status : undefined,
        reason: typeof err.payload.reason === 'string' ? err.payload.reason : undefined,
        error: typeof err.payload.error === 'string' ? err.payload.error : err.message,
        call_id: typeof err.payload.call_id === 'string' ? err.payload.call_id : null,
      };
    }
    return { ok: false, error: 'Could not start call.' };
  }
}

export async function triggerTestPush(): Promise<{ ok: boolean; sent: number; error?: string }> {
  try {
    const data = await apiRequestJson<{ ok?: boolean; sent?: number }>(
      '/api/push/test',
      { method: 'POST' },
      'Could not reach the YaadSe server.'
    );
    return {
      ok: data.ok === true,
      sent: typeof data.sent === 'number' ? data.sent : 0,
    };
  } catch (err) {
    if (err instanceof ApiRequestError) {
      return {
        ok: false,
        sent: 0,
        error:
          typeof err.payload.skipped === 'string'
            ? err.payload.skipped
            : typeof err.payload.error === 'string'
              ? err.payload.error
              : err.message,
      };
    }
    return { ok: false, sent: 0, error: 'Could not send test push.' };
  }
}

export function getIstTodayParts(now: Date = new Date()): {
  doseDate: string;
  timeHHMM: string;
  dateLabel: string;
} {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(now);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '';
  const hour = get('hour') === '24' ? '00' : get('hour');
  const dateLabel = now.toLocaleDateString('en-IN', {
    timeZone: 'Asia/Kolkata',
    weekday: 'long',
    month: 'short',
    day: 'numeric',
  });
  return {
    doseDate: `${get('year')}-${get('month')}-${get('day')}`,
    timeHHMM: `${hour}:${get('minute')}`,
    dateLabel,
  };
}
