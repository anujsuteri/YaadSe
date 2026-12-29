// Async Supabase repository layer for YaadSe.
// Zero local files, zero mock fallbacks, designed for 1,000+ families with indexed queries
// and atomic slot/retry claims.

import crypto from 'node:crypto';
import type { TriageLevel, TriageProbabilities, TriageSource } from './sarvam/languages.ts';
import {
  getSupabaseClient,
  isPostgresUniqueViolation,
  toDatabaseError,
} from './supabase.ts';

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
  created_at: string;
  updated_at: string;
}

export interface MedicineRecord {
  id: string;
  owner_id: string;
  elder_id: string;
  medicine_name: string;
  note: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface CallTimeRecord {
  id: string;
  owner_id: string;
  elder_id: string;
  medicine_id: string;
  time_hhmm: string;
  is_active: boolean;
  created_at: string;
}

export interface MedicineWithCallTimes extends MedicineRecord {
  call_times: CallTimeRecord[];
}

export interface CallRecord {
  id: string;
  owner_id: string;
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
  is_retry: boolean;
  retry_of_call_id: string | null;
  retry_scheduled_at: string | null;
  call_status: string;
  connectivity_status: string | null;
  provider_attempt_id: string | null;
  provider_interaction_id: string | null;
  webhook_event_key: string | null;
  medicine_taken: 'yes' | 'no' | 'unclear';
  summary: string | null;
  mood: string | null;
  food: string | null;
  problem: string | null;
  urgent: boolean;
  urgent_keyword_hit: string | null;
  triage_level: TriageLevel | null;
  triage_confidence: number | null;
  triage_probabilities: TriageProbabilities | null;
  triage_source: TriageSource | null;
  stop_requested: boolean;
  review_status: 'ready' | 'needs_review';
  outputs_source: string;
  raw_model_error: string | null;
  last_problem_sent: string | null;
  push_sent_at: string | null;
  raw_webhook_payload: Record<string, unknown> | null;
  is_test_data: boolean;
  created_at: string;
  updated_at: string;
}

export interface HealthIssueRecord {
  id: string;
  owner_id: string;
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

export interface FamilyRecord {
  id: string;
  owner_id: string;
  elder_id: string;
  full_name: string;
  relation: string;
  phone_e164: string;
  problem_alerts_enabled: boolean;
  no_answer_alerts_enabled: boolean;
  notification_status: 'enabled' | 'pending' | 'blocked';
  preferred_summary_language: string;
  created_at: string;
  updated_at: string;
}

export interface PushSubscriptionRecord {
  id: string;
  owner_id: string;
  elder_id: string | null;
  endpoint: string;
  p256dh: string;
  auth: string;
  user_agent: string;
  is_active: boolean;
  last_error: string | null;
  created_at: string;
}

export interface CallVectorRecord {
  call_id: string;
  owner_id: string;
  elder_id: string;
  model: string;
  doc_hash: string;
  doc_vector: number[];
  problem_text: string | null;
  problem_hash: string | null;
  problem_vector: number[] | null;
  updated_at: string;
}

export interface SamvaadScopeOverride {
  orgId?: string;
  workspaceId?: string;
  appId?: string;
  appVersion?: number;
  updated_at?: string;
}

export function newId(): string {
  return crypto.randomUUID();
}

export function isUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value.trim());
}

export function normalizeE164India(input: string): string | null {
  const digits = input.replace(/\D/g, '');
  let national = '';
  if (digits.length === 12 && digits.startsWith('91')) {
    national = digits.slice(2);
  } else if (digits.length === 10) {
    national = digits;
  } else {
    return null;
  }
  if (!/^[6-9]\d{9}$/.test(national)) return null;
  return `+91${national}`;
}

export function getIstDateAndTime(now: Date = new Date()): {
  doseDate: string;
  timeHHMM: string;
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
  return {
    doseDate: `${get('year')}-${get('month')}-${get('day')}`,
    timeHHMM: `${hour}:${get('minute')}`,
  };
}

/**
 * Returns IST HH:MM strings for now and the preceding `graceMinutes` minutes
 * so cron queries hit idx_call_times_due_lookup instead of scanning all users.
 */
export function getIstWindowHHMMs(now: Date = new Date(), graceMinutes = 3): string[] {
  const set = new Set<string>();
  for (let offset = 0; offset <= graceMinutes; offset++) {
    set.add(getIstDateAndTime(new Date(now.getTime() - offset * 60_000)).timeHHMM);
  }
  return Array.from(set);
}

// -----------------------------------------------------------------------------
// App Config (server-managed KV table)
// -----------------------------------------------------------------------------
export async function getAppConfig<T>(key: string): Promise<T | null> {
  const db = getSupabaseClient();
  const { data, error } = await db
    .from('app_config')
    .select('value')
    .eq('key', key)
    .maybeSingle();
  if (error) throw toDatabaseError(error, 'reading configuration');
  return (data?.value as T | undefined) ?? null;
}

