// Local JSON file datastore for YaadSe (stored in gitignored server/data/yaadse-db.json).
// Uses atomic temp-file write + rename so power loss or crashes cannot corrupt saved records.

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { TriageLevel, TriageProbabilities, TriageSource } from './sarvam/languages.ts';

export const LOCAL_OWNER_ID = 'local-owner';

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

export interface SamvaadScopeOverride {
  orgId?: string;
  workspaceId?: string;
  appId?: string;
  appVersion?: number;
  updated_at?: string;
}

export interface LocalDbSchema {
  version: 1;
  elders: ElderRecord[];
  medicines: MedicineRecord[];
  call_times: CallTimeRecord[];
  calls: CallRecord[];
  health_issues: HealthIssueRecord[];
  family: FamilyRecord[];
  push_subscriptions: PushSubscriptionRecord[];
  samvaad_scope?: SamvaadScopeOverride;
}

export function getDbFilePath(): string {
  const configured = process.env.DATA_FILE?.trim();
  if (configured) {
    return path.resolve(configured);
  }
  return path.resolve(process.cwd(), 'server', 'data', 'yaadse-db.json');
}

function emptyDb(): LocalDbSchema {
  return {
    version: 1,
    elders: [],
    medicines: [],
    call_times: [],
    calls: [],
    health_issues: [],
    family: [],
    push_subscriptions: [],
  };
}

let dbCache: {
  filePath: string;
  mtimeMs: number;
  size: number;
  data: LocalDbSchema;
} | null = null;

function cloneDb<T>(value: T): T {
  return structuredClone(value);
}

function normalizeLoadedDb(parsed: Partial<LocalDbSchema>): LocalDbSchema {
  return {
    version: 1,
    elders: Array.isArray(parsed.elders) ? parsed.elders : [],
    medicines: Array.isArray(parsed.medicines) ? parsed.medicines : [],
    call_times: Array.isArray(parsed.call_times) ? parsed.call_times : [],
    calls: Array.isArray(parsed.calls) ? parsed.calls : [],
    health_issues: Array.isArray(parsed.health_issues) ? parsed.health_issues : [],
    family: Array.isArray(parsed.family) ? parsed.family : [],
    push_subscriptions: Array.isArray(parsed.push_subscriptions) ? parsed.push_subscriptions : [],
    ...(parsed.samvaad_scope && typeof parsed.samvaad_scope === 'object'
      ? { samvaad_scope: parsed.samvaad_scope }
      : {}),
  };
}

export function clearDbCache(): void {
  dbCache = null;
}

export function readDb(): LocalDbSchema {
  const filePath = getDbFilePath();
  let stat: fs.Stats;
  try {
    stat = fs.statSync(filePath);
  } catch (err) {
    if ((err as NodeJS.ErrnoException)?.code === 'ENOENT') {
      dbCache = null;
      return emptyDb();
    }
    throw err;
  }

  if (
    dbCache &&
    dbCache.filePath === filePath &&
    dbCache.mtimeMs === stat.mtimeMs &&
    dbCache.size === stat.size
  ) {
    return cloneDb(dbCache.data);
  }

  const raw = fs.readFileSync(filePath, 'utf8');
  let parsed: Partial<LocalDbSchema>;
  try {
    parsed = JSON.parse(raw) as Partial<LocalDbSchema>;
  } catch (err) {
    const backupPath = `${filePath}.corrupt.${Date.now()}.bak`;
    try {
      fs.copyFileSync(filePath, backupPath);
    } catch {
      // Best-effort backup
    }
    throw new Error(
      `Local datastore is unreadable JSON (backup attempted at ${path.basename(backupPath)}): ${
        err instanceof Error ? err.message : 'parse error'
      }`
    );
  }

  const normalized = normalizeLoadedDb(parsed);
  dbCache = {
    filePath,
    mtimeMs: stat.mtimeMs,
    size: stat.size,
    data: normalized,
  };
  return cloneDb(normalized);
}

export function writeDb(db: LocalDbSchema): void {
  const filePath = getDbFilePath();
  const dir = path.dirname(filePath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  const uniqueSuffix = `${process.pid}.${Date.now()}.${crypto.randomBytes(6).toString('hex')}`;
  const tmpPath = `${filePath}.${uniqueSuffix}.tmp`;
  // Compact JSON when records grow large to reduce I/O overhead & disk footprint
  const isLarge = db.calls.length > 200;
  const serialized = isLarge ? JSON.stringify(db) : JSON.stringify(db, null, 2);
  try {
    fs.writeFileSync(tmpPath, serialized, 'utf8');
    fs.renameSync(tmpPath, filePath);
  } catch (err) {
    try {
      if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
    } catch {
      // Ignore cleanup failure
    }
    throw err;
  }
  try {
    const stat = fs.statSync(filePath);
    dbCache = {
      filePath,
      mtimeMs: stat.mtimeMs,
      size: stat.size,
      data: cloneDb(db),
    };
  } catch {
    dbCache = null;
  }
}

export function updateDb<T>(fn: (db: LocalDbSchema) => T): T {
  const db = readDb();
  const result = fn(db);
  writeDb(db);
  return result;
}

export function newId(): string {
  return crypto.randomUUID();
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
