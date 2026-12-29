import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { HugeiconsIcon } from '@hugeicons/react';
import {
  RefreshIcon,
  PlusSignIcon,
  Cancel01Icon,
} from '@hugeicons/core-free-icons';
import type { DoseLogRow, TodayDoseStatus, WeeklyAdherenceRow } from '@/data/dashboard';
import { formatTime12Hour } from '@/data/schedule';
import { StatusBadge } from '@/components/StatusBadge';
import { DashboardWeeklyChart } from '@/components/dashboard/DashboardWeeklyChart';
import { DashboardSkeleton } from '@/components/dashboard/DashboardSkeleton';
import { FilledIcon } from '@/components/dashboard/FilledIcon';
import { TriageBadge } from '@/components/dashboard/TriageBadge';
import { SummaryTranslateBar } from '@/components/dashboard/SummaryTranslateBar';
import { resolveCallTriageLevel } from '@/lib/sarvamExtras';
import {
  buildNotificationItems,
  countUnreadNotifications,
  getReadNotificationIds,
} from '@/lib/notifications';
import { haptic } from '@/lib/haptics';
import { AnimatePresence, motion } from 'motion/react';
import { ScrollReveal, SPRING_SNAPPY, YAADSE_EASE } from '@/components/Reveal';
import { mapCallRecordToLatestSummary } from '@/lib/callsApi';
import { useAuth } from '@/context/AuthContext';
import {
  fetchCalls,
  fetchElders,
  fetchMedicinesWithTimes,
  fetchOpenHealthIssues,
  formatPhoneDisplay,
  getIstTodayParts,
  resolveHealthIssue,
  resumeElderCalls,
  triggerStartCall,
  type CallDbRecord,
  type ElderRecord,
  type HealthIssueRecord,
  type MedicineWithTimes,
} from '@/lib/yaadseDb';

function buildWeeklyAdherence(calls: CallDbRecord[]): WeeklyAdherenceRow[] {
  const days: WeeklyAdherenceRow[] = [];
  const now = new Date();
  for (let i = 6; i >= 0; i--) {
    const d = new Date(now.getTime() - i * 86400_000);
    const key = d.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
    const dayShort = d.toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', weekday: 'short' });
    const dayFull = d.toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', weekday: 'long' });
    const matching = calls.filter((c) => {
      const cKey =
        c.dose_date ||
        new Date(c.called_at).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
      return cKey === key;
    });
    const taken = matching.filter((c) => c.medicine_taken === 'yes').length;
    const missed = matching.filter(
      (c) =>
        c.medicine_taken === 'no' ||
        c.call_status === 'no_answer' ||
        c.call_status === 'busy' ||
        c.call_status === 'failed'
    ).length;
    days.push({
      id: `wk_${key}`,
      day_short: dayShort,
      day_full: dayFull,
      taken_count: taken,
      missed_count: missed,
    });
  }
  return days;
}