export async function setAppConfig(key: string, value: Record<string, unknown>): Promise<void> {
  const db = getSupabaseClient();
  const { error } = await db
    .from('app_config')
    .upsert({ key, value, updated_at: new Date().toISOString() }, { onConflict: 'key' });
  if (error) throw toDatabaseError(error, 'saving configuration');
}

export async function deleteAppConfig(key: string): Promise<void> {
  const db = getSupabaseClient();
  const { error } = await db.from('app_config').delete().eq('key', key);
  if (error) throw toDatabaseError(error, 'deleting configuration');
}

// -----------------------------------------------------------------------------
// Elders
// -----------------------------------------------------------------------------
export async function getPrimaryElder(ownerId = DEFAULT_OWNER_ID): Promise<ElderRecord | null> {
  const db = getSupabaseClient();
  const { data, error } = await db
    .from('elders')
    .select('*')
    .eq('owner_id', ownerId)
    .order('created_at', { ascending: true })
    .limit(1)
    .maybeSingle();
  if (error) throw toDatabaseError(error, 'loading elder profile');
  return (data as ElderRecord | null) ?? null;
}

export async function listElders(ownerId = DEFAULT_OWNER_ID): Promise<ElderRecord[]> {
  const db = getSupabaseClient();
  const { data, error } = await db
    .from('elders')
    .select('*')
    .eq('owner_id', ownerId)
    .order('created_at', { ascending: true });
  if (error) throw toDatabaseError(error, 'loading elder profiles');
  return (data ?? []) as ElderRecord[];
}

export async function getElderById(
  id: string,
  ownerId?: string
): Promise<ElderRecord | null> {
  if (!isUuid(id)) return null;
  const db = getSupabaseClient();
  let query = db.from('elders').select('*').eq('id', id);
  if (ownerId) query = query.eq('owner_id', ownerId);
  const { data, error } = await query.maybeSingle();
  if (error) throw toDatabaseError(error, 'loading elder profile');
  return (data as ElderRecord | null) ?? null;
}

export async function getEldersByIds(ids: string[]): Promise<Map<string, ElderRecord>> {
  const uniqueIds = Array.from(new Set(ids.filter((id) => isUuid(id))));
  const map = new Map<string, ElderRecord>();
  if (uniqueIds.length === 0) return map;
  const db = getSupabaseClient();
  const { data, error } = await db.from('elders').select('*').in('id', uniqueIds);
  if (error) throw toDatabaseError(error, 'loading elder profiles');
  for (const row of (data ?? []) as ElderRecord[]) {
    map.set(row.id, row);
  }
  return map;
}

export async function upsertPrimaryElder(params: {
  ownerId?: string;
  elderId?: string;
  displayName: string;
  fullName: string;
  childName: string;
  phoneE164: string;
  preferredLanguage: string;
  consentGiven: boolean;
  consentNote: string | null;
  hasCallsPaused: boolean;
  callsPaused: boolean;
  pausedReason: string;
}): Promise<ElderRecord> {
  const ownerId = params.ownerId ?? DEFAULT_OWNER_ID;
  const db = getSupabaseClient();
  const existing = params.elderId
    ? await getElderById(params.elderId, ownerId)
    : await getPrimaryElder(ownerId);
  const nowIso = new Date().toISOString();

  if (existing) {
    const patch: Partial<ElderRecord> = {
      display_name: params.displayName,
      full_name: params.fullName,
      child_name: params.childName || 'Family',
      phone_e164: params.phoneE164,
      preferred_language: params.preferredLanguage,
      consent_given: params.consentGiven,
      consent_recorded_at: params.consentGiven ? existing.consent_recorded_at ?? nowIso : null,
      consent_note: params.consentGiven ? params.consentNote : null,
      updated_at: nowIso,
    };
    if (params.hasCallsPaused) {
      patch.calls_paused = params.callsPaused;
      patch.paused_reason = params.callsPaused ? params.pausedReason : null;
      patch.paused_at = params.callsPaused ? existing.paused_at ?? nowIso : null;
    }

    const { data, error } = await db
      .from('elders')
      .update(patch)
      .eq('id', existing.id)
      .eq('owner_id', ownerId)
      .select('*')
      .single();
    if (error) throw toDatabaseError(error, 'updating elder profile');
    return data as ElderRecord;
  }

  const { data, error } = await db
    .from('elders')
    .insert({
      id: newId(),
      owner_id: ownerId,
      display_name: params.displayName,
      full_name: params.fullName,
      child_name: params.childName || 'Family',
      phone_e164: params.phoneE164,
      preferred_language: params.preferredLanguage,
      timezone: 'Asia/Kolkata',
      consent_given: params.consentGiven,
      consent_recorded_at: params.consentGiven ? nowIso : null,
      consent_note: params.consentGiven ? params.consentNote : null,
      calls_paused: params.hasCallsPaused ? params.callsPaused : false,
      paused_reason: params.hasCallsPaused && params.callsPaused ? params.pausedReason : null,
      paused_at: params.hasCallsPaused && params.callsPaused ? nowIso : null,
      created_at: nowIso,
      updated_at: nowIso,
    })
    .select('*')
    .single();
  if (error) throw toDatabaseError(error, 'creating elder profile');
  return data as ElderRecord;
}

