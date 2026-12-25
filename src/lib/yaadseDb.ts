import { getSupabaseClient, getAccessToken } from './supabaseClient';
import { validateIndiaPhone } from '@/data/schedule';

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
  stop_requested: boolean;
  review_status: 'ready' | 'needs_review';
  outputs_source: string;
  raw_model_error: string | null;
  is_test_data: boolean;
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

export async function fetchPrimaryElder(ownerId: string): Promise<ElderRecord | null> {
  const client = getSupabaseClient();
  if (!client) return null;
  const { data, error } = await client
    .from('elders')
    .select('*')
    .eq('owner_id', ownerId)
    .order('created_at', { ascending: true })
    .limit(1)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return (data as ElderRecord | null) ?? null;
}

export async function upsertElder(params: {
  id?: string | null;
  ownerId: string;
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
  const client = getSupabaseClient();
  if (!client) throw new Error('Supabase is not configured.');
  const phoneE164 = toE164India(params.phoneInput);
  if (!phoneE164) throw new Error('Enter a valid +91 10-digit Indian phone number.');

  const fullName = params.fullName.trim();
  if (!fullName) throw new Error('Please enter your elder’s name.');
  const displayName =
    params.displayName?.trim() ||
    fullName.match(/\(([^)]+)\)/)?.[1]?.trim() ||
    fullName.split(/\s+/)[0] ||
    fullName;

  const consentRecordedAt = params.consentGiven
    ? params.previousConsentAt ?? new Date().toISOString()
    : null;

  const payload = {
    owner_id: params.ownerId,
    full_name: fullName,
    display_name: displayName.slice(0, 60),
    child_name: (params.childName.trim() || 'Family').slice(0, 80),
    phone_e164: phoneE164,
    preferred_language: params.preferredLanguage,
    timezone: 'Asia/Kolkata',
    consent_given: params.consentGiven,
    consent_recorded_at: consentRecordedAt,
    consent_note: params.consentNote?.trim() || (params.consentGiven ? 'Recorded in Schedule screen' : null),
    ...(params.callsPaused !== undefined
      ? {
          calls_paused: params.callsPaused,
          paused_reason: params.callsPaused ? (params.pausedReason ?? 'Paused by family') : null,
          paused_at: params.callsPaused ? new Date().toISOString() : null,
        }
      : {}),
  };

  if (params.id) {
    const { data, error } = await client
      .from('elders')
      .update(payload)
      .eq('id', params.id)
      .eq('owner_id', params.ownerId)
      .select('*')
      .single();
    if (error) throw new Error(error.message);
    return data as ElderRecord;
  }

  const { data, error } = await client.from('elders').insert(payload).select('*').single();
  if (error) throw new Error(error.message);
  return data as ElderRecord;
}

export async function resumeElderCalls(elderId: string, ownerId: string): Promise<void> {
  const client = getSupabaseClient();
  if (!client) throw new Error('Supabase is not configured.');
  const { error } = await client
    .from('elders')
    .update({ calls_paused: false, paused_reason: null, paused_at: null })
    .eq('id', elderId)
    .eq('owner_id', ownerId);
  if (error) throw new Error(error.message);
}

export async function fetchMedicinesWithTimes(elderId: string): Promise<MedicineWithTimes[]> {
  const client = getSupabaseClient();
  if (!client) return [];

  const { data: meds, error: medErr } = await client
    .from('medicines')
    .select('id,elder_id,medicine_name,note,is_active')
    .eq('elder_id', elderId)
    .eq('is_active', true)
    .order('created_at', { ascending: true });
  if (medErr) throw new Error(medErr.message);

  const { data: times, error: timeErr } = await client
    .from('call_times')
    .select('medicine_id,time_hhmm')
    .eq('elder_id', elderId)
    .eq('is_active', true)
    .order('time_hhmm', { ascending: true });
  if (timeErr) throw new Error(timeErr.message);

  const byMed = new Map<string, string[]>();
  for (const t of (times ?? []) as Array<{ medicine_id: string; time_hhmm: string }>) {
    const arr = byMed.get(t.medicine_id) ?? [];
    arr.push(t.time_hhmm);
    byMed.set(t.medicine_id, arr);
  }

  return ((meds ?? []) as Array<Omit<MedicineWithTimes, 'call_times'>>).map((m) => ({
    ...m,
    call_times: byMed.get(m.id) ?? [],
  }));
}

