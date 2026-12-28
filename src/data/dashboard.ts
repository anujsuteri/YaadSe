/**
 * Types and public preview defaults for the YaadSe family dashboard.
 * Field names use snake_case to mirror database table rows cleanly.
 */

export type TodayDoseStatus = 'taken' | 'not_taken' | 'no_answer' | 'upcoming';

export type DashboardViewMode = 'alerts' | 'all_good' | 'loading' | 'empty' | 'error';

export interface ElderProfileRow {
  id: string;
  display_name: string;
  full_name: string;
  preferred_language: string;
  phone_e164: string;
  phone_display: string;
  timezone: string;
}

export interface FamilyContactRow {
  id: string;
  elder_id: string;
  name: string;
  relationship: string;
  phone_e164: string;
  phone_display: string;
  is_primary: boolean;
}

export interface DoseLogRow {
  id: string;
  elder_id: string;
  medicine_name: string;
  dosage: string;
  meal_instruction: string;
  scheduled_time_label: string;
  scheduled_at: string;
  status: TodayDoseStatus;
  attempts: number;
}

export interface AlertRow {
  id: string;
  elder_id: string;
  dose_log_id: string | null;
  severity: 'problem' | 'missed_call';
  title: string;
  description: string;
  reported_at_label: string;
  acknowledged: boolean;
}

export interface CallSummaryRow {
  id: string;
  elder_id: string;
  called_at_label: string;
  duration_label: string;
  language: string;
  medicine: string;
  mood: string;
  food: string;
  problem: string | null;
  summary?: string | null;
  urgent?: boolean;
  triage_level?: 'normal' | 'follow-up' | 'urgent' | null;
  triage_confidence?: number | null;
  triage_source?: 'prism' | 'keyword_backup' | 'hybrid' | 'none' | null;
  stop_requested?: boolean;
  call_status?: string;
  review_status?: 'ready' | 'needs_review';
  raw_model_error?: string | null;
  transcript?: string | null;
  is_test_data?: boolean;
}

export interface WeeklyAdherenceRow {
  id: string;
  day_short: string;
  day_full: string;
  taken_count: number;
  missed_count: number;
}

export interface DashboardNotificationRow {
  id: string;
  title: string;
  time_label: string;
  kind: 'alert' | 'update';
}

export interface DashboardSnapshot {
  is_sample_data: boolean;
  date_label: string;
  elder: ElderProfileRow;
  family_contact: FamilyContactRow;
  doses: DoseLogRow[];
  alerts: AlertRow[];
  latest_call: CallSummaryRow | null;
  weekly_adherence: WeeklyAdherenceRow[];
  notifications: DashboardNotificationRow[];
}

export const SAMPLE_ELDER: ElderProfileRow = {
  id: 'elder_001',
  display_name: 'Amma',
  full_name: 'Kamala Devi',
  preferred_language: 'Hindi',
  phone_e164: '+919876543210',
  phone_display: '+91 98765 43210',
  timezone: 'Asia/Kolkata',
};

export const SAMPLE_FAMILY_CONTACT: FamilyContactRow = {
  id: 'fam_001',
  elder_id: 'elder_001',
  name: 'Rohan (Son)',
  relationship: 'Primary contact',
  phone_e164: '+919811122334',
  phone_display: '+91 98111 22334',
  is_primary: true,
};

export const SAMPLE_WEEKLY_ADHERENCE: WeeklyAdherenceRow[] = [
  { id: 'wk_mon', day_short: 'Mon', day_full: 'Monday', taken_count: 3, missed_count: 1 },
  { id: 'wk_tue', day_short: 'Tue', day_full: 'Tuesday', taken_count: 4, missed_count: 0 },
  { id: 'wk_wed', day_short: 'Wed', day_full: 'Wednesday', taken_count: 3, missed_count: 1 },
  { id: 'wk_thu', day_short: 'Thu', day_full: 'Thursday', taken_count: 4, missed_count: 0 },
  { id: 'wk_fri', day_short: 'Fri', day_full: 'Friday', taken_count: 2, missed_count: 2 },
  { id: 'wk_sat', day_short: 'Sat', day_full: 'Saturday', taken_count: 4, missed_count: 0 },
  { id: 'wk_sun', day_short: 'Sun', day_full: 'Sunday', taken_count: 2, missed_count: 1 },
];