export async function resumeElder(
  elderId?: string,
  ownerId = DEFAULT_OWNER_ID
): Promise<ElderRecord | null> {
  const target = elderId ? await getElderById(elderId, ownerId) : await getPrimaryElder(ownerId);
  if (!target) return null;
  const db = getSupabaseClient();
  const { data, error } = await db
    .from('elders')
    .update({
      calls_paused: false,
      paused_reason: null,
      paused_at: null,
      updated_at: new Date().toISOString(),
    })
    .eq('id', target.id)
    .eq('owner_id', ownerId)
    .select('*')
    .single();
  if (error) throw toDatabaseError(error, 'resuming calls');
  return data as ElderRecord;
}

export async function pauseElder(
  elderId: string,
  reason: string,
  nowIso = new Date().toISOString()
): Promise<void> {
  if (!isUuid(elderId)) return;
  const db = getSupabaseClient();
  const { error } = await db
    .from('elders')
    .update({
      calls_paused: true,
      paused_reason: reason.slice(0, 200),
      paused_at: nowIso,
      updated_at: nowIso,
    })
    .eq('id', elderId);
  if (error) throw toDatabaseError(error, 'pausing elder calls');
}

// -----------------------------------------------------------------------------
// Medicines & Call Times
// -----------------------------------------------------------------------------
export async function listMedicinesWithTimes(
  elderId: string,
  ownerId = DEFAULT_OWNER_ID
): Promise<MedicineWithCallTimes[]> {
  if (!isUuid(elderId)) return [];
  const db = getSupabaseClient();
  const { data: meds, error: medsErr } = await db
    .from('medicines')
    .select('*')
    .eq('elder_id', elderId)
    .eq('owner_id', ownerId)
    .eq('is_active', true)
    .order('created_at', { ascending: true });
  if (medsErr) throw toDatabaseError(medsErr, 'loading medicines');
  const medRows = (meds ?? []) as MedicineRecord[];
  if (medRows.length === 0) return [];

  const medIds = medRows.map((m) => m.id);
  const { data: times, error: timesErr } = await db
    .from('call_times')
    .select('*')
    .in('medicine_id', medIds)
    .eq('is_active', true)
    .order('time_hhmm', { ascending: true });
  if (timesErr) throw toDatabaseError(timesErr, 'loading call times');

  const timesByMed = new Map<string, CallTimeRecord[]>();
  for (const ct of (times ?? []) as CallTimeRecord[]) {
    const list = timesByMed.get(ct.medicine_id) ?? [];
    list.push(ct);
    timesByMed.set(ct.medicine_id, list);
  }

  return medRows.map((m) => ({
    ...m,
    call_times: timesByMed.get(m.id) ?? [],
  }));
}

export async function getMedicinesByIds(ids: string[]): Promise<Map<string, MedicineRecord>> {
  const uniqueIds = Array.from(new Set(ids.filter((id) => isUuid(id))));
  const map = new Map<string, MedicineRecord>();
  if (uniqueIds.length === 0) return map;
  const db = getSupabaseClient();
  const { data, error } = await db.from('medicines').select('*').in('id', uniqueIds);
  if (error) throw toDatabaseError(error, 'loading medicines');
  for (const row of (data ?? []) as MedicineRecord[]) {
    map.set(row.id, row);
  }
  return map;
}

export async function createMedicineWithTimes(params: {
  ownerId?: string;
  elderId?: string;
  name: string;
  note: string;
  times: string[];
}): Promise<MedicineWithCallTimes | null> {
  const ownerId = params.ownerId ?? DEFAULT_OWNER_ID;
  const elder = params.elderId
    ? await getElderById(params.elderId, ownerId)
    : await getPrimaryElder(ownerId);
  if (!elder) return null;

  const db = getSupabaseClient();
  const nowIso = new Date().toISOString();
  const medId = newId();

  const { data: medData, error: medErr } = await db
    .from('medicines')
    .insert({
      id: medId,
      owner_id: ownerId,
      elder_id: elder.id,
      medicine_name: params.name,
      note: params.note,
      is_active: true,
      created_at: nowIso,
      updated_at: nowIso,
    })
    .select('*')
    .single();
  if (medErr) throw toDatabaseError(medErr, 'creating medicine');

  const timeRows = params.times.map((t) => ({
    id: newId(),
    owner_id: ownerId,
    elder_id: elder.id,
    medicine_id: medId,
    time_hhmm: t,
    is_active: true,
    created_at: nowIso,
  }));

  const { data: ctData, error: ctErr } = await db
    .from('call_times')
    .insert(timeRows)
    .select('*');
  if (ctErr) {
    // Clean up orphaned medicine row if inserting times fails
    await db.from('medicines').delete().eq('id', medId);
    throw toDatabaseError(ctErr, 'saving medicine call times');
  }

  return {
    ...(medData as MedicineRecord),
    call_times: ((ctData ?? []) as CallTimeRecord[]).sort((a, b) =>
      a.time_hhmm.localeCompare(b.time_hhmm)
    ),
  };
}