export async function saveMedicineWithTimes(params: {
  id?: string | null;
  ownerId: string;
  elderId: string;
  medicineName: string;
  note: string;
  callTimes: string[];
}): Promise<MedicineWithTimes> {
  const client = getSupabaseClient();
  if (!client) throw new Error('Supabase is not configured.');

  const cleanTimes = Array.from(
    new Set(params.callTimes.filter((t) => /^([01]\d|2[0-3]):[0-5]\d$/.test(t)))
  ).sort();
  if (cleanTimes.length === 0) throw new Error('Add at least one valid HH:MM call time.');

  let medicineId = params.id ?? null;
  if (medicineId) {
    const { error } = await client
      .from('medicines')
      .update({
        medicine_name: params.medicineName.trim(),
        note: params.note.trim(),
        is_active: true,
      })
      .eq('id', medicineId)
      .eq('owner_id', params.ownerId);
    if (error) throw new Error(error.message);

    // Replace call_times cleanly
    const { error: delErr } = await client
      .from('call_times')
      .delete()
      .eq('medicine_id', medicineId)
      .eq('owner_id', params.ownerId);
    if (delErr) throw new Error(delErr.message);
  } else {
    const { data, error } = await client
      .from('medicines')
      .insert({
        owner_id: params.ownerId,
        elder_id: params.elderId,
        medicine_name: params.medicineName.trim(),
        note: params.note.trim(),
        is_active: true,
      })
      .select('id')
      .single();
    if (error) throw new Error(error.message);
    medicineId = (data as { id: string }).id;
  }

  const timeRows = cleanTimes.map((time_hhmm) => ({
    owner_id: params.ownerId,
    elder_id: params.elderId,
    medicine_id: medicineId!,
    time_hhmm,
    is_active: true,
  }));
  const { error: insErr } = await client.from('call_times').insert(timeRows);
  if (insErr) throw new Error(insErr.message);

  return {
    id: medicineId!,
    elder_id: params.elderId,
    medicine_name: params.medicineName.trim(),
    note: params.note.trim(),
    is_active: true,
    call_times: cleanTimes,
  };
}

export async function deleteMedicine(medicineId: string, ownerId: string): Promise<void> {
  const client = getSupabaseClient();
  if (!client) throw new Error('Supabase is not configured.');
  const { error } = await client
    .from('medicines')
    .delete()
    .eq('id', medicineId)
    .eq('owner_id', ownerId);
  if (error) throw new Error(error.message);
}

export async function fetchCalls(ownerId: string, elderId?: string, limit = 60): Promise<CallDbRecord[]> {
  const client = getSupabaseClient();
  if (!client) return [];
  let q = client
    .from('calls')
    .select('*')
    .eq('owner_id', ownerId)
    .order('called_at', { ascending: false })
    .limit(limit);
  if (elderId) {
    if (/^[0-9a-f-]{36}$/i.test(elderId)) {
      q = q.or(`elder_uuid.eq.${elderId},elder_id.eq.${elderId}`);
    } else {
      q = q.eq('elder_id', elderId);
    }
  }
  const { data, error } = await q;
  if (error) throw new Error(error.message);
  return (data ?? []) as CallDbRecord[];
}

export async function fetchOpenHealthIssues(elderId: string): Promise<HealthIssueRecord[]> {
  const client = getSupabaseClient();
  if (!client) return [];
  const { data, error } = await client
    .from('health_issues')
    .select('*')
    .eq('elder_id', elderId)
    .eq('status', 'open')
    .order('reported_at', { ascending: false });
  if (error) throw new Error(error.message);
  return (data ?? []) as HealthIssueRecord[];
}

export async function resolveHealthIssue(
  issueId: string,
  ownerId: string,
  note = 'Marked resolved by family.'
): Promise<void> {
  const client = getSupabaseClient();
  if (!client) throw new Error('Supabase is not configured.');
  const { error } = await client
    .from('health_issues')
    .update({
      status: 'resolved',
      resolved_at: new Date().toISOString(),
      resolution_note: note,
    })
    .eq('id', issueId)
    .eq('owner_id', ownerId);
  if (error) throw new Error(error.message);
}

export async function fetchFamilyMembers(ownerId: string, elderId?: string): Promise<FamilyDbRecord[]> {
  const client = getSupabaseClient();
  if (!client) return [];
  let q = client
    .from('family')
    .select('*')
    .eq('owner_id', ownerId)
    .order('created_at', { ascending: true });
  if (elderId) q = q.eq('elder_id', elderId);
  const { data, error } = await q;
  if (error) throw new Error(error.message);
  return (data ?? []) as FamilyDbRecord[];
}

