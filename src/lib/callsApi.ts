import type { CallRecordRow, MedicineTakenValue } from './callSummaryLogic';
import type { CallHistoryRow, HistoryDoseStatus } from '@/data/history';
import type { CallSummaryRow } from '@/data/dashboard';
import type { CallDbRecord } from './yaadseDb';
import { getLanguageNameForBcp47 } from './sarvamExtras';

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

  const triageLevel = 'triage_level' in row ? row.triage_level ?? null : null;
  const triageConfidence = 'triage_confidence' in row ? row.triage_confidence ?? null : null;
  const triageSource = 'triage_source' in row ? row.triage_source ?? null : null;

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
    language: getLanguageNameForBcp47(row.language),
    attempts: row.attempts,
    urgent: row.urgent,
    triage_level: triageLevel,
    triage_confidence: triageConfidence,
    triage_source: triageSource,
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
  const triageLevel = 'triage_level' in row ? row.triage_level ?? null : null;
  const triageConfidence = 'triage_confidence' in row ? row.triage_confidence ?? null : null;
  const triageSource = 'triage_source' in row ? row.triage_source ?? null : null;
  const takenText =
    row.medicine_taken === 'yes'
      ? 'Taken'
      : row.medicine_taken === 'no'
        ? 'Not taken'
        : 'Unclear';
  const rawModelError = 'raw_model_error' in row ? row.raw_model_error ?? null : null;
  const statusSummaryFallback =
    callStatus === 'queued'
      ? 'Queued — waiting for the active call line to finish.'
      : callStatus === 'dialing'
        ? 'Dialing now via Samvaad…'
        : callStatus === 'no_answer'
          ? 'Call was not answered.'
          : callStatus === 'busy'
            ? 'Phone line was busy.'
            : callStatus === 'failed'
              ? rawModelError || 'Call attempt failed before connecting.'
              : null;
  return {
    id: row.id,
    elder_id: row.elder_id,
    called_at_label: parts.time_label,
    duration_label: formatDurationLabel(row.duration_seconds),
    language: getLanguageNameForBcp47(row.language),
    medicine: `${row.medicine_name ?? 'Medicine check-in'} — ${takenText}`,
    mood: row.mood ?? 'Not mentioned',
    food: row.food ?? 'Not mentioned',
    problem: row.problem,
    summary: row.summary ?? statusSummaryFallback,
    urgent: row.urgent,
    triage_level: triageLevel,
    triage_confidence: triageConfidence,
    triage_source: triageSource,
    stop_requested: stopRequested,
    call_status: callStatus,
    review_status: row.review_status,
    raw_model_error: rawModelError,
    transcript: row.transcript,
    is_test_data: row.is_test_data,
  };
}