export async function updateMedicineWithTimes(params: {
  ownerId?: string;
  medicineId: string;
  name: string;
  note: string;
  times: string[];
}): Promise<MedicineWithCallTimes | null> {
  if (!isUuid(params.medicineId)) return null;
  const ownerId = params.ownerId ?? DEFAULT_OWNER_ID;
  const db = getSupabaseClient();
  const nowIso = new Date().toISOString();

  const { data: medData, error: medErr } = await db
    .from('medicines')
    .update({
      medicine_name: params.name,
      note: params.note,
      updated_at: nowIso,
    })
    .eq('id', params.medicineId)
    .eq('owner_id', ownerId)
    .eq('is_active', true)
    .select('*')
    .maybeSingle();
  if (medErr) throw toDatabaseError(medErr, 'updating medicine');
  if (!medData) return null;

  const med = medData as MedicineRecord;

  // Replace call times for this medicine
  const { error: delErr } = await db
    .from('call_times')
    .delete()
    .eq('medicine_id', med.id)
    .eq('owner_id', ownerId);
  if (delErr) throw toDatabaseError(delErr, 'replacing medicine call times');

  const timeRows = params.times.map((t) => ({
    id: newId(),
    owner_id: ownerId,
    elder_id: med.elder_id,
    medicine_id: med.id,
    time_hhmm: t,
    is_active: true,
    created_at: nowIso,
  }));

  const { data: ctData, error: ctErr } = await db
    .from('call_times')
    .insert(timeRows)
    .select('*');
  if (ctErr) throw toDatabaseError(ctErr, 'saving updated call times');

  return {
    ...med,
    call_times: ((ctData ?? []) as CallTimeRecord[]).sort((a, b) =>
      a.time_hhmm.localeCompare(b.time_hhmm)
    ),
  };
}

export async function softDeleteMedicine(
  medicineId: string,
  ownerId = DEFAULT_OWNER_ID
): Promise<boolean> {
  if (!isUuid(medicineId)) return false;
  const db = getSupabaseClient();
  const nowIso = new Date().toISOString();

  const { data, error } = await db
    .from('medicines')
    .update({ is_active: false, updated_at: nowIso })
    .eq('id', medicineId)
    .eq('owner_id', ownerId)
    .eq('is_active', true)
    .select('id')
    .maybeSingle();
  if (error) throw toDatabaseError(error, 'deleting medicine');
  if (!data) return false;

  const { error: ctErr } = await db
    .from('call_times')
    .update({ is_active: false })
    .eq('medicine_id', medicineId)
    .eq('owner_id', ownerId);
  if (ctErr) throw toDatabaseError(ctErr, 'deactivating medicine call times');
  return true;
}

export async function clearElderSchedule(params: {
  ownerId?: string;
  clearElder: boolean;
}): Promise<{ removedMedicines: number; clearedElder: boolean }> {
  const ownerId = params.ownerId ?? DEFAULT_OWNER_ID;
  const elder = await getPrimaryElder(ownerId);
  if (!elder) return { removedMedicines: 0, clearedElder: false };

  const db = getSupabaseClient();
  const { count } = await db
    .from('medicines')
    .select('id', { head: true, count: 'exact' })
    .eq('elder_id', elder.id)
    .eq('owner_id', ownerId)
    .eq('is_active', true);

  const removedMedicines = count ?? 0;

  if (params.clearElder) {
    // Cascades cleanly to medicines, call_times, health_issues, family_members, push_subscriptions
    const { error } = await db
      .from('elders')
      .delete()
      .eq('id', elder.id)
      .eq('owner_id', ownerId);
    if (error) throw toDatabaseError(error, 'clearing elder profile');
    return { removedMedicines, clearedElder: true };
  }

  const nowIso = new Date().toISOString();
  const { error: medErr } = await db
    .from('medicines')
    .update({ is_active: false, updated_at: nowIso })
    .eq('elder_id', elder.id)
    .eq('owner_id', ownerId)
    .eq('is_active', true);
  if (medErr) throw toDatabaseError(medErr, 'clearing medicines');

  const { error: ctErr } = await db
    .from('call_times')
    .update({ is_active: false })
    .eq('elder_id', elder.id)
    .eq('owner_id', ownerId)
    .eq('is_active', true);
  if (ctErr) throw toDatabaseError(ctErr, 'clearing call times');

  return { removedMedicines, clearedElder: false };
}

