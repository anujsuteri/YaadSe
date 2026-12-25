import type { CallRecordRow, MedicineTakenValue } from './callSummaryLogic';
import type { CallHistoryRow, HistoryDoseStatus } from '@/data/history';
import type { CallSummaryRow } from '@/data/dashboard';
import { getSupabaseClient, isSupabaseConfigured } from './supabaseClient';
import type { CallDbRecord } from './yaadseDb';

export { isSupabaseConfigured };

/**
 * Fetches summarized call records for the signed-in family owner via Supabase RLS.
 */
export async function fetchCallsFromSupabase(elderId?: string): Promise<CallRecordRow[] | null> {
  const client = getSupabaseClient();
  if (!client) return null;

  try {
    let q = client
      .from('calls')
      .select('*')
      .order('called_at', { ascending: false })
      .limit(50);
    if (elderId) {
      if (/^[0-9a-f-]{36}$/i.test(elderId)) {
        q = q.or(`elder_uuid.eq.${elderId},elder_id.eq.${elderId}`);
      } else {
        q = q.eq('elder_id', elderId);
      }
    }
    const { data, error } = await q;
    if (error || !Array.isArray(data)) return null;
    return data as CallRecordRow[];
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
  const date_key = d.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
  const date_label = d.toLocaleDateString('en-IN', {
    timeZone: 'Asia/Kolkata',
    weekday: 'long',
    month: 'short',
    day: 'numeric',
  });
  const time_label = d.toLocaleTimeString('en-IN', {
    timeZone: 'Asia/Kolkata',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });
  return { date_key, date_label, time_label };
}

export function mapCallRecordToHistoryRow(row: CallRecordRow | CallDbRecord): CallHistoryRow {
  const parts = formatCallDateParts(row.called_at);
  const callStatus = 'call_status' in row ? row.call_status : 'completed';
  const stopRequested = 'stop_requested' in row ? Boolean(row.stop_requested) : false;
  const takenLabel =
    row.medicine_taken === 'yes'
      ? 'Taken'
      : row.medicine_taken === 'no'
        ? 'Not taken'
        : 'Unclear';
  const summaryFallback =
    callStatus === 'queued'
      ? 'Queued — waiting for concurrency slot.'
      : callStatus === 'dialing'
        ? 'Dialing now via Samvaad.'
        : callStatus === 'no_answer'
          ? 'No answer on this call attempt.'
          : row.review_status === 'needs_review'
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
    language: row.language === 'hi-IN' ? 'Hindi' : row.language === 'en-IN' ? 'English' : row.language,
    attempts: row.attempts,
    urgent: row.urgent,
    stop_requested: stopRequested,
    call_status: callStatus,
    review_status: row.review_status,
    transcript: row.transcript,
    is_test_data: row.is_test_data,
  };
}

export function mapCallRecordToLatestSummary(row: CallRecordRow | CallDbRecord): CallSummaryRow {
  const parts = formatCallDateParts(row.called_at);
  const callStatus = 'call_status' in row ? row.call_status : 'completed';
  const stopRequested = 'stop_requested' in row ? Boolean(row.stop_requested) : false;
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
    language: row.language === 'hi-IN' ? 'Hindi' : row.language === 'en-IN' ? 'English' : row.language,
    medicine: `${row.medicine_name ?? 'Medicine check-in'} — ${takenText}`,
    mood: row.mood ?? 'Not mentioned',
    food: row.food ?? 'Not mentioned',
    problem: row.problem,
    urgent: row.urgent,
    stop_requested: stopRequested,
    call_status: callStatus,
    review_status: row.review_status,
    transcript: row.transcript,
    is_test_data: row.is_test_data,
  };
}
