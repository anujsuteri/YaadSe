/**
 * Supabase-ready mock data types and call history rows for /dashboard/history.
 * Field names use snake_case to mirror future Postgres table rows cleanly.
 * All records below are Sample data.
 */

export type HistoryDoseStatus = 'taken' | 'not_taken' | 'no_answer';
export type HistoryFilter = 'all' | 'missed' | 'problems';
export type HistoryViewMode = 'default' | 'loading' | 'empty' | 'no_results' | 'error';

export interface CallHistoryRow {
  id: string;
  elder_id: string;
  date_key: string; // YYYY-MM-DD (newest first)
  date_label: string;
  time_label: string;
  medicine_name: string;
  status: HistoryDoseStatus;
  one_line_summary: string;
  full_summary: string;
  mood: string;
  food: string;
  problem: string | null;
  duration_label: string;
  language: string;
  attempts: number;
  urgent?: boolean;
  triage_level?: 'normal' | 'follow-up' | 'urgent' | null;
  triage_confidence?: number | null;
  triage_source?: 'prism' | 'keyword_backup' | 'hybrid' | 'none' | null;
  stop_requested?: boolean;
  call_status?: string;
  review_status?: 'ready' | 'needs_review';
  transcript?: string | null;
  is_test_data?: boolean;
}