export async function listDueActiveCallTimes(
  hhmms: string[],
  limit = 500
): Promise<CallTimeRecord[]> {
  if (hhmms.length === 0) return [];
  const db = getSupabaseClient();
  const { data, error } = await db
    .from('call_times')
    .select('*')
    .eq('is_active', true)
    .in('time_hhmm', hhmms)
    .order('created_at', { ascending: true })
    .limit(limit);
  if (error) throw toDatabaseError(error, 'loading due call times');
  return (data ?? []) as CallTimeRecord[];
}

export async function listAllActiveCallTimes(
  ownerId = DEFAULT_OWNER_ID,
  limit = 100
): Promise<CallTimeRecord[]> {
  const db = getSupabaseClient();
  const { data, error } = await db
    .from('call_times')
    .select('*')
    .eq('owner_id', ownerId)
    .eq('is_active', true)
    .order('time_hhmm', { ascending: true })
    .limit(limit);
  if (error) throw toDatabaseError(error, 'loading active call times');
  return (data ?? []) as CallTimeRecord[];
}

// -----------------------------------------------------------------------------
// Calls
// -----------------------------------------------------------------------------
export async function createCallSlotAtomic(
  record: CallRecord
): Promise<{ duplicate: boolean; call: CallRecord | null }> {
  const db = getSupabaseClient();
  const { data, error } = await db.from('calls').insert(record).select('*').single();
  if (error) {
    if (isPostgresUniqueViolation(error)) {
      return { duplicate: true, call: null };
    }
    throw toDatabaseError(error, 'creating call slot');
  }
  return { duplicate: false, call: data as CallRecord };
}

export async function getCallById(id: string): Promise<CallRecord | null> {
  if (!isUuid(id)) return null;
  const db = getSupabaseClient();
  const { data, error } = await db.from('calls').select('*').eq('id', id).maybeSingle();
  if (error) throw toDatabaseError(error, 'loading call record');
  return (data as CallRecord | null) ?? null;
}

export async function findCallByWebhookEventKey(key: string): Promise<CallRecord | null> {
  const db = getSupabaseClient();
  const { data, error } = await db
    .from('calls')
    .select('*')
    .eq('webhook_event_key', key)
    .maybeSingle();
  if (error) throw toDatabaseError(error, 'checking duplicate webhook event');
  return (data as CallRecord | null) ?? null;
}

export async function findCallByProviderAttemptId(attemptId: string): Promise<CallRecord | null> {
  const db = getSupabaseClient();
  const { data, error } = await db
    .from('calls')
    .select('*')
    .eq('provider_attempt_id', attemptId)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw toDatabaseError(error, 'looking up call attempt');
  return (data as CallRecord | null) ?? null;
}

export async function findCallByProviderInteractionId(
  interactionId: string
): Promise<CallRecord | null> {
  const db = getSupabaseClient();
  const { data, error } = await db
    .from('calls')
    .select('*')
    .eq('provider_interaction_id', interactionId)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw toDatabaseError(error, 'looking up call interaction');
  return (data as CallRecord | null) ?? null;
}

export async function updateCallById(
  id: string,
  patch: Partial<CallRecord>
): Promise<CallRecord | null> {
  if (!isUuid(id)) return null;
  const db = getSupabaseClient();
  const { data, error } = await db
    .from('calls')
    .update({ ...patch, updated_at: patch.updated_at ?? new Date().toISOString() })
    .eq('id', id)
    .select('*')
    .maybeSingle();
  if (error) throw toDatabaseError(error, 'updating call record');
  return (data as CallRecord | null) ?? null;
}

export async function listCalls(options?: {
  ownerId?: string;
  limit?: number;
  offset?: number;
}): Promise<{ calls: CallRecord[]; total: number }> {
  const ownerId = options?.ownerId ?? DEFAULT_OWNER_ID;
  const limit = Math.max(1, Math.min(500, Math.floor(options?.limit ?? 100)));
  const offset = Math.max(0, Math.floor(options?.offset ?? 0));
  const db = getSupabaseClient();

  const { data, error, count } = await db
    .from('calls')
    .select('*', { count: 'exact' })
    .eq('owner_id', ownerId)
    .order('called_at', { ascending: false })
    .range(offset, offset + limit - 1);
  if (error) throw toDatabaseError(error, 'loading calls');
  return {
    calls: (data ?? []) as CallRecord[],
    total: count ?? (data?.length ?? 0),
  };
}

export async function listActiveDialingCalls(limit = 100): Promise<CallRecord[]> {
  const db = getSupabaseClient();
  const { data, error } = await db
    .from('calls')
    .select('*')
    .in('call_status', ['dialing', 'connected'])
    .order('called_at', { ascending: true })
    .limit(limit);
  if (error) throw toDatabaseError(error, 'loading active calls');
  return (data ?? []) as CallRecord[];
}