export function DashboardPage() {
  const { user } = useAuth();
  const [notifOpen, setNotifOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [elders, setElders] = useState<ElderRecord[]>([]);
  const [selectedElderId, setSelectedElderId] = useState<string | null>(null);
  const [elder, setElder] = useState<ElderRecord | null>(null);
  const [medicines, setMedicines] = useState<MedicineWithTimes[]>([]);
  const [allCalls, setAllCalls] = useState<CallDbRecord[]>([]);
  const [allOpenIssues, setAllOpenIssues] = useState<HealthIssueRecord[]>([]);

  const [testCallBusy, setTestCallBusy] = useState(false);
  const [testCallMessage, setTestCallMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [resolvingId, setResolvingId] = useState<string | null>(null);
  const [resuming, setResuming] = useState(false);

  const bellRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);

  const loadData = useCallback(
    async (options?: { silent?: boolean; sync?: boolean; elderId?: string | null }) => {
      if (!options?.silent) {
        setLoading(true);
        setErrorMsg('');
      }
      try {
        const list = await fetchElders();
        setElders(list);
        const preferredId = options?.elderId ?? selectedElderId;
        const active =
          (preferredId ? list.find((e) => e.id === preferredId) : undefined) ?? list[0] ?? null;
        setElder(active);
        setSelectedElderId(active?.id ?? null);
        if (!active) {
          setMedicines([]);
          setAllCalls([]);
          setAllOpenIssues([]);
          return;
        }
        const [medRows, callRows, issueRows] = await Promise.all([
          fetchMedicinesWithTimes(active.id),
          fetchCalls(120, { sync: Boolean(options?.sync) }),
          fetchOpenHealthIssues(),
        ]);
        setMedicines(medRows);
        setAllCalls(callRows);
        setAllOpenIssues(issueRows);
      } catch (err) {
        if (!options?.silent) {
          setErrorMsg(err instanceof Error ? err.message : 'Could not load dashboard data.');
        }
      } finally {
        if (!options?.silent) {
          setLoading(false);
        }
      }
    },
    [selectedElderId]
  );

  const calls = useMemo(() => {
    if (!elder) return [];
    const matching = allCalls.filter(
      (c) => c.elder_uuid === elder.id || c.elder_id === elder.id
    );
    return matching;
  }, [allCalls, elder]);

  const openIssues = useMemo(() => {
    if (!elder) return [];
    return allOpenIssues.filter((i) => i.elder_id === elder.id);
  }, [allOpenIssues, elder]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const hasActiveCall = useMemo(
    () =>
      calls.some(
        (c) =>
          c.call_status === 'dialing' ||
          c.call_status === 'connected' ||
          c.call_status === 'queued'
      ),
    [calls]
  );

  useEffect(() => {
    if (!hasActiveCall) return;
    const timer = window.setInterval(() => {
      void loadData({ silent: true, sync: true });
    }, 6000);
    return () => window.clearInterval(timer);
  }, [hasActiveCall, loadData]);

  useEffect(() => {
    if (!notifOpen) return;
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setNotifOpen(false);
        bellRef.current?.focus();
      }
    };
    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as Node;
      if (
        popoverRef.current &&
        !popoverRef.current.contains(target) &&
        bellRef.current &&
        !bellRef.current.contains(target)
      ) {
        setNotifOpen(false);
      }
    };
    window.addEventListener('keydown', handleKey);
    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      window.removeEventListener('keydown', handleKey);
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [notifOpen]);

  const istToday = useMemo(() => getIstTodayParts(), []);

  const doses: DoseLogRow[] = useMemo(() => {
    if (!elder) return [];
    const list: DoseLogRow[] = [];
    for (const med of medicines) {
      for (const hhmm of med.call_times) {
        const matchCall = calls.find(
          (c) =>
            !c.is_test_data &&
            (c.dose_date === istToday.doseDate ||
              new Date(c.called_at).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }) ===
                istToday.doseDate) &&
            (c.medicine_id === med.id || c.medicine_name === med.medicine_name) &&
            c.scheduled_time_hhmm === hhmm
        );
        let status: TodayDoseStatus = 'upcoming';
        if (matchCall) {
          if (matchCall.medicine_taken === 'yes') status = 'taken';
          else if (matchCall.medicine_taken === 'no') status = 'not_taken';
          else if (
            matchCall.call_status === 'no_answer' ||
            matchCall.call_status === 'busy' ||
            matchCall.call_status === 'failed'
          ) {
            status = 'no_answer';
          }
        }
        list.push({
          id: `${med.id}_${hhmm}`,
          elder_id: elder.id,
          medicine_name: med.medicine_name,
          dosage: '',
          meal_instruction: med.note || 'Daily check-in',
          scheduled_time_label: formatTime12Hour(hhmm),
          scheduled_at: `${istToday.doseDate}T${hhmm}:00+05:30`,
          status,
          attempts: matchCall?.attempts ?? 0,
        });
      }
    }
    return list.sort((a, b) => a.scheduled_at.localeCompare(b.scheduled_at));
  }, [elder, medicines, calls, istToday]);

  const latestCall = calls[0] ? mapCallRecordToLatestSummary(calls[0]) : null;
  const weeklyData = useMemo(() => buildWeeklyAdherence(calls), [calls]);
  const notifItems = useMemo(
    () => buildNotificationItems({ elder, openIssues, calls }),
    [elder, openIssues, calls]
  );
  const unreadNotifCount = useMemo(
    () => countUnreadNotifications(notifItems),
    [notifItems]
  );
  const readNotifIds = useMemo(() => getReadNotificationIds(), [notifItems]);
  const popoverNotifications = useMemo(() => notifItems.slice(0, 5), [notifItems]);

  const takenCount = doses.filter((d) => d.status === 'taken').length;
  const dueCount = doses.filter((d) => d.status !== 'upcoming').length;
  const upcomingCount = doses.filter((d) => d.status === 'upcoming').length;
  const alertCount = openIssues.length;
  const progressPct = dueCount > 0 ? Math.round((takenCount / dueCount) * 100) : 0;

  const latestTriage = latestCall ? resolveCallTriageLevel(latestCall) : null;
  const isUrgentCall = latestTriage === 'urgent';
  const isNeedsReviewCall = latestCall?.review_status === 'needs_review';
  const callNeedsAttention = Boolean(
    isUrgentCall || latestTriage === 'follow-up' || isNeedsReviewCall || alertCount > 0 || latestCall?.problem
  );

  const handleStartTestCall = async () => {
    if (!elder) return;
    setTestCallBusy(true);
    setTestCallMessage(null);
    haptic.callConnected();
    try {
      const firstMed = medicines[0];
      const result = await triggerStartCall({
        elderId: elder.id,
        medicineName: firstMed?.medicine_name ?? 'Test reminder',
        medicineNote: firstMed?.note ?? 'Quick check-in test',
        childName: elder.child_name,
        preferredLanguage: elder.preferred_language,
        isTestData: true,
      });
      if (result.ok) {
        setTestCallMessage({
          ok: true,
          text:
            result.status === 'queued'
              ? result.reason ?? 'Call queued — concurrency is full.'
              : 'Test call started via your published YaadSe Samvaad agent.',
        });
        haptic.success();
        void loadData({ elderId: elder.id });
      } else {
        setTestCallMessage({
          ok: false,
          text: result.reason ?? result.error ?? 'Could not start the test call.',
        });
        haptic.error();
      }
    } catch (err) {
      setTestCallMessage({
        ok: false,
        text: err instanceof Error ? err.message : 'Could not reach the call service.',
      });
      haptic.error();
    } finally {
      setTestCallBusy(false);
    }
  };

  const handleResolveIssue = async (issueId: string) => {
    setResolvingId(issueId);
    try {
      await resolveHealthIssue(issueId);
      setAllOpenIssues((prev) => prev.filter((i) => i.id !== issueId));
      haptic.doseConfirmed();
    } finally {
      setResolvingId(null);
    }
  };

  const handleResumeCalls = async () => {
    if (!elder) return;
    setResuming(true);
    try {
      await resumeElderCalls(elder.id);
      setElder((prev) =>
        prev ? { ...prev, calls_paused: false, paused_reason: null, paused_at: null } : prev
      );
      haptic.toggle(true);
    } finally {
      setResuming(false);
    }
  };

  const displayName = elder?.display_name || elder?.full_name || 'Your elder';

  return (
    <div className="flex-1 min-w-0 flex flex-col relative overflow-x-clip">
      <a
        href="#dashboard-main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:px-3.5 focus:py-2 focus:rounded-full focus:bg-[#141413] focus:text-[#F3F1EB] focus:text-[12.5px]"
      >
        Skip to main content
      </a>
        <div
          aria-hidden="true"
          className="hidden lg:block absolute top-16 right-0 w-40 h-20 ruled-lines-subtle pointer-events-none"
        />

        <header className="sticky top-0 z-30 bg-[#F3F1EB]/88 backdrop-blur-md border-b border-[#141413]/7">
          <div className="max-w-4xl mx-auto px-3 sm:px-6 h-13 sm:h-14 flex items-center justify-between gap-2.5 sm:gap-3">
            <div className="flex items-center gap-1 sm:gap-1.5 min-w-0">
              <div className="min-w-0">
                <h1 className="text-[15.5px] sm:text-[17px] leading-tight text-[#141413] font-medium truncate">
                  {displayName}
                  {elder && elder.full_name !== elder.display_name ? (
                    <span className="text-[#5E5B54] font-normal hidden sm:inline">
                      {' '}· {elder.full_name}
                    </span>
                  ) : null}
                </h1>
                <p className="text-[11px] sm:text-[11.5px] text-[#5E5B54] leading-tight truncate">
                  {istToday.dateLabel} · IST
                </p>
              </div>
            </div>

            <div className="relative shrink-0 flex items-center gap-1 sm:gap-1.5">
              <motion.button
                type="button"
                whileTap={{ rotate: -120, scale: 0.94 }}
                transition={{ duration: 0.25, ease: YAADSE_EASE }}
                onClick={() => void loadData()}
                aria-label="Refresh dashboard"
                className="w-8.5 h-8.5 sm:w-9 sm:h-9 rounded-full text-[#141413] inline-flex items-center justify-center hover:bg-[#E6E3DA]/70 transition-colors cursor-pointer"
              >
                <HugeiconsIcon icon={RefreshIcon} size={16} strokeWidth={2} aria-hidden="true" />
              </motion.button>

              {/* Mobile: Android-style dedicated notifications inbox route */}
              <Link
                to="/dashboard/notifications"
                onClick={() => haptic.selection()}
                aria-label={
                  unreadNotifCount > 0
                    ? `Notifications, ${unreadNotifCount} unread`
                    : 'Notifications'
                }
                className="lg:hidden relative w-8.5 h-8.5 rounded-full text-[#141413] inline-flex items-center justify-center hover:bg-[#E6E3DA]/70 transition-colors"
              >
                <FilledIcon name="bell" size={18} className="text-[#141413]" />
                {unreadNotifCount > 0 ? (
                  <span
                    aria-hidden="true"
                    className="absolute top-0.5 right-0.5 min-w-[15px] h-[15px] px-1 rounded-full bg-[#FF7850] text-[#141413] border border-[#F3F1EB] text-[10px] font-medium inline-flex items-center justify-center tabular-nums leading-none"
                  >
                    {unreadNotifCount > 9 ? '9+' : unreadNotifCount}
                  </span>
                ) : null}
              </Link>

              {/* Desktop: Quick preview popover with link to full inbox */}
              <motion.button
                ref={bellRef}
                type="button"
                whileTap={{ scale: 0.94 }}
                onClick={() => setNotifOpen((prev) => !prev)}
                aria-expanded={notifOpen}
                aria-controls="notifications-panel"
                aria-label={
                  unreadNotifCount > 0
                    ? `Notifications, ${unreadNotifCount} unread`
                    : 'Notifications'
                }
                className="hidden lg:inline-flex bell-hover relative w-9 h-9 rounded-full text-[#141413] items-center justify-center hover:bg-[#E6E3DA]/70 transition-colors cursor-pointer"
              >
                <span className="bell-icon inline-flex">
                  <FilledIcon name="bell" size={18} className="text-[#141413]" />
                </span>
                <AnimatePresence mode="wait">
                  {unreadNotifCount > 0 ? (
                    <motion.span
                      key={unreadNotifCount}
                      initial={{ scale: 0.5, opacity: 0 }}
                      animate={{ scale: 1, opacity: 1 }}
                      exit={{ scale: 0.5, opacity: 0 }}
                      transition={SPRING_SNAPPY}
                      aria-hidden="true"
                      className="absolute top-0.5 right-0.5 min-w-[15px] h-[15px] px-1 rounded-full bg-[#FF7850] text-[#141413] border border-[#F3F1EB] text-[10px] font-medium inline-flex items-center justify-center tabular-nums leading-none"
                    >
                      {unreadNotifCount > 9 ? '9+' : unreadNotifCount}
                    </motion.span>
                  ) : null}
                </AnimatePresence>
              </motion.button>

              <AnimatePresence>
                {notifOpen ? (
                  <motion.div
                    ref={popoverRef}
                    id="notifications-panel"
                    role="region"
                    aria-label="Recent updates"
                    initial={{ opacity: 0, y: -6, scale: 0.96 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: -6, scale: 0.96 }}
                    transition={{ duration: 0.18, ease: YAADSE_EASE }}
                    className="hidden lg:block absolute right-0 top-11 w-[310px] max-w-[calc(100vw-2rem)] rounded-2xl yaadse-card-elevated overflow-hidden z-50 origin-top-right"
                  >
                    <div className="px-3.5 py-2.5 border-b border-[#141413]/8 flex items-center justify-between gap-2">
                      <p className="text-[13px] font-medium text-[#141413]">
                        Notifications{unreadNotifCount > 0 ? ` (${unreadNotifCount})` : ''}
                      </p>
                      <button
                        type="button"
                        onClick={() => setNotifOpen(false)}
                        aria-label="Close notifications"
                        className="w-7 h-7 rounded-full inline-flex items-center justify-center text-[#141413] hover:bg-[#E8E5DC] transition-colors cursor-pointer"
                      >
                        <HugeiconsIcon icon={Cancel01Icon} size={14} strokeWidth={2} aria-hidden="true" />
                      </button>
                    </div>
                    {popoverNotifications.length === 0 ? (
                      <p className="p-3.5 text-[12.5px] text-[#5E5B54]">No notifications yet.</p>
                    ) : (
                      <ul className="divide-y divide-[#141413]/7">
                        {popoverNotifications.map((item) => {
                          const isUnread = !readNotifIds.has(item.id);
                          return (
                            <li
                              key={item.id}
                              className={`px-3.5 py-2.5 flex items-start gap-2.5 transition-colors duration-150 hover:bg-[#F7F5EF] ${
                                isUnread ? 'bg-[#FFFDF8]' : ''
                              }`}
                            >
                              <FilledIcon
                                name={item.isAlert ? 'alert' : 'checkCircle'}
                                size={14}
                                className={`mt-0.5 shrink-0 ${item.isAlert ? 'text-[#C93B17]' : 'text-[#1E5C99]'}`}
                              />
                              <div className="min-w-0 flex-1">
                                <p className={`text-[12.5px] text-[#141413] leading-snug line-clamp-2 ${isUnread ? 'font-medium' : ''}`}>
                                  {item.title}
                                </p>
                                <p className="text-[11px] text-[#5E5B54] tabular-nums mt-0.5">
                                  {item.timeLabel}
                                </p>
                              </div>
                              {isUnread ? (
                                <span aria-hidden="true" className="w-2 h-2 rounded-full bg-[#FF7850] mt-1.5 shrink-0" />
                              ) : null}
                            </li>
                          );
                        })}
                      </ul>
                    )}
                    <div className="px-3.5 py-2.5 border-t border-[#141413]/8 bg-[#FAF9F5]">
                      <Link
                        to="/dashboard/notifications"
                        onClick={() => {
                          haptic.selection();
                          setNotifOpen(false);
                        }}
                        className="text-[12px] font-medium text-[#141413] hover:underline inline-flex items-center justify-between w-full"
                      >
                        <span>View all notifications</span>
                        <span className="text-[#5E5B54] tabular-nums">
                          {notifItems.length} total
                        </span>
                      </Link>
                    </div>
                  </motion.div>
                ) : null}
              </AnimatePresence>
            </div>
          </div>
        </header>

        <main
          id="dashboard-main"
          className="flex-1 max-w-4xl w-full mx-auto px-3 sm:px-6 pt-3.5 pb-[calc(5.25rem+env(safe-area-inset-bottom))] lg:pt-5 lg:pb-10 flex flex-col gap-3 sm:gap-3.5"
        >
          {loading ? <DashboardSkeleton /> : null}

          {!loading && errorMsg ? (
            <section className="rounded-2xl yaadse-card border-[#FF7850]/80 p-6 sm:p-8 text-center">
              <FilledIcon name="alert" size={24} className="mx-auto text-[#C93B17] mb-2.5" />
              <h2 className="text-[17px] font-medium text-[#141413]">Could not load updates</h2>
              <p className="mt-1.5 text-[13px] text-[#5E5B54] max-w-sm mx-auto">{errorMsg}</p>
              <button
                type="button"
                onClick={() => void loadData()}
                className="mt-4 h-9 px-4 rounded-full yaadse-btn-dark text-[12.5px] font-medium inline-flex items-center gap-1.5 cursor-pointer"
              >
                <HugeiconsIcon icon={RefreshIcon} size={13} strokeWidth={2} aria-hidden="true" />
                <span>Try again</span>
              </button>
            </section>
          ) : null}

          {!loading && !errorMsg && !elder ? (
            <section className="rounded-2xl yaadse-card p-6 sm:p-8 text-center">
              <FilledIcon name="medicine" size={24} className="mx-auto text-[#141413] mb-2.5" />
              <h2 className="text-[17px] font-medium text-[#141413]">Set up your elder first</h2>
              <p className="mt-1.5 text-[13px] text-[#5E5B54] max-w-sm mx-auto">
                Add your parent’s phone number, language, consent, and first medicine schedule to start YaadSe check-in calls.
              </p>
              <Link
                to="/dashboard/schedule"
                className="mt-4 h-9 px-4 rounded-full yaadse-btn-dark text-[12.5px] font-medium inline-flex items-center gap-1.5"
              >
                <HugeiconsIcon icon={PlusSignIcon} size={13} strokeWidth={2} aria-hidden="true" />
                <span>Go to Schedule</span>
              </Link>
            </section>
          ) : null}

          {!loading && !errorMsg && elder ? (
            <>
              {elders.length > 1 ? (
                <div
                  role="tablist"
                  aria-label="Select parent"
                  className="flex flex-wrap items-center gap-1.5"
                >
                  {elders.map((item) => {
                    const active = item.id === elder.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => {
                          if (item.id === elder.id) return;
                          haptic.selection();
                          setSelectedElderId(item.id);
                          setTestCallMessage(null);
                          void loadData({ elderId: item.id });
                        }}
                        className={`h-8 px-3.5 rounded-full text-[12px] font-medium transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#141413] text-[#F3F1EB]'
                            : 'bg-[#FFFFFF]/80 border border-[#141413]/12 text-[#141413] hover:bg-[#FFFFFF]'
                        }`}
                      >
                        {item.display_name} · {item.preferred_language}
                      </button>
                    );
                  })}
                </div>
              ) : null}

              <AnimatePresence initial={false}>
                {elder.calls_paused ? (
                  <motion.section
                    key="paused-banner"
                    initial={{ opacity: 0, y: -8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -8 }}
                    transition={{ duration: 0.2, ease: YAADSE_EASE }}
                    className="rounded-2xl bg-[#FF7850]/16 border border-[#FF7850]/70 p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
                  >
                    <div className="flex items-start gap-2.5">
                      <FilledIcon name="alert" size={18} className="text-[#B93A18] mt-0.5 shrink-0" />
                      <div>
                        <p className="text-[13.5px] font-medium text-[#141413]">Calls are paused</p>
                        <p className="text-[12px] text-[#35332E]">
                          {elder.paused_reason ?? 'Future reminder calls are paused.'}
                        </p>
                      </div>
                    </div>
                    <motion.button
                      type="button"
                      whileTap={{ scale: 0.96 }}
                      disabled={resuming}
                      onClick={() => void handleResumeCalls()}
                      className="h-9 px-4 rounded-full yaadse-btn-dark text-[12px] font-medium whitespace-nowrap cursor-pointer disabled:opacity-60"
                    >
                      {resuming ? 'Resuming…' : 'Resume calls'}
                    </motion.button>
                  </motion.section>
                ) : null}
              </AnimatePresence>

              {/* Consent warning banner */}
              <AnimatePresence initial={false}>
                {!elder.consent_given || !elder.consent_recorded_at ? (
                  <motion.section
                    key="consent-banner"
                    initial={{ opacity: 0, y: -8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -8 }}
                    transition={{ duration: 0.2, ease: YAADSE_EASE }}
                    className="rounded-2xl bg-[#CFBD3D]/22 border border-[#CFBD3D] p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
                  >
                    <p className="text-[12.5px] text-[#141413]">
                      Outbound calls are blocked until consent is recorded for {elder.display_name}.
                    </p>
                    <Link
                      to="/dashboard/schedule"
                      className="h-8 px-3.5 rounded-full yaadse-btn-dark text-[12px] font-medium inline-flex items-center justify-center whitespace-nowrap"
                    >
                      Record consent
                    </Link>
                  </motion.section>
                ) : null}
              </AnimatePresence>

              {/* Top Status Card */}
              <ScrollReveal y={14}>
                <section
                  id="today"
                  aria-labelledby="status-card-heading"
                  className="relative scroll-mt-20 dashboard-status-gradient rounded-2xl p-2 sm:p-2.5 border border-[#141413]/10 overflow-hidden"
                >
                  <div aria-hidden="true" className="absolute inset-0 glass-ribs opacity-35 pointer-events-none" />
                  <div className="relative z-10 rounded-xl yaadse-card-elevated px-3.5 py-3.5 sm:px-5 sm:py-5">
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                      <span className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[#141413]">
                        <FilledIcon
                          name={alertCount > 0 ? 'alert' : 'checkCircle'}
                          size={14}
                          className={alertCount > 0 ? 'text-[#C93B17]' : 'text-[#1E5C99]'}
                        />
                        <span>{alertCount > 0 ? 'Needs a check-in' : 'All good today'}</span>
                      </span>
                      <span className="text-[11.5px] text-[#5E5B54] tabular-nums">
                        {upcomingCount > 0 ? `${upcomingCount} upcoming` : `${doses.length} scheduled`}
                      </span>
                    </div>

                    <h2
                      id="status-card-heading"
                      className="text-[21px] sm:text-[28px] leading-[1.08] tracking-[-0.03em] text-[#141413] tabular-nums"
                    >
                      {dueCount > 0 ? `${takenCount} of ${dueCount} doses taken` : 'No completed doses yet today'}
                    </h2>
                    <p className="mt-1 text-[12.5px] sm:text-[13px] text-[#5E5B54] max-w-xl leading-relaxed">
                      {elder.display_name} · {formatPhoneDisplay(elder.phone_e164)} · {elder.preferred_language}
                    </p>

                    <div className="mt-3.5">
                      <div className="h-1.5 w-full rounded-full bg-[#ECE9E1] overflow-hidden">
                        <motion.div
                          initial={{ scaleX: 0 }}
                          animate={{ scaleX: Math.max(0, Math.min(1, progressPct / 100)) }}
                          transition={{ duration: 0.45, ease: YAADSE_EASE }}
                          style={{ transformOrigin: 'left center' }}
                          className="h-full w-full rounded-full bg-[#141413]"
                        />
                      </div>
                    </div>

                    {/* Stage A: One test call trigger */}
                    <div className="mt-3.5 pt-3 border-t border-[#141413]/7 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                      <p className="text-[11.5px] text-[#5E5B54]">
                        Uses your published Samvaad agent “YaadSe”. Guarded to your test number until approved.
                      </p>
                      <motion.button
                        type="button"
                        whileTap={{ scale: 0.96 }}
                        disabled={testCallBusy || !elder.consent_given || elder.calls_paused}
                        onClick={() => void handleStartTestCall()}
                        className="h-8 px-3.5 rounded-full yaadse-btn-soft text-[12px] font-medium whitespace-nowrap cursor-pointer disabled:opacity-50"
                      >
                        {testCallBusy ? 'Calling…' : 'Place test call'}
                      </motion.button>
                    </div>
                    <AnimatePresence mode="wait">
                      {testCallMessage ? (
                        <motion.p
                          key={testCallMessage.text}
                          role="status"
                          initial={{ opacity: 0, y: -4 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: -4 }}
                          transition={{ duration: 0.18, ease: YAADSE_EASE }}
                          className={`mt-2 text-[12px] font-medium ${
                            testCallMessage.ok ? 'text-[#1E5C99]' : 'text-[#B93A18]'
                          }`}
                        >
                          {testCallMessage.text}
                        </motion.p>
                      ) : null}
                    </AnimatePresence>
                  </div>
                </section>
              </ScrollReveal>

              {/* Call Elder Card */}
              <ScrollReveal y={14} delay={0.03}>
                <section
                  aria-labelledby="call-elder-heading"
                  className={`rounded-2xl p-3.5 sm:p-5 border flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 sm:gap-3.5 ${
                    callNeedsAttention
                      ? 'bg-[#FFF5F0] border-[#FF7850]/55'
                      : 'bg-[#F4F8FD] border-[#83BEF8]/60'
                  }`}
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <FilledIcon
                      name={callNeedsAttention ? 'callRinging' : 'heart'}
                      size={19}
                      className={`mt-0.5 shrink-0 ${callNeedsAttention ? 'text-[#C93B17]' : 'text-[#1E5C99]'}`}
                    />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 id="call-elder-heading" className="text-[16px] font-medium text-[#141413]">
                          {isUrgentCall
                            ? `Call ${elder.display_name} now`
                            : callNeedsAttention
                              ? `Call ${elder.display_name}`
                              : `Say hello to ${elder.display_name}`}
                        </h2>
                        {latestTriage ? (
                          <TriageBadge
                            level={latestTriage}
                            confidence={latestCall?.triage_confidence}
                            source={latestCall?.triage_source}
                          />
                        ) : null}
                        {isNeedsReviewCall ? (
                          <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-[#CFBD3D]/40 text-[#141413] text-[11px] font-medium">
                            Needs review
                          </span>
                        ) : null}
                      </div>
                      <p className="mt-1 text-[13px] text-[#141413] leading-snug">
                        {latestCall?.urgent
                          ? `Urgent concern (${latestCall.called_at_label}): ${latestCall.problem ?? 'Please check right away.'}`
                          : latestCall?.problem
                            ? `From latest call (${latestCall.called_at_label}): ${latestCall.problem}`
                            : openIssues[0]
                              ? openIssues[0].summary
                              : latestCall
                                ? latestCall.call_status === 'dialing' ||
                                  latestCall.call_status === 'queued' ||
                                  latestCall.call_status === 'failed' ||
                                  latestCall.call_status === 'no_answer' ||
                                  latestCall.call_status === 'busy'
                                  ? `Latest attempt (${latestCall.called_at_label}): ${latestCall.summary ?? latestCall.call_status}`
                                  : `From latest check-in (${latestCall.called_at_label}): ${latestCall.mood}. Food: ${latestCall.food}.`
                                : `No call summary recorded yet for ${elder.display_name}.`}
                      </p>
                      <p className="mt-1 text-[12px] text-[#5E5B54]">
                        {isUrgentCall
                          ? 'Call directly right away. In a medical emergency, dial 112.'
                          : `YaadSe does not replace your call — hear how ${elder.display_name} is doing yourself.`}
                      </p>
                    </div>
                  </div>
                  <motion.a
                    whileTap={{ scale: 0.96 }}
                    href={`tel:${elder.phone_e164}`}
                    className="group h-9 px-4 rounded-full yaadse-btn-dark text-[12px] font-medium inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 self-start sm:self-center"
                  >
                    <FilledIcon name="call" size={12} className="yaadse-icon-pop text-[#F3F1EB]" />
                    <span>Call {elder.display_name}</span>
                  </motion.a>
                </section>
              </ScrollReveal>

              {/* Open Health Issues (follow-up memory) */}
              <ScrollReveal y={14} delay={0.05}>
                <section aria-labelledby="alerts-heading" className="rounded-2xl yaadse-card p-3.5 sm:p-5">
                  <div className="flex items-center justify-between gap-2 mb-2.5">
                    <div>
                      <h2 id="alerts-heading" className="text-[15.5px] font-medium text-[#141413]">
                        Open health issues ({openIssues.length})
                      </h2>
                      <p className="text-[12px] text-[#5E5B54]">
                        Passed as follow-up context (`last_problem`) on future reminder calls until resolved.
                      </p>
                    </div>
                  </div>
                  {openIssues.length === 0 ? (
                    <p className="text-[12.5px] text-[#5E5B54]">No open health issues right now.</p>
                  ) : (
                    <ul className="flex flex-col gap-2">
                      <AnimatePresence initial={false}>
                        {openIssues.map((issue) => (
                          <motion.li
                            key={issue.id}
                            initial={{ opacity: 0, y: 6 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, x: 12, scale: 0.97 }}
                            transition={{ duration: 0.18, ease: YAADSE_EASE }}
                            className={`rounded-xl px-3.5 py-2.5 border flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 transition-colors duration-150 ${
                              issue.severity === 'urgent'
                                ? 'bg-[#FF7850]/18 border-[#FF7850]/65'
                                : 'bg-[#FFF5F0] border-[#FF7850]/40'
                            }`}
                          >
                            <div className="min-w-0">
                              <p className="text-[13px] font-medium text-[#141413]">{issue.summary}</p>
                              <p className="text-[11.5px] text-[#5E5B54] tabular-nums">
                                {new Date(issue.reported_at).toLocaleString('en-IN', {
                                  timeZone: 'Asia/Kolkata',
                                  month: 'short',
                                  day: 'numeric',
                                  hour: 'numeric',
                                  minute: '2-digit',
                                })}
                              </p>
                            </div>
                            <motion.button
                              type="button"
                              whileTap={{ scale: 0.96 }}
                              disabled={resolvingId === issue.id}
                              onClick={() => void handleResolveIssue(issue.id)}
                              className="h-8 px-3 rounded-full yaadse-btn-soft text-[11.5px] font-medium whitespace-nowrap cursor-pointer disabled:opacity-60"
                            >
                              {resolvingId === issue.id ? 'Closing…' : 'Mark resolved'}
                            </motion.button>
                          </motion.li>
                        ))}
                      </AnimatePresence>
                    </ul>
                  )}
                </section>
              </ScrollReveal>

              {/* Today's Doses + Latest Call Summary */}
              <ScrollReveal y={14} delay={0.06}>
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 sm:gap-3.5 items-start">
                  <section className="lg:col-span-7 rounded-2xl yaadse-card p-3.5 sm:p-5">
                    <div className="flex items-center justify-between gap-2 mb-2.5">
                      <h2 className="text-[15.5px] font-medium text-[#141413]">Today&apos;s doses</h2>
                      <Link
                        to="/dashboard/schedule"
                        className="yaadse-underline text-[12px] font-medium text-[#5E5B54] hover:text-[#141413] transition-colors"
                      >
                        Edit schedule
                      </Link>
                    </div>
                    {doses.length === 0 ? (
                      <p className="text-[12.5px] text-[#5E5B54]">
                        No medicines scheduled yet. Add one in Schedule.
                      </p>
                    ) : (
                      <ul className="divide-y divide-[#141413]/7">
                        {doses.map((dose) => (
                          <motion.li
                            key={dose.id}
                            whileHover={{ x: 2 }}
                            transition={{ duration: 0.16, ease: YAADSE_EASE }}
                            className="py-2.5 first:pt-1 last:pb-1 flex flex-wrap items-center justify-between gap-2.5"
                          >
                            <div className="min-w-0">
                              <p className="text-[13px] font-medium text-[#141413] truncate">
                                {dose.medicine_name}
                              </p>
                              <p className="text-[11.5px] text-[#5E5B54] tabular-nums">
                                {dose.scheduled_time_label} · {dose.meal_instruction}
                              </p>
                            </div>
                            <StatusBadge status={dose.status} />
                          </motion.li>
                        ))}
                      </ul>
                    )}
                  </section>

                  <section className="lg:col-span-5 rounded-2xl yaadse-card-sand p-3.5 sm:p-5">
                    <div className="mb-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h2 className="text-[15.5px] font-medium text-[#141413]">Latest call summary</h2>
                        <div className="flex flex-wrap items-center gap-1.5">
                          {latestTriage ? (
                            <TriageBadge
                              level={latestTriage}
                              confidence={latestCall?.triage_confidence}
                              source={latestCall?.triage_source}
                              showDetails
                            />
                          ) : null}
                          {latestCall?.stop_requested ? (
                            <span className="px-2 py-0.5 rounded-full bg-[#141413] text-[#F3F1EB] text-[10.5px] font-medium">
                              Stop requested
                            </span>
                          ) : null}
                          {latestCall?.review_status === 'needs_review' ? (
                            <span className="px-2 py-0.5 rounded-full bg-[#CFBD3D]/40 text-[#141413] text-[10.5px] font-medium">
                              Needs review
                            </span>
                          ) : null}
                          {latestCall?.is_test_data ? (
                            <span className="px-2 py-0.5 rounded-full bg-[#ECE9E1] text-[#35332E] text-[10.5px] font-medium">
                              Test data
                            </span>
                          ) : null}
                        </div>
                      </div>
                      {latestCall ? (
                        <p className="text-[11.5px] text-[#5E5B54] mt-0.5 tabular-nums">
                          {latestCall.called_at_label} · {latestCall.duration_label} · {latestCall.language}
                          {latestCall.call_status ? ` · ${latestCall.call_status}` : ''}
                        </p>
                      ) : null}
                    </div>

                    {latestCall ? (
                      <div className="flex flex-col gap-3">
                        {latestCall.call_status === 'failed' ||
                        latestCall.call_status === 'queued' ||
                        latestCall.call_status === 'dialing' ? (
                          <div
                            className={`rounded-xl px-3 py-2.5 text-[12px] border ${
                              latestCall.call_status === 'failed'
                                ? 'bg-[#FF7850]/16 border-[#FF7850]/65 text-[#141413]'
                                : 'bg-[#FFFFFF]/80 border-[#141413]/12 text-[#141413]'
                            }`}
                          >
                            <p className="font-medium">
                              {latestCall.summary ??
                                (latestCall.call_status === 'dialing'
                                  ? 'Dialing now via Samvaad…'
                                  : latestCall.call_status === 'queued'
                                    ? 'Queued — waiting for the active call line to finish.'
                                    : 'Call attempt failed before connecting.')}
                            </p>
                            {latestCall.raw_model_error ? (
                              <p className="mt-1 text-[11px] text-[#5E5B54]">
                                {latestCall.raw_model_error}
                              </p>
                            ) : null}
                          </div>
                        ) : null}
                        <dl className="rounded-xl yaadse-card p-3.5 divide-y divide-[#141413]/7 text-[12.5px]">
                          <div className="py-2 first:pt-0">
                            <dt className="text-[11px] font-medium text-[#5E5B54]">Medicine</dt>
                            <dd className="text-[#141413] mt-0.5">{latestCall.medicine}</dd>
                          </div>
                          <div className="py-2">
                            <dt className="text-[11px] font-medium text-[#5E5B54]">Mood</dt>
                            <dd className="text-[#141413] mt-0.5">{latestCall.mood}</dd>
                          </div>
                          <div className="py-2">
                            <dt className="text-[11px] font-medium text-[#5E5B54]">Food</dt>
                            <dd className="text-[#141413] mt-0.5">{latestCall.food}</dd>
                          </div>
                          <div className="py-2 last:pb-0">
                            <dt className="text-[11px] font-medium text-[#5E5B54]">Problem</dt>
                            <dd className="mt-0.5 text-[#141413] font-medium">
                              {latestCall.problem ?? 'None reported'}
                            </dd>
                          </div>
                        </dl>

                        <SummaryTranslateBar
                          cacheKey={`dash-${latestCall.id}`}
                          sourceLanguage="English"
                          originalText={
                            latestCall.summary?.trim() ||
                            `Medicine: ${latestCall.medicine}. Mood: ${latestCall.mood}. Food: ${latestCall.food}. Problem: ${latestCall.problem ?? 'None reported'}.`
                          }
                        />
                      </div>
                    ) : (
                      <p className="text-[12.5px] text-[#5E5B54]">
                        No call summaries yet. Place a test call above once your server keys are configured.
                      </p>
                    )}
                  </section>
                </div>
              </ScrollReveal>

              <ScrollReveal y={14} delay={0.08}>
                <section id="history" aria-label="Weekly dose chart" className="scroll-mt-20">
                  <DashboardWeeklyChart data={weeklyData} />
                </section>
              </ScrollReveal>
            </>
          ) : null}
      </main>
    </div>
  );
}