export const SAMPLE_CALL_HISTORY: CallHistoryRow[] = [
  {
    id: 'hist_012',
    elder_id: 'elder_001',
    date_key: '2026-12-24',
    date_label: 'Thursday, Dec 24',
    time_label: '5:00 PM',
    medicine_name: 'Vitamin D3 1000 IU',
    status: 'no_answer',
    one_line_summary: 'No answer after 2 attempts spaced 15 minutes apart.',
    full_summary:
      'YaadSe placed the first call at 5:00 PM and retried at 5:15 PM. Neither call was answered, so a no-answer alert was shared with family.',
    mood: 'Not recorded (no answer)',
    food: 'Not recorded (no answer)',
    problem: null,
    duration_label: '0:00',
    language: 'Hindi',
    attempts: 2,
  },
  {
    id: 'hist_011',
    elder_id: 'elder_001',
    date_key: '2026-12-24',
    date_label: 'Thursday, Dec 24',
    time_label: '1:30 PM',
    medicine_name: 'Metformin 500 mg',
    status: 'not_taken',
    one_line_summary: 'Skipped lunch dose and felt slightly light-headed.',
    full_summary:
      'Amma mentioned she had not eaten lunch yet and felt a little dizzy standing up. She skipped Metformin until after food; a problem alert was logged for family.',
    mood: 'A little low, slightly light-headed',
    food: 'Had not eaten lunch yet',
    problem: 'Reported mild dizziness before lunch. Family check-in suggested.',
    duration_label: '0:58',
    language: 'Hindi',
    attempts: 1,
  },
  {
    id: 'hist_010',
    elder_id: 'elder_001',
    date_key: '2026-12-24',
    date_label: 'Thursday, Dec 24',
    time_label: '8:00 AM',
    medicine_name: 'Amlodipine 5 mg',
    status: 'taken',
    one_line_summary: 'Taken with warm water after breakfast. Feeling rested.',
    full_summary:
      'Confirmed taking Amlodipine 5 mg right after breakfast with warm water. Slept well overnight and sounded cheerful.',
    mood: 'Rested and cheerful',
    food: 'Finished breakfast (poha and tea)',
    problem: null,
    duration_label: '0:42',
    language: 'Hindi',
    attempts: 1,
  },
  {
    id: 'hist_009',
    elder_id: 'elder_001',
    date_key: '2026-12-23',
    date_label: 'Wednesday, Dec 23',
    time_label: '9:00 PM',
    medicine_name: 'Atorvastatin 10 mg',
    status: 'taken',
    one_line_summary: 'Evening dose taken after dinner. Ready to rest.',
    full_summary:
      'Confirmed taking Atorvastatin 10 mg after dinner. No aches or discomfort reported before bedtime.',
    mood: 'Calm and sleepy',
    food: 'Had light dinner (khichdi)',
    problem: null,
    duration_label: '0:34',
    language: 'Hindi',
    attempts: 1,
  },
  {
    id: 'hist_008',
    elder_id: 'elder_001',
    date_key: '2026-12-23',
    date_label: 'Wednesday, Dec 23',
    time_label: '1:30 PM',
    medicine_name: 'Metformin 500 mg',
    status: 'taken',
    one_line_summary: 'Taken with lunch. Mild knee stiffness mentioned.',
    full_summary:
      'Amma took Metformin 500 mg with her afternoon meal. Mentioned her left knee felt slightly stiff during the morning walk.',
    mood: 'Doing fine overall',
    food: 'Finished lunch (dal, rice, sabzi)',
    problem: 'Mild left knee stiffness after walking.',
    duration_label: '0:52',
    language: 'Hindi',
    attempts: 1,
  },
  {
    id: 'hist_007',
    elder_id: 'elder_001',
    date_key: '2026-12-23',
    date_label: 'Wednesday, Dec 23',
    time_label: '8:00 AM',
    medicine_name: 'Amlodipine 5 mg',
    status: 'taken',
    one_line_summary: 'Confirmed taken on first call after breakfast.',
    full_summary:
      'Answered promptly at 8:00 AM and confirmed taking Amlodipine 5 mg after morning tea and toast.',
    mood: 'Bright and comfortable',
    food: 'Tea and toast',
    problem: null,
    duration_label: '0:38',
    language: 'Hindi',
    attempts: 1,
  },
  {
    id: 'hist_006',
    elder_id: 'elder_001',
    date_key: '2026-12-22',
    date_label: 'Tuesday, Dec 22',
    time_label: '9:00 PM',
    medicine_name: 'Atorvastatin 10 mg',
    status: 'taken',
    one_line_summary: 'Taken after dinner. Good evening.',
    full_summary:
      'Confirmed taking Atorvastatin 10 mg after dinner. Said she enjoyed chatting with grandchildren earlier.',
    mood: 'Happy and relaxed',
    food: 'Roti and vegetable soup',
    problem: null,
    duration_label: '0:44',
    language: 'Hindi',
    attempts: 1,
  },
  {
    id: 'hist_005',
    elder_id: 'elder_001',
    date_key: '2026-12-22',
    date_label: 'Tuesday, Dec 22',
    time_label: '1:30 PM',
    medicine_name: 'Metformin 500 mg',
    status: 'no_answer',
    one_line_summary: 'Phone went unanswered; neighbor said she was resting.',
    full_summary:
      'Two automated attempts at 1:30 PM and 1:45 PM went unanswered. Family later confirmed she was taking a short afternoon nap.',
    mood: 'Not recorded (no answer)',
    food: 'Not recorded (no answer)',
    problem: null,
    duration_label: '0:00',
    language: 'Hindi',
    attempts: 2,
  },
  {
    id: 'hist_004',
    elder_id: 'elder_001',
    date_key: '2026-12-22',
    date_label: 'Tuesday, Dec 22',
    time_label: '8:00 AM',
    medicine_name: 'Amlodipine 5 mg',
    status: 'taken',
    one_line_summary: 'Confirmed taken with water after breakfast.',
    full_summary:
      'Took Amlodipine 5 mg right on time after breakfast. Sounded energetic and ready for the morning.',
    mood: 'Rested and well',
    food: 'Idli and sambar',
    problem: null,
    duration_label: '0:36',
    language: 'Hindi',
    attempts: 1,
  },
  {
    id: 'hist_003',
    elder_id: 'elder_001',
    date_key: '2026-12-21',
    date_label: 'Monday, Dec 21',
    time_label: '9:00 PM',
    medicine_name: 'Atorvastatin 10 mg',
    status: 'not_taken',
    one_line_summary: 'Forgot to keep tablet beside bed. Took later?',
    full_summary:
      'Said the blister strip was in the kitchen and she was already in bed. Mentioned mild acidity after a late dinner.',
    mood: 'Slightly tired',
    food: 'Late dinner around 8:45 PM',
    problem: 'Mild acidity reported after dinner.',
    duration_label: '0:55',
    language: 'Hindi',
    attempts: 1,
  },
  {
    id: 'hist_002',
    elder_id: 'elder_001',
    date_key: '2026-12-21',
    date_label: 'Monday, Dec 21',
    time_label: '1:30 PM',
    medicine_name: 'Metformin 500 mg',
    status: 'taken',
    one_line_summary: 'Taken right after lunch. Feeling steady.',
    full_summary:
      'Confirmed taking Metformin 500 mg after lunch with no stomach upset or dizziness.',
    mood: 'Comfortable',
    food: 'Dal, roti, and curd',
    problem: null,
    duration_label: '0:39',
    language: 'Hindi',
    attempts: 1,
  },
  {
    id: 'hist_001',
    elder_id: 'elder_001',
    date_key: '2026-12-21',
    date_label: 'Monday, Dec 21',
    time_label: '8:00 AM',
    medicine_name: 'Amlodipine 5 mg',
    status: 'taken',
    one_line_summary: 'Taken after breakfast. Slept through the night.',
    full_summary:
      'Confirmed morning dose on the first call. Reported good sleep and normal appetite.',
    mood: 'Calm and rested',
    food: 'Oats porridge',
    problem: null,
    duration_label: '0:41',
    language: 'Hindi',
    attempts: 1,
  },
];

export interface GroupedHistorySection {
  date_key: string;
  date_label: string;
  items: CallHistoryRow[];
}

export function groupHistoryByDate(rows: CallHistoryRow[]): GroupedHistorySection[] {
  const map = new Map<string, GroupedHistorySection>();
  for (const row of rows) {
    const existing = map.get(row.date_key);
    if (existing) {
      existing.items.push(row);
    } else {
      map.set(row.date_key, {
        date_key: row.date_key,
        date_label: row.date_label,
        items: [row],
      });
    }
  }
  return Array.from(map.values()).sort((a, b) =>
    b.date_key.localeCompare(a.date_key)
  );
}