export async function hasStaleDialingCallsForOwner(
  ownerId: string,
  cutoffIso: string
): Promise<boolean> {
  const db = getSupabaseClient();
  const { data, error } = await db
    .from('calls')
    .select('id')
    .eq('owner_id', ownerId)
    .in('call_status', ['dialing', 'connected'])
    .lte('called_at', cutoffIso)
    .limit(1);
  if (error) throw toDatabaseError(error, 'checking active calls');
  return (data?.length ?? 0) > 0;
}

export async function countActiveDialingCallsDb(sinceIso: string): Promise<string[]> {
  const db = getSupabaseClient();
  const { data, error } = await db
    .from('calls')
    .select('id')
    .in('call_status', ['dialing', 'connected'])
    .gt('called_at', sinceIso)
    .limit(200);
  if (error) throw toDatabaseError(error, 'counting active calls');
  return ((data ?? []) as Array<{ id: string }>).map((r) => r.id);
}

export async function expireStaleQueuedCalls(cutoffIso: string, nowIso: string): Promise<number> {
  const db = getSupabaseClient();
  const { data, error } = await db
    .from('calls')
    .update({
      call_status: 'failed',
      summary: 'Queued call expired before dialing line became available.',
      raw_model_error: 'Expired after waiting 5 minutes in queue.',
      updated_at: nowIso,
    })
    .eq('call_status', 'queued')
    .lte('created_at', cutoffIso)
    .select('id');
  if (error) throw toDatabaseError(error, 'expiring stale queued calls');
  return data?.length ?? 0;
}

export async function listQueuedCalls(limit = 50): Promise<CallRecord[]> {
  const db = getSupabaseClient();
  const { data, error } = await db
    .from('calls')
    .select('*')
    .eq('call_status', 'queued')
    .order('created_at', { ascending: true })
    .limit(limit);
  if (error) throw toDatabaseError(error, 'loading queued calls');
  return (data ?? []) as CallRecord[];
}

export async function listDueRetries(nowIso: string, limit = 50): Promise<CallRecord[]> {
  const db = getSupabaseClient();
  const { data, error } = await db
    .from('calls')
    .select('*')
    .in('call_status', ['no_answer', 'busy'])
    .eq('attempt_number', 1)
    .not('retry_scheduled_at', 'is', null)
    .lte('retry_scheduled_at', nowIso)
    .order('retry_scheduled_at', { ascending: true })
    .limit(limit);
  if (error) throw toDatabaseError(error, 'loading due retries');
  return (data ?? []) as CallRecord[];
}

/**
 * Atomically clears retry_scheduled_at so concurrent workers can never dispatch the same retry twice.
 */
export async function claimRetrySlot(callId: string, nowIso: string): Promise<boolean> {
  const db = getSupabaseClient();
  const { data, error } = await db
    .from('calls')
    .update({ retry_scheduled_at: null, updated_at: nowIso })
    .eq('id', callId)
    .not('retry_scheduled_at', 'is', null)
    .select('id')
    .maybeSingle();
  if (error) throw toDatabaseError(error, 'claiming retry slot');
  return Boolean(data);
}

