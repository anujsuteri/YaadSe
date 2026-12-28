/**
 * Supabase-ready mock data types and snapshots for the YaadSe family dashboard.
 * Field names use snake_case to mirror future Postgres table rows cleanly.
 * All records below are Sample data.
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

export const DASHBOARD_SNAPSHOT_ALERTS: DashboardSnapshot = {
  is_sample_data: true,
  date_label: 'Thursday, Dec 24',
  elder: SAMPLE_ELDER,
  family_contact: SAMPLE_FAMILY_CONTACT,
  doses: [
    {
      id: 'dose_001',
      elder_id: 'elder_001',
      medicine_name: 'Amlodipine',
      dosage: '5 mg',
      meal_instruction: 'After breakfast',
      scheduled_time_label: '8:00 AM',
      scheduled_at: '2026-12-24T08:00:00+05:30',
      status: 'taken',
      attempts: 1,
    },
    {
      id: 'dose_002',
      elder_id: 'elder_001',
      medicine_name: 'Metformin',
      dosage: '500 mg',
      meal_instruction: 'With lunch',
      scheduled_time_label: '1:30 PM',
      scheduled_at: '2026-12-24T13:30:00+05:30',
      status: 'not_taken',
      attempts: 1,
    },
    {
      id: 'dose_003',
      elder_id: 'elder_001',
      medicine_name: 'Vitamin D3',
      dosage: '1000 IU',
      meal_instruction: 'With evening tea',
      scheduled_time_label: '5:00 PM',
      scheduled_at: '2026-12-24T17:00:00+05:30',
      status: 'no_answer',
      attempts: 2,
    },
    {
      id: 'dose_004',
      elder_id: 'elder_001',
      medicine_name: 'Atorvastatin',
      dosage: '10 mg',
      meal_instruction: 'After dinner',
      scheduled_time_label: '9:00 PM',
      scheduled_at: '2026-12-24T21:00:00+05:30',
      status: 'upcoming',
      attempts: 0,
    },
  ],
  alerts: [
    {
      id: 'alert_001',
      elder_id: 'elder_001',
      dose_log_id: 'dose_002',
      severity: 'problem',
      title: 'Reported feeling light-headed at lunch',
      description:
        'Amma skipped Metformin 500 mg because she had not eaten lunch yet and felt a little dizzy.',
      reported_at_label: '1:32 PM',
      acknowledged: false,
    },
    {
      id: 'alert_002',
      elder_id: 'elder_001',
      dose_log_id: 'dose_003',
      severity: 'missed_call',
      title: 'No answer for 5:00 PM call',
      description:
        'We tried twice (5:00 PM and 5:15 PM) without reaching Amma about Vitamin D3.',
      reported_at_label: '5:16 PM',
      acknowledged: false,
    },
  ],
  latest_call: {
    id: 'call_002',
    elder_id: 'elder_001',
    called_at_label: '1:30 PM',
    duration_label: '0:58',
    language: 'Hindi',
    medicine: 'Metformin 500 mg — Not taken',
    mood: 'A little low, slightly light-headed',
    food: 'Had not eaten lunch yet',
    problem: 'Felt dizzy before lunch. Worth a quick check-in call.',
  },
  weekly_adherence: SAMPLE_WEEKLY_ADHERENCE,
  notifications: [
    {
      id: 'notif_1',
      title: 'No answer for 5:00 PM Vitamin D3 call',
      time_label: '5:16 PM',
      kind: 'alert',
    },
    {
      id: 'notif_2',
      title: 'Amma reported feeling light-headed at lunch',
      time_label: '1:32 PM',
      kind: 'alert',
    },
    {
      id: 'notif_3',
      title: 'Amlodipine 5 mg confirmed taken',
      time_label: '8:02 AM',
      kind: 'update',
    },
  ],
};

export const DASHBOARD_SNAPSHOT_ALL_GOOD: DashboardSnapshot = {
  is_sample_data: true,
  date_label: 'Thursday, Dec 24',
  elder: SAMPLE_ELDER,
  family_contact: SAMPLE_FAMILY_CONTACT,
  doses: [
    {
      id: 'dose_ok_1',
      elder_id: 'elder_001',
      medicine_name: 'Amlodipine',
      dosage: '5 mg',
      meal_instruction: 'After breakfast',
      scheduled_time_label: '8:00 AM',
      scheduled_at: '2026-12-24T08:00:00+05:30',
      status: 'taken',
      attempts: 1,
    },
    {
      id: 'dose_ok_2',
      elder_id: 'elder_001',
      medicine_name: 'Metformin',
      dosage: '500 mg',
      meal_instruction: 'With lunch',
      scheduled_time_label: '1:30 PM',
      scheduled_at: '2026-12-24T13:30:00+05:30',
      status: 'taken',
      attempts: 1,
    },
    {
      id: 'dose_ok_3',
      elder_id: 'elder_001',
      medicine_name: 'Atorvastatin',
      dosage: '10 mg',
      meal_instruction: 'After dinner',
      scheduled_time_label: '9:00 PM',
      scheduled_at: '2026-12-24T21:00:00+05:30',
      status: 'upcoming',
      attempts: 0,
    },
  ],
  alerts: [],
  latest_call: {
    id: 'call_ok_2',
    elder_id: 'elder_001',
    called_at_label: '1:30 PM',
    duration_label: '0:41',
    language: 'Hindi',
    medicine: 'Metformin 500 mg — Taken',
    mood: 'Calm and rested',
    food: 'Finished lunch (dal and roti)',
    problem: null,
  },
  weekly_adherence: [
    { id: 'wk_ok_mon', day_short: 'Mon', day_full: 'Monday', taken_count: 3, missed_count: 0 },
    { id: 'wk_ok_tue', day_short: 'Tue', day_full: 'Tuesday', taken_count: 3, missed_count: 0 },
    { id: 'wk_ok_wed', day_short: 'Wed', day_full: 'Wednesday', taken_count: 3, missed_count: 0 },
    { id: 'wk_ok_thu', day_short: 'Thu', day_full: 'Thursday', taken_count: 2, missed_count: 0 },
    { id: 'wk_ok_fri', day_short: 'Fri', day_full: 'Friday', taken_count: 3, missed_count: 0 },
    { id: 'wk_ok_sat', day_short: 'Sat', day_full: 'Saturday', taken_count: 3, missed_count: 0 },
    { id: 'wk_ok_sun', day_short: 'Sun', day_full: 'Sunday', taken_count: 3, missed_count: 0 },
  ],
  notifications: [
    {
      id: 'notif_ok_1',
      title: 'Metformin 500 mg confirmed taken',
      time_label: '1:31 PM',
      kind: 'update',
    },
    {
      id: 'notif_ok_2',
      title: 'Amlodipine 5 mg confirmed taken',
      time_label: '8:02 AM',
      kind: 'update',
    },
  ],
};

export const DASHBOARD_SNAPSHOT_EMPTY: DashboardSnapshot = {
  is_sample_data: true,
  date_label: 'Thursday, Dec 24',
  elder: SAMPLE_ELDER,
  family_contact: SAMPLE_FAMILY_CONTACT,
  doses: [],
  alerts: [],
  latest_call: null,
  weekly_adherence: [],
  notifications: [],
};