export async function saveFamilyMember(params: {
  id?: string | null;
  ownerId: string;
  elderId: string;
  fullName: string;
  relation: string;
  phoneInput: string;
  problemAlertsEnabled: boolean;
  noAnswerAlertsEnabled: boolean;
}): Promise<FamilyDbRecord> {
  const client = getSupabaseClient();
  if (!client) throw new Error('Supabase is not configured.');
  const phoneE164 = toE164India(params.phoneInput);
  if (!phoneE164) throw new Error('Enter a valid +91 10-digit Indian phone number.');

  const payload = {
    owner_id: params.ownerId,
    elder_id: params.elderId,
    full_name: params.fullName.trim(),
    relation: params.relation.trim(),
    phone_e164: phoneE164,
    problem_alerts_enabled: params.problemAlertsEnabled,
    no_answer_alerts_enabled: params.noAnswerAlertsEnabled,
  };

  if (params.id) {
    const { data, error } = await client
      .from('family')
      .update(payload)
      .eq('id', params.id)
      .eq('owner_id', params.ownerId)
      .select('*')
      .single();
    if (error) throw new Error(error.message);
    return data as FamilyDbRecord;
  }

  const { data, error } = await client
    .from('family')
    .insert({ ...payload, notification_status: 'pending' })
    .select('*')
    .single();
  if (error) throw new Error(error.message);
  return data as FamilyDbRecord;
}

export async function deleteFamilyMember(id: string, ownerId: string): Promise<void> {
  const client = getSupabaseClient();
  if (!client) throw new Error('Supabase is not configured.');
  const { error } = await client.from('family').delete().eq('id', id).eq('owner_id', ownerId);
  if (error) throw new Error(error.message);
}

export async function toggleFamilyAlertField(
  id: string,
  ownerId: string,
  field: 'problem_alerts_enabled' | 'no_answer_alerts_enabled',
  nextValue: boolean
): Promise<void> {
  const client = getSupabaseClient();
  if (!client) throw new Error('Supabase is not configured.');
  const { error } = await client
    .from('family')
    .update({ [field]: nextValue })
    .eq('id', id)
    .eq('owner_id', ownerId);
  if (error) throw new Error(error.message);
}

export async function triggerStartCall(params: {
  elderId: string;
  medicineName: string;
  medicineNote?: string;
  childName?: string;
  preferredLanguage?: string;
  isTestData?: boolean;
}): Promise<{ ok: boolean; status?: string; reason?: string; error?: string; call_id?: string | null }> {
  const supabaseUrl = import.meta.env.VITE_SUPABASE_URL?.trim().replace(/\/+$/, '');
  const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim();
  const token = await getAccessToken();
  if (!supabaseUrl || !anonKey || !token) {
    return { ok: false, error: 'Please sign in first.' };
  }

  const currentOrigin = typeof window !== 'undefined' ? window.location.origin : '';
  let res: Response;
  try {
    res = await fetch(`${supabaseUrl}/functions/v1/start-call`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        apikey: anonKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        elder_id: params.elderId,
        medicine_name: params.medicineName,
        medicine_note: params.medicineNote ?? '',
        child_name: params.childName,
        preferred_language: params.preferredLanguage,
        is_test_data: params.isTestData === true,
      }),
    });
  } catch {
    return {
      ok: false,
      error: `Could not reach the start-call Edge Function. Make sure start-call is deployed in Supabase and ${currentOrigin || 'this site URL'} is added to the ALLOWED_ORIGINS secret.`,
    };
  }

  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  return {
    ok: res.ok && data.ok === true,
    status: typeof data.status === 'string' ? data.status : undefined,
    reason: typeof data.reason === 'string' ? data.reason : undefined,
    error: typeof data.error === 'string' ? data.error : undefined,
    call_id: typeof data.call_id === 'string' ? data.call_id : null,
  };
}

export async function triggerTestPush(elderId?: string | null): Promise<{ ok: boolean; sent: number; error?: string }> {
  const supabaseUrl = import.meta.env.VITE_SUPABASE_URL?.trim().replace(/\/+$/, '');
  const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim();
  const token = await getAccessToken();
  if (!supabaseUrl || !anonKey || !token) {
    return { ok: false, sent: 0, error: 'Please sign in first.' };
  }
  const currentOrigin = typeof window !== 'undefined' ? window.location.origin : '';
  let res: Response;
  try {
    res = await fetch(`${supabaseUrl}/functions/v1/send-push`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        apikey: anonKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        elder_id: elderId ?? null,
        title: 'YaadSe test alert',
        body: 'Web Push notifications are active on this device.',
        kind: 'test',
      }),
    });
  } catch {
    return {
      ok: false,
      sent: 0,
      error: `Could not reach the send-push Edge Function. Make sure send-push is deployed in Supabase and ${currentOrigin || 'this site URL'} is added to ALLOWED_ORIGINS.`,
    };
  }
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  return {
    ok: res.ok && data.ok === true,
    sent: typeof data.sent === 'number' ? data.sent : 0,
    error:
      typeof data.skipped === 'string'
        ? data.skipped
        : typeof data.error === 'string'
          ? data.error
          : undefined,
  };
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