// -----------------------------------------------------------------------------
// Health Issues
// -----------------------------------------------------------------------------
export async function getLatestOpenProblem(elderId: string): Promise<string> {
  if (!isUuid(elderId)) return '';
  const db = getSupabaseClient();
  const { data, error } = await db
    .from('health_issues')
    .select('summary')
    .eq('elder_id', elderId)
    .eq('status', 'open')
    .order('reported_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw toDatabaseError(error, 'loading latest health issue');
  return typeof data?.summary === 'string' ? data.summary : '';
}

export async function listHealthIssues(
  ownerId = DEFAULT_OWNER_ID,
  limit = 30
): Promise<HealthIssueRecord[]> {
  const db = getSupabaseClient();
  const { data, error } = await db
    .from('health_issues')
    .select('*')
    .eq('owner_id', ownerId)
    .order('reported_at', { ascending: false })
    .limit(Math.max(1, Math.min(200, limit)));
  if (error) throw toDatabaseError(error, 'loading health issues');
  return (data ?? []) as HealthIssueRecord[];
}

export async function insertHealthIssue(issue: HealthIssueRecord): Promise<void> {
  if (!isUuid(issue.elder_id)) return;
  const db = getSupabaseClient();
  const { error } = await db.from('health_issues').insert(issue);
  if (error) throw toDatabaseError(error, 'saving health issue');
}

export async function resolveHealthIssueById(
  issueId: string,
  ownerId = DEFAULT_OWNER_ID
): Promise<boolean> {
  if (!isUuid(issueId)) return false;
  const db = getSupabaseClient();
  const { data, error } = await db
    .from('health_issues')
    .update({
      status: 'resolved',
      resolved_at: new Date().toISOString(),
      resolution_note: 'Marked resolved by family.',
    })
    .eq('id', issueId)
    .eq('owner_id', ownerId)
    .select('id')
    .maybeSingle();
  if (error) throw toDatabaseError(error, 'resolving health issue');
  return Boolean(data);
}

export async function resolveOpenIssuesForElder(
  elderId: string,
  resolvedCallId: string,
  note: string,
  nowIso: string
): Promise<void> {
  if (!isUuid(elderId)) return;
  const db = getSupabaseClient();
  const { error } = await db
    .from('health_issues')
    .update({
      status: 'resolved',
      resolved_at: nowIso,
      resolved_call_id: isUuid(resolvedCallId) ? resolvedCallId : null,
      resolution_note: note,
    })
    .eq('elder_id', elderId)
    .eq('status', 'open');
  if (error) throw toDatabaseError(error, 'closing resolved health issues');
}

// -----------------------------------------------------------------------------
// Family Members
// -----------------------------------------------------------------------------
export async function listFamilyMembers(
  elderId: string,
  ownerId = DEFAULT_OWNER_ID
): Promise<FamilyRecord[]> {
  if (!isUuid(elderId)) return [];
  const db = getSupabaseClient();
  const { data, error } = await db
    .from('family_members')
    .select('*')
    .eq('elder_id', elderId)
    .eq('owner_id', ownerId)
    .order('created_at', { ascending: true });
  if (error) throw toDatabaseError(error, 'loading family contacts');
  return (data ?? []) as FamilyRecord[];
}

export async function createFamilyMember(params: {
  ownerId?: string;
  elderId?: string;
  fullName: string;
  relation: string;
  phoneE164: string;
  problemAlertsEnabled: boolean;
  noAnswerAlertsEnabled: boolean;
  preferredSummaryLanguage: string;
}): Promise<FamilyRecord | null> {
  const ownerId = params.ownerId ?? DEFAULT_OWNER_ID;
  const elder = params.elderId
    ? await getElderById(params.elderId, ownerId)
    : await getPrimaryElder(ownerId);
  if (!elder) return null;

  const db = getSupabaseClient();
  const nowIso = new Date().toISOString();
  const { data, error } = await db
    .from('family_members')
    .insert({
      id: newId(),
      owner_id: ownerId,
      elder_id: elder.id,
      full_name: params.fullName,
      relation: params.relation,
      phone_e164: params.phoneE164,
      problem_alerts_enabled: params.problemAlertsEnabled,
      no_answer_alerts_enabled: params.noAnswerAlertsEnabled,
      notification_status: 'pending',
      preferred_summary_language: params.preferredSummaryLanguage,
      created_at: nowIso,
      updated_at: nowIso,
    })
    .select('*')
    .single();
  if (error) throw toDatabaseError(error, 'adding family contact');
  return data as FamilyRecord;
}

export async function updateFamilyMember(params: {
  ownerId?: string;
  id: string;
  fullName: string;
  relation: string;
  phoneE164: string;
  problemAlertsEnabled: boolean;
  noAnswerAlertsEnabled: boolean;
  preferredSummaryLanguage: string;
}): Promise<FamilyRecord | null> {
  if (!isUuid(params.id)) return null;
  const ownerId = params.ownerId ?? DEFAULT_OWNER_ID;
  const db = getSupabaseClient();
  const { data, error } = await db
    .from('family_members')
    .update({
      full_name: params.fullName,
      relation: params.relation,
      phone_e164: params.phoneE164,
      problem_alerts_enabled: params.problemAlertsEnabled,
      no_answer_alerts_enabled: params.noAnswerAlertsEnabled,
      preferred_summary_language: params.preferredSummaryLanguage,
      updated_at: new Date().toISOString(),
    })
    .eq('id', params.id)
    .eq('owner_id', ownerId)
    .select('*')
    .maybeSingle();
  if (error) throw toDatabaseError(error, 'updating family contact');
  return (data as FamilyRecord | null) ?? null;
}

export async function toggleFamilyAlert(
  id: string,
  field: 'problem_alerts_enabled' | 'no_answer_alerts_enabled',
  value: boolean,
  ownerId = DEFAULT_OWNER_ID
): Promise<boolean> {
  if (!isUuid(id)) return false;
  const db = getSupabaseClient();
  const patch =
    field === 'problem_alerts_enabled'
      ? { problem_alerts_enabled: value, updated_at: new Date().toISOString() }
      : { no_answer_alerts_enabled: value, updated_at: new Date().toISOString() };
  const { data, error } = await db
    .from('family_members')
    .update(patch)
    .eq('id', id)
    .eq('owner_id', ownerId)
    .select('id')
    .maybeSingle();
  if (error) throw toDatabaseError(error, 'updating alert preference');
  return Boolean(data);
}

export async function deleteFamilyMember(
  id: string,
  ownerId = DEFAULT_OWNER_ID
): Promise<boolean> {
  if (!isUuid(id)) return false;
  const db = getSupabaseClient();
  const { data, error } = await db
    .from('family_members')
    .delete()
    .eq('id', id)
    .eq('owner_id', ownerId)
    .select('id')
    .maybeSingle();
  if (error) throw toDatabaseError(error, 'removing family contact');
  return Boolean(data);
}

// -----------------------------------------------------------------------------
// Push Subscriptions
// -----------------------------------------------------------------------------
export async function upsertPushSubscription(params: {
  ownerId?: string;
  elderId: string | null;
  endpoint: string;
  p256dh: string;
  auth: string;
  userAgent: string;
}): Promise<void> {
  const ownerId = params.ownerId ?? DEFAULT_OWNER_ID;
  const resolvedElderId =
    params.elderId && isUuid(params.elderId)
      ? params.elderId
      : (await getPrimaryElder(ownerId))?.id ?? null;

  const db = getSupabaseClient();
  const { error } = await db
    .from('push_subscriptions')
    .upsert(
      {
        owner_id: ownerId,
        elder_id: resolvedElderId,
        endpoint: params.endpoint,
        p256dh: params.p256dh,
        auth: params.auth,
        user_agent: params.userAgent,
        is_active: true,
        last_error: null,
      },
      { onConflict: 'endpoint' }
    );
  if (error) throw toDatabaseError(error, 'saving push subscription');
}

export async function deactivatePushSubscription(
  endpoint: string,
  ownerId?: string
): Promise<void> {
  const db = getSupabaseClient();
  let query = db.from('push_subscriptions').update({ is_active: false }).eq('endpoint', endpoint);
  if (ownerId) {
    query = query.eq('owner_id', ownerId);
  }
  const { error } = await query;
  if (error) throw toDatabaseError(error, 'deactivating push subscription');
}

export async function listActivePushSubscriptions(
  elderId: string | null,
  ownerId?: string
): Promise<PushSubscriptionRecord[]> {
  const db = getSupabaseClient();
  let query = db.from('push_subscriptions').select('*').eq('is_active', true).limit(500);
  if (ownerId) {
    query = query.eq('owner_id', ownerId);
  }
  if (elderId && isUuid(elderId)) {
    query = query.or(`elder_id.is.null,elder_id.eq.${elderId}`);
  }
  const { data, error } = await query;
  if (error) throw toDatabaseError(error, 'loading push subscriptions');
  return (data ?? []) as PushSubscriptionRecord[];
}

export async function deleteAccountData(ownerId: string): Promise<void> {
  const db = getSupabaseClient();
  // Delete child/independent tables explicitly owned by this user before deleting elders.
  const tables = [
    'call_vectors',
    'calls',
    'push_subscriptions',
    'health_issues',
    'family_members',
    'call_times',
    'medicines',
    'elders',
  ] as const;

  for (const table of tables) {
    const { error } = await db.from(table).delete().eq('owner_id', ownerId);
    if (error) throw toDatabaseError(error, `removing user data from ${table}`);
  }
}

export async function applyPushSubscriptionUpdates(
  updates: Array<{ id: string; deactivate: boolean; error: string | null }>
): Promise<void> {
  if (updates.length === 0) return;
  const db = getSupabaseClient();
  await Promise.all(
    updates.map((upd) =>
      db
        .from('push_subscriptions')
        .update({
          ...(upd.deactivate ? { is_active: false } : {}),
          last_error: upd.error,
        })
        .eq('id', upd.id)
    )
  );
}

// -----------------------------------------------------------------------------
// Call Semantic Vectors
// -----------------------------------------------------------------------------
export async function listCallVectorsByIds(
  callIds: string[]
): Promise<Map<string, CallVectorRecord>> {
  const validIds = Array.from(new Set(callIds.filter((id) => isUuid(id))));
  const map = new Map<string, CallVectorRecord>();
  if (validIds.length === 0) return map;
  const db = getSupabaseClient();
  const { data, error } = await db
    .from('call_vectors')
    .select('*')
    .in('call_id', validIds);
  if (error) throw toDatabaseError(error, 'loading call embeddings');
  for (const row of (data ?? []) as CallVectorRecord[]) {
    map.set(row.call_id, row);
  }
  return map;
}

export async function upsertCallVectors(rows: CallVectorRecord[]): Promise<void> {
  if (rows.length === 0) return;
  const validRows = rows.filter((r) => isUuid(r.call_id));
  if (validRows.length === 0) return;
  const db = getSupabaseClient();
  const { error } = await db
    .from('call_vectors')
    .upsert(validRows, { onConflict: 'call_id' });
  if (error) throw toDatabaseError(error, 'saving call embeddings');
}
