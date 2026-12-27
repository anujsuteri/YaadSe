import { getIstTodayParts, type CallDbRecord, type ElderRecord, type HealthIssueRecord } from './yaadseDb';

export type NotificationCategory = 'urgent' | 'problem' | 'no_answer' | 'call' | 'system';
export type NotificationFilter = 'all' | 'unread' | 'alerts' | 'calls';

export interface NotificationItem {
  id: string;
  category: NotificationCategory;
  title: string;
  body: string;
  timestamp: string;
  timeLabel: string;
  isToday: boolean;
  isAlert: boolean;
  isCall: boolean;
  actionType: 'issue' | 'call' | 'schedule' | 'none';
  issueId?: string;
  callId?: string;
}

const READ_STORAGE_KEY = 'yaadse_notifications_read_v1';
const DISMISSED_STORAGE_KEY = 'yaadse_notifications_dismissed_v1';

function readIdSet(key: string): Set<string> {
  if (typeof window === 'undefined') return new Set();
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? new Set(parsed.filter((v): v is string => typeof v === 'string')) : new Set();
  } catch {
    return new Set();
  }
}

function writeIdSet(key: string, set: Set<string>): void {
  if (typeof window === 'undefined') return;
  try {
    const trimmed = Array.from(set).slice(-300);
    window.localStorage.setItem(key, JSON.stringify(trimmed));
  } catch {
    // Ignore quota or private-mode errors
  }
}

export function getReadNotificationIds(): Set<string> {
  return readIdSet(READ_STORAGE_KEY);
}

export function saveReadNotificationIds(ids: Set<string>): void {
  writeIdSet(READ_STORAGE_KEY, ids);
}

export function getDismissedNotificationIds(): Set<string> {
  return readIdSet(DISMISSED_STORAGE_KEY);
}

export function saveDismissedNotificationIds(ids: Set<string>): void {
  writeIdSet(DISMISSED_STORAGE_KEY, ids);
}

export function formatRelativeTimeIst(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';

  const diffMs = Date.now() - date.getTime();
  const diffMin = Math.floor(diffMs / 60_000);
  if (diffMin >= 0 && diffMin < 1) return 'Just now';
  if (diffMin >= 1 && diffMin < 60) return `${diffMin}m ago`;

  const diffHr = Math.floor(diffMin / 60);
  const { doseDate } = getIstTodayParts();
  const itemDate = date.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });

  if (itemDate === doseDate) {
    if (diffHr < 6) return `${diffHr}h ago`;
    return date.toLocaleTimeString('en-IN', {
      timeZone: 'Asia/Kolkata',
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    });
  }

  const yesterday = new Date(Date.now() - 86_400_000).toLocaleDateString('en-CA', {
    timeZone: 'Asia/Kolkata',
  });
  if (itemDate === yesterday) {
    return 'Yesterday';
  }

  return date.toLocaleDateString('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: 'numeric',
    month: 'short',
  });
}

function isIsoTodayIst(iso: string): boolean {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return false;
  const { doseDate } = getIstTodayParts();
  return date.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }) === doseDate;
}

export function buildNotificationItems(params: {
  elder: ElderRecord | null;
  openIssues: HealthIssueRecord[];
  calls: CallDbRecord[];
}): NotificationItem[] {
  const { elder, openIssues, calls } = params;
  const items: NotificationItem[] = [];

  if (elder?.calls_paused) {
    const ts = elder.paused_at || new Date().toISOString();
    items.push({
      id: `sys-paused-${elder.id}-${elder.paused_at || 'active'}`,
      category: 'system',
      title: 'Reminder calls are paused',
      body: elder.paused_reason || `Scheduled calls for ${elder.display_name} are paused until you resume them.`,
      timestamp: ts,
      timeLabel: elder.paused_at ? formatRelativeTimeIst(elder.paused_at) : 'Active',
      isToday: elder.paused_at ? isIsoTodayIst(elder.paused_at) : true,
      isAlert: true,
      isCall: false,
      actionType: 'schedule',
    });
  }

  if (elder && (!elder.consent_given || !elder.consent_recorded_at)) {
    const consentTs = elder.consent_recorded_at || new Date().toISOString();
    items.push({
      id: `sys-consent-${elder.id}`,
      category: 'system',
      title: 'Consent needed before calling',
      body: `Record ${elder.display_name}’s consent in Schedule to enable reminder calls.`,
      timestamp: consentTs,
      timeLabel: elder.consent_recorded_at ? formatRelativeTimeIst(elder.consent_recorded_at) : 'Action needed',
      isToday: elder.consent_recorded_at ? isIsoTodayIst(elder.consent_recorded_at) : true,
      isAlert: true,
      isCall: false,
      actionType: 'schedule',
    });
  }

  for (const issue of openIssues) {
    const isUrgent = issue.severity === 'urgent';
    items.push({
      id: `issue-${issue.id}`,
      category: isUrgent ? 'urgent' : 'problem',
      title: isUrgent ? 'Urgent health concern' : 'Health follow-up needed',
      body: issue.summary,
      timestamp: issue.reported_at,
      timeLabel: formatRelativeTimeIst(issue.reported_at),
      isToday: isIsoTodayIst(issue.reported_at),
      isAlert: true,
      isCall: false,
      actionType: 'issue',
      issueId: issue.id,
    });
  }

  for (const call of calls) {
    const isNoAnswer =
      call.call_status === 'no_answer' ||
      call.call_status === 'busy' ||
      call.call_status === 'failed';
    const isUrgent = Boolean(call.urgent);
    const hasProblem = Boolean(call.problem);

    let category: NotificationCategory = 'call';
    let title = `${call.medicine_name || 'Check-in call'} logged`;
    let body =
      call.summary?.trim() ||
      (call.medicine_taken === 'yes'
        ? `Confirmed taken${call.mood ? ` · Mood: ${call.mood}` : ''}.`
        : call.medicine_taken === 'no'
          ? 'Dose was not taken during this call.'
          : 'Call completed.');

    if (isUrgent) {
      category = 'urgent';
      title = `Urgent: ${call.medicine_name || 'Check-in call'}`;
      body = call.problem || body;
    } else if (hasProblem) {
      category = 'problem';
      title = `Problem reported · ${call.medicine_name || 'Call'}`;
      body = call.problem || body;
    } else if (isNoAnswer) {
      category = 'no_answer';
      title = `No answer · ${call.medicine_name || 'Reminder call'}`;
      body = `Call could not be answered (${call.call_status.replace(/_/g, ' ')}). Consider checking in directly.`;
    } else if (call.medicine_taken === 'yes') {
      title = `${call.medicine_name || 'Medicine'} taken`;
    } else if (call.medicine_taken === 'no') {
      category = 'problem';
      title = `${call.medicine_name || 'Medicine'} missed`;
    }

    items.push({
      id: `call-${call.id}`,
      category,
      title,
      body,
      timestamp: call.called_at,
      timeLabel: formatRelativeTimeIst(call.called_at),
      isToday: isIsoTodayIst(call.called_at),
      isAlert: isUrgent || hasProblem || isNoAnswer || call.medicine_taken === 'no',
      isCall: true,
      actionType: 'call',
      callId: call.id,
    });
  }

  return items.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
}

export function countUnreadNotifications(items: NotificationItem[]): number {
  const read = getReadNotificationIds();
  const dismissed = getDismissedNotificationIds();
  return items.filter((item) => !dismissed.has(item.id) && !read.has(item.id)).length;
}
