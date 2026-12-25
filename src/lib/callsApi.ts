import type { CallRecordRow, MedicineTakenValue } from './callSummaryLogic';
import type { CallHistoryRow, HistoryDoseStatus } from '@/data/history';
import type { CallSummaryRow } from '@/data/dashboard';

export function isSupabaseConfigured(): boolean {
  const url = import.meta.env.VITE_SUPABASE_URL?.trim();
  const key = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim();
  return Boolean(url && key);
}

/**
 * Fetches summarized call records from the Supabase `calls` table.
 * Returns null if Supabase env vars are not configured or the request fails.
 */
export async function fetchCallsFromSupabase(elderId = 'elder_001'): Promise<CallRecordRow[] | null> {
  const supabaseUrl = import.meta.env.VITE_SUPABASE_URL?.trim().replace(/\/+$/, '');
  const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim();
  if (!supabaseUrl || !anonKey) return null;

  const query = new URLSearchParams({
    select: '*',
    elder_id: `eq.${elderId}`,
    order: 'called_at.desc',
    limit: '50',
  });

  try {
    const res = await fetch(`${supabaseUrl}/rest/v1/calls?${query.toString()}`, {
      method: 'GET',
      headers: {
        apikey: anonKey,
        Authorization: `Bearer ${anonKey}`,
        Accept: 'application/json',
      },
    });
    if (!res.ok) return null;
    const rows = (await res.json()) as unknown;
    return Array.isArray(rows) ? (rows as CallRecordRow[]) : null;
  } catch {
    return null;
  }
}

function mapTakenToHistoryStatus(taken: MedicineTakenValue): HistoryDoseStatus {
  if (taken === 'yes') return 'taken';
  if (taken === 'no') return 'not_taken';
  return 'no_answer';
}

function formatDurationLabel(seconds: number | null): string {
  if (seconds === null || !Number.isFinite(seconds) || seconds < 0) return '—';
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

function formatCallDateParts(iso: string): {
  date_key: string;
  date_label: string;
  time_label: string;
} {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) {
    return { date_key: '1970-01-01', date_label: 'Unknown date', time_label: '—' };
  }
  const date_key = d.toISOString().slice(0, 10);
  const date_label = d.toLocaleDateString('en-IN', {
    weekday: 'long',
    month: 'short',
    day: 'numeric',
  });
  const time_label = d.toLocaleTimeString('en-IN', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });
  return { date_key, date_label, time_label };
}

export function mapCallRecordToHistoryRow(row: CallRecordRow): CallHistoryRow {
  const parts = formatCallDateParts(row.called_at);
  const takenLabel =
    row.medicine_taken === 'yes'
      ? 'Taken'
      : row.medicine_taken === 'no'
        ? 'Not taken'
        : 'Unclear';
  const summaryFallback =
    row.review_status === 'needs_review'
      ? 'Summary needs review — open to read the call transcript.'
      : `Medicine status: ${takenLabel}.`;

  return {
    id: row.id,
    elder_id: row.elder_id,
    date_key: parts.date_key,
    date_label: parts.date_label,
    time_label: parts.time_label,
    medicine_name: row.medicine_name ?? 'Medicine check-in',
    status: mapTakenToHistoryStatus(row.medicine_taken),
    one_line_summary: row.summary ?? summaryFallback,
    full_summary: row.summary ?? summaryFallback,
    mood: row.mood ?? 'Not mentioned',
    food: row.food ?? 'Not mentioned',
    problem: row.problem,
    duration_label: formatDurationLabel(row.duration_seconds),
    language: row.language === 'hi-IN' ? 'Hindi' : row.language,
    attempts: row.attempts,
    urgent: row.urgent,
    review_status: row.review_status,
    transcript: row.transcript,
    is_test_data: row.is_test_data,
  };
}

export function mapCallRecordToLatestSummary(row: CallRecordRow): CallSummaryRow {
  const parts = formatCallDateParts(row.called_at);
  const takenText =
    row.medicine_taken === 'yes'
      ? 'Taken'
      : row.medicine_taken === 'no'
        ? 'Not taken'
        : 'Unclear';
  return {
    id: row.id,
    elder_id: row.elder_id,
    called_at_label: parts.time_label,
    duration_label: formatDurationLabel(row.duration_seconds),
    language: row.language === 'hi-IN' ? 'Hindi' : row.language,
    medicine: `${row.medicine_name ?? 'Medicine check-in'} — ${takenText}`,
    mood: row.mood ?? 'Not mentioned',
    food: row.food ?? 'Not mentioned',
    problem: row.problem,
    urgent: row.urgent,
    review_status: row.review_status,
    transcript: row.transcript,
    is_test_data: row.is_test_data,
  };
}
