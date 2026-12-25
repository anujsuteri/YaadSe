import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { HugeiconsIcon } from '@hugeicons/react';
import {
  RefreshIcon,
  PlusSignIcon,
  Cancel01Icon,
  ArrowLeft01Icon,
} from '@hugeicons/core-free-icons';
import {
  DASHBOARD_SNAPSHOT_ALERTS,
  DASHBOARD_SNAPSHOT_ALL_GOOD,
  DASHBOARD_SNAPSHOT_EMPTY,
  type DashboardSnapshot,
  type DashboardViewMode,
} from '@/data/dashboard';
import { StatusBadge } from '@/components/StatusBadge';
import {
  DashboardNav,
  type DashboardSectionId,
} from '@/components/dashboard/DashboardNav';
import { DashboardWeeklyChart } from '@/components/dashboard/DashboardWeeklyChart';
import { DashboardSkeleton } from '@/components/dashboard/DashboardSkeleton';
import { FilledIcon } from '@/components/dashboard/FilledIcon';
import { ScrollReveal } from '@/components/Reveal';
import {
  fetchCallsFromSupabase,
  mapCallRecordToLatestSummary,
} from '@/lib/callsApi';

const VIEW_MODES: { id: DashboardViewMode; label: string }[] = [
  { id: 'alerts', label: 'With alerts' },
  { id: 'all_good', label: 'All good' },
  { id: 'loading', label: 'Loading' },
  { id: 'empty', label: 'Empty' },
  { id: 'error', label: 'Error' },
];

export function DashboardPage() {
  const [viewMode, setViewMode] = useState<DashboardViewMode>('alerts');
  const [activeSection, setActiveSection] = useState<DashboardSectionId>('today');
  const [notifOpen, setNotifOpen] = useState(false);
  const [liveLatestCall, setLiveLatestCall] = useState<DashboardSnapshot['latest_call']>(null);
  const bellRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let active = true;
    void fetchCallsFromSupabase('elder_001').then((rows) => {
      if (!active || !rows || rows.length === 0) return;
      setLiveLatestCall(mapCallRecordToLatestSummary(rows[0]));
    });
    return () => {
      active = false;
    };
  }, []);

  const baseSnapshot: DashboardSnapshot =
    viewMode === 'all_good'
      ? DASHBOARD_SNAPSHOT_ALL_GOOD
      : viewMode === 'empty'
        ? DASHBOARD_SNAPSHOT_EMPTY
        : DASHBOARD_SNAPSHOT_ALERTS;

  const snapshot: DashboardSnapshot =
    viewMode === 'alerts' && liveLatestCall
      ? { ...baseSnapshot, latest_call: liveLatestCall }
      : baseSnapshot;

  const isLoading = viewMode === 'loading';
  const isError = viewMode === 'error';
  const isEmpty = viewMode === 'empty';

  const takenCount = snapshot.doses.filter((d) => d.status === 'taken').length;
  const dueCount = snapshot.doses.filter((d) => d.status !== 'upcoming').length;
  const upcomingCount = snapshot.doses.filter((d) => d.status === 'upcoming').length;
  const alertCount = snapshot.alerts.length;
  const progressPct = dueCount > 0 ? Math.round((takenCount / dueCount) * 100) : 0;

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

  const handleRetry = () => {
    setViewMode('loading');
    window.setTimeout(() => setViewMode('alerts'), 450);
  };

  const statusHeadline =
    dueCount > 0
      ? `${takenCount} of ${dueCount} doses taken`
      : 'No doses due yet today';

  const statusSummary =
    alertCount > 0
      ? `${snapshot.elder.display_name} may need to hear from you. ${alertCount} ${
          alertCount === 1 ? 'alert needs' : 'alerts need'
        } attention.`
      : `All good right now. ${snapshot.elder.display_name} is on track today.`;

  const isUrgentCall = Boolean(snapshot.latest_call?.urgent);
  const isNeedsReviewCall = snapshot.latest_call?.review_status === 'needs_review';
  const callNeedsAttention = Boolean(
    isUrgentCall || isNeedsReviewCall || alertCount > 0 || snapshot.latest_call?.problem
  );

  const callCardReason = (() => {
    const latest = snapshot.latest_call;
    if (latest?.urgent) {
      return `Urgent concern from latest call (${latest.called_at_label}): ${
        latest.problem ?? 'Please check on them immediately.'
      }`;
    }
    if (latest?.review_status === 'needs_review') {
      return `Latest call (${latest.called_at_label}) needs manual review. Open History to read the transcript.`;
    }
    if (latest?.problem) {
      return `From latest call (${latest.called_at_label}): ${latest.problem}`;
    }
    if (alertCount > 0) {
      return `${snapshot.alerts[0].title} (${snapshot.alerts[0].reported_at_label}).`;
    }
    if (latest) {
      return `From latest check-in (${latest.called_at_label}): ${latest.mood}. Food: ${latest.food}.`;
    }
    return `No call summary recorded yet for ${snapshot.elder.display_name}.`;
  })();

  const callCardHeadline = isUrgentCall
    ? `Call ${snapshot.elder.display_name} now`
    : callNeedsAttention
      ? `Call ${snapshot.elder.display_name}`
      : `Say hello to ${snapshot.elder.display_name}`;

  const callCardSubnote = isUrgentCall
    ? 'Call directly right away. In a medical emergency, dial 112.'
    : callNeedsAttention
      ? `YaadSe does not replace your call — hear how ${snapshot.elder.display_name} is doing yourself.`
      : snapshot.latest_call
        ? `Everything looks steady today. A friendly call using what came up in the check-in makes a big difference.`
        : `Whenever you have a free minute, a quick call lets ${snapshot.elder.display_name} hear your voice.`;

  return (
    <div className="dashboard-theme min-h-screen flex flex-col lg:flex-row">
      <a
        href="#dashboard-main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:px-3.5 focus:py-2 focus:rounded-full focus:bg-[#141413] focus:text-[#F3F1EB] focus:text-[12.5px]"
      >
        Skip to main content
      </a>

      <DashboardNav
        activeSection={activeSection}
        onSelectSection={setActiveSection}
      />

      <div className="flex-1 min-w-0 flex flex-col relative overflow-x-clip">
        <div
          aria-hidden="true"
          className="hidden lg:block absolute top-16 right-0 w-40 h-20 ruled-lines-subtle pointer-events-none"
        />

        {/* Slim header matching landing page h-14 height */}
        <header className="sticky top-0 z-30 bg-[#F3F1EB]/88 backdrop-blur-md border-b border-[#141413]/7">
          <div className="max-w-4xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-3">
            <div className="flex items-center gap-1.5 min-w-0">
              <Link
                to="/"
                aria-label="Back to YaadSe home"
                className="lg:hidden w-9 h-9 -ml-2 rounded-full inline-flex items-center justify-center text-[#141413] hover:bg-[#E6E3DA] transition-colors shrink-0"
              >
                <HugeiconsIcon
                  icon={ArrowLeft01Icon}
                  size={17}
                  strokeWidth={2}
                  aria-hidden="true"
                />
              </Link>

              <div className="min-w-0">
                <h1 className="text-[16px] sm:text-[17px] leading-tight text-[#141413] font-medium truncate">
                  {snapshot.elder.display_name}
                  <span className="text-[#5E5B54] font-normal hidden sm:inline">
                    {' '}· {snapshot.elder.full_name}
                  </span>
                </h1>
                <p className="text-[11.5px] text-[#5E5B54] leading-tight truncate">
                  {snapshot.date_label}
                </p>
              </div>
            </div>

            {/* Notification Bell — filled icon with no background box */}
            <div className="relative shrink-0">
              <button
                ref={bellRef}
                type="button"
                onClick={() => setNotifOpen((prev) => !prev)}
                aria-expanded={notifOpen}
                aria-controls="notifications-panel"
                aria-label={
                  alertCount > 0 && !isLoading && !isError && !isEmpty
                    ? `Notifications, ${alertCount} alerts`
                    : 'Notifications'
                }
                className="relative w-9 h-9 rounded-full text-[#141413] inline-flex items-center justify-center hover:bg-[#E6E3DA]/70 transition-colors cursor-pointer"
              >
                <FilledIcon name="bell" size={18} className="text-[#141413]" />
                {alertCount > 0 && !isLoading && !isError && !isEmpty ? (
                  <span
                    aria-hidden="true"
                    className="absolute top-0.5 right-0.5 min-w-[15px] h-[15px] px-1 rounded-full bg-[#FF7850] text-[#141413] border border-[#F3F1EB] text-[10px] font-medium inline-flex items-center justify-center tabular-nums leading-none"
                  >
                    {alertCount}
                  </span>
                ) : null}
              </button>

              {notifOpen ? (
                <div
                  ref={popoverRef}
                  id="notifications-panel"
                  role="region"
                  aria-label="Recent updates"
                  className="absolute right-0 mt-2 w-[280px] sm:w-[300px] max-w-[calc(100vw-2rem)] rounded-2xl yaadse-card-elevated overflow-hidden z-50"
                >
                  <div className="px-3.5 py-2.5 border-b border-[#141413]/8 flex items-center justify-between gap-2">
                    <p className="text-[13px] font-medium text-[#141413]">
                      Updates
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

                  {snapshot.notifications.length === 0 || isError ? (
                    <p className="p-3.5 text-[12.5px] text-[#5E5B54]">
                      No notifications yet.
                    </p>
                  ) : (
                    <ul className="divide-y divide-[#141413]/7">
                      {snapshot.notifications.map((item) => (
                        <li key={item.id} className="px-3.5 py-2.5 flex items-start gap-2.5">
                          <FilledIcon
                            name={item.kind === 'alert' ? 'alert' : 'checkCircle'}
                            size={14}
                            className={`mt-0.5 ${
                              item.kind === 'alert'
                                ? 'text-[#C93B17]'
                                : 'text-[#1E5C99]'
                            }`}
                          />
                          <div className="min-w-0">
                            <p className="text-[12.5px] text-[#141413] leading-snug">
                              {item.title}
                            </p>
                            <p className="text-[11px] text-[#5E5B54] tabular-nums mt-0.5">
                              {item.time_label}
                            </p>
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              ) : null}
            </div>
          </div>
        </header>

        <main
          id="dashboard-main"
          className="flex-1 max-w-4xl w-full mx-auto px-4 sm:px-6 pt-4 pb-24 lg:pt-5 lg:pb-10 flex flex-col gap-3.5"
        >
          {isLoading ? <DashboardSkeleton /> : null}

          {isError ? (
            <section
              aria-labelledby="error-state-heading"
              className="rounded-2xl yaadse-card border-[#FF7850]/80 p-6 sm:p-8 text-center"
            >
              <FilledIcon name="alert" size={24} className="mx-auto text-[#C93B17] mb-2.5" />
              <h2 id="error-state-heading" className="text-[17px] font-medium text-[#141413]">
                Could not load today&apos;s updates
              </h2>
              <p className="mt-1.5 text-[13px] text-[#5E5B54] max-w-sm mx-auto">
                We had trouble reaching the latest call records. Please check your connection and try again.
              </p>
              <div className="mt-4">
                <button
                  type="button"
                  onClick={handleRetry}
                  className="h-9 px-4 rounded-full yaadse-btn-dark text-[12.5px] font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <HugeiconsIcon icon={RefreshIcon} size={13} strokeWidth={2} aria-hidden="true" />
                  <span>Try again</span>
                </button>
              </div>
            </section>
          ) : null}

          {isEmpty ? (
            <section
              aria-labelledby="empty-state-heading"
              className="rounded-2xl yaadse-card p-6 sm:p-8 text-center"
            >
              <FilledIcon name="medicine" size={24} className="mx-auto text-[#141413] mb-2.5" />
              <h2 id="empty-state-heading" className="text-[17px] font-medium text-[#141413]">
                Add the first medicine
              </h2>
              <p className="mt-1.5 text-[13px] text-[#5E5B54] max-w-sm mx-auto">
                Once you add a medicine and preferred time for {snapshot.elder.display_name}, daily doses and call summaries will appear here.
              </p>
              <div className="mt-4">
                <Link
                  to="/dashboard/schedule"
                  className="h-9 px-4 rounded-full yaadse-btn-dark text-[12.5px] font-medium inline-flex items-center justify-center gap-1.5"
                >
                  <HugeiconsIcon icon={PlusSignIcon} size={13} strokeWidth={2} aria-hidden="true" />
                  <span>Add a medicine</span>
                </Link>
              </div>
            </section>
          ) : null}

          {!isLoading && !isError && !isEmpty ? (
            <>
              {/* Top Status Card framed with matte sunset-to-sky gradient */}
              <ScrollReveal y={14}>
              <section
                id="today"
                aria-labelledby="status-card-heading"
                className="relative scroll-mt-20 dashboard-status-gradient rounded-2xl p-2 sm:p-2.5 border border-[#141413]/10 overflow-hidden"
              >
                <div
                  aria-hidden="true"
                  className="absolute inset-0 glass-ribs opacity-35 pointer-events-none"
                />
                <div className="relative z-10 rounded-xl yaadse-card-elevated px-4 py-4 sm:px-5 sm:py-5">
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                    <span className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[#141413]">
                      <FilledIcon
                        name={alertCount > 0 ? 'alert' : 'checkCircle'}
                        size={14}
                        className={alertCount > 0 ? 'text-[#C93B17]' : 'text-[#1E5C99]'}
                      />
                      <span>
                        {alertCount > 0 ? 'Needs a check-in' : 'All good today'}
                      </span>
                    </span>

                    <span className="text-[11.5px] text-[#5E5B54] tabular-nums">
                      {upcomingCount > 0
                        ? `${upcomingCount} upcoming`
                        : 'All calls done'}
                    </span>
                  </div>

                  <h2
                    id="status-card-heading"
                    className="text-[24px] sm:text-[28px] leading-[1.08] tracking-[-0.03em] text-[#141413] tabular-nums"
                  >
                    {statusHeadline}
                  </h2>
                  <p className="mt-1 text-[13px] text-[#5E5B54] max-w-xl leading-relaxed">
                    {statusSummary}
                  </p>

                  <div className="mt-3.5">
                    <div
                      role="progressbar"
                      aria-valuenow={progressPct}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-label={`${takenCount} of ${dueCount} due doses taken`}
                      className="h-1.5 w-full rounded-full bg-[#ECE9E1] shadow-[inset_0_1px_1px_rgba(20,20,19,0.08)] overflow-hidden"
                    >
                      <div
                        className="h-full rounded-full bg-[#141413] transition-[width] duration-300"
                        style={{ width: `${progressPct}%` }}
                      />
                    </div>
                  </div>
                </div>
              </section>
              </ScrollReveal>

              {/* Call Elder card — grounded strictly in the latest call summary or alert */}
              <ScrollReveal y={14} delay={0.03}>
              <section
                aria-labelledby="call-elder-heading"
                className={`rounded-2xl p-4 sm:p-5 border flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3.5 ${
                  callNeedsAttention
                    ? 'bg-[#FFF5F0] border-[#FF7850]/55 shadow-[0_10px_24px_-16px_rgba(255,120,80,0.28)]'
                    : 'bg-[#F4F8FD] border-[#83BEF8]/60 shadow-[0_10px_24px_-16px_rgba(131,190,248,0.3)]'
                }`}
              >
                <div className="flex items-start gap-3 min-w-0">
                  <FilledIcon
                    name={callNeedsAttention ? 'callRinging' : 'heart'}
                    size={19}
                    className={`mt-0.5 shrink-0 ${
                      callNeedsAttention ? 'text-[#C93B17]' : 'text-[#1E5C99]'
                    }`}
                  />
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2
                        id="call-elder-heading"
                        className="text-[16px] font-medium text-[#141413] leading-snug"
                      >
                        {callCardHeadline}
                      </h2>
                      {isUrgentCall ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#FF7850] text-[#141413] text-[11px] font-medium">
                          <FilledIcon name="alert" size={11} className="text-[#141413]" />
                          <span>Urgent</span>
                        </span>
                      ) : isNeedsReviewCall ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#CFBD3D]/40 text-[#141413] text-[11px] font-medium">
                          <span>Needs review</span>
                        </span>
                      ) : (
                        <span className="text-[11px] font-medium text-[#5E5B54]">
                          {callNeedsAttention ? 'Check-in suggested' : 'Friendly call idea'}
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-[13px] text-[#141413] leading-snug">
                      {callCardReason}
                    </p>
                    <p className="mt-1 text-[12px] text-[#5E5B54] leading-snug">
                      {callCardSubnote}
                    </p>
                  </div>
                </div>

                <a
                  href={`tel:${snapshot.elder.phone_e164}`}
                  className="h-9 px-4 rounded-full yaadse-btn-dark text-[12px] font-medium inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 self-start sm:self-center"
                >
                  <FilledIcon name="call" size={12} className="text-[#F3F1EB]" />
                  <span>Call {snapshot.elder.display_name}</span>
                </a>
              </section>
              </ScrollReveal>

              {/* Alerts section ending with a clear prompt to call the parent */}
              <ScrollReveal y={14} delay={0.05}>
              <section
                id="family"
                aria-labelledby="alerts-heading"
                className="scroll-mt-20"
              >
                {alertCount > 0 ? (
                  <div className="rounded-2xl yaadse-card p-4 sm:p-5">
                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 mb-3">
                      <div>
                        <h2
                          id="alerts-heading"
                          className="text-[15.5px] font-medium text-[#141413] leading-snug"
                        >
                          Alerts ({alertCount})
                        </h2>
                        <p className="text-[12px] text-[#5E5B54]">
                          Reported problems or unanswered calls — please check in with {snapshot.elder.display_name} directly.
                        </p>
                      </div>

                      <a
                        href={`tel:${snapshot.elder.phone_e164}`}
                        className="h-9 px-3.5 rounded-full yaadse-btn-dark text-[12px] font-medium inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 self-start sm:self-center"
                      >
                        <FilledIcon name="call" size={12} className="text-[#F3F1EB]" />
                        <span>Call {snapshot.elder.display_name}</span>
                      </a>
                    </div>

                    <ul className="flex flex-col gap-2">
                      {snapshot.alerts.map((alert) => {
                        const isProblem = alert.severity === 'problem';
                        return (
                          <li
                            key={alert.id}
                            className={`rounded-xl px-3.5 py-2.5 border flex items-start gap-2.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.45)] ${
                              isProblem
                                ? 'bg-[#FF7850]/16 border-[#FF7850]/55'
                                : 'bg-[#83BEF8]/18 border-[#83BEF8]/60'
                            }`}
                          >
                            <FilledIcon
                              name={isProblem ? 'alert' : 'callMissed'}
                              size={15}
                              className={`mt-0.5 ${
                                isProblem ? 'text-[#B93A18]' : 'text-[#1E5C99]'
                              }`}
                            />
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                                <p className="text-[13px] font-medium text-[#141413]">
                                  {alert.title}
                                </p>
                                <span className="text-[11.5px] text-[#141413]/70 tabular-nums">
                                  {alert.reported_at_label}
                                </span>
                              </div>
                              <p className="text-[12.5px] text-[#141413]/85 mt-0.5 leading-snug">
                                {alert.description}{' '}
                                <a
                                  href={`tel:${snapshot.elder.phone_e164}`}
                                  className="font-medium text-[#141413] underline underline-offset-2 whitespace-nowrap"
                                >
                                  Please call {snapshot.elder.display_name}.
                                </a>
                              </p>
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                ) : (
                  <div className="rounded-2xl yaadse-card px-4 py-3.5 sm:px-5 sm:py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                    <div className="flex items-start gap-2.5">
                      <FilledIcon
                        name="checkCircle"
                        size={17}
                        className="text-[#1E5C99] mt-0.5"
                      />
                      <div>
                        <h2
                          id="alerts-heading"
                          className="text-[15px] font-medium text-[#141413] leading-snug"
                        >
                          No alerts right now
                        </h2>
                        <p className="text-[12px] text-[#5E5B54]">
                          No missed calls or problems reported today. Feel free to call {snapshot.elder.display_name} just to catch up.
                        </p>
                      </div>
                    </div>

                    <a
                      href={`tel:${snapshot.elder.phone_e164}`}
                      className="h-9 px-3.5 rounded-full yaadse-btn-soft text-[12px] font-medium inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 self-start sm:self-center"
                    >
                      <FilledIcon name="call" size={12} className="text-[#141413]" />
                      <span>Call {snapshot.elder.display_name}</span>
                    </a>
                  </div>
                )}
              </section>
              </ScrollReveal>

              {/* Today's Doses + Latest Call Summary */}
              <ScrollReveal y={14} delay={0.06}>
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 items-start">
                <section
                  id="schedule"
                  aria-labelledby="doses-heading"
                  className="lg:col-span-7 scroll-mt-20 rounded-2xl yaadse-card p-4 sm:p-5"
                >
                  <div className="flex items-center justify-between gap-2 mb-2.5">
                    <h2
                      id="doses-heading"
                      className="text-[15.5px] font-medium text-[#141413] leading-snug"
                    >
                      Today&apos;s doses
                    </h2>
                    <Link
                      to="/dashboard/schedule"
                      className="text-[12px] font-medium text-[#5E5B54] hover:text-[#141413] hover:underline underline-offset-4 py-1"
                    >
                      Edit schedule
                    </Link>
                  </div>

                  <ul className="divide-y divide-[#141413]/7">
                    {snapshot.doses.map((dose) => (
                      <li
                        key={dose.id}
                        className="py-2.5 first:pt-1 last:pb-1 flex flex-wrap items-center justify-between gap-2.5"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <FilledIcon
                            name="medicine"
                            size={15}
                            className={
                              dose.status === 'taken'
                                ? 'text-[#1E5C99]'
                                : dose.status === 'not_taken'
                                  ? 'text-[#B93A18]'
                                  : dose.status === 'no_answer'
                                    ? 'text-[#A95308]'
                                    : 'text-[#5E5B54]'
                            }
                          />
                          <div className="min-w-0">
                            <p className="text-[13px] font-medium text-[#141413] leading-snug truncate">
                              {dose.medicine_name} {dose.dosage}
                            </p>
                            <p className="text-[11.5px] text-[#5E5B54] tabular-nums">
                              {dose.scheduled_time_label} · {dose.meal_instruction}
                            </p>
                          </div>
                        </div>

                        <StatusBadge status={dose.status} />
                      </li>
                    ))}
                  </ul>
                </section>

                {snapshot.latest_call ? (
                  <section
                    aria-labelledby="summary-heading"
                    className="lg:col-span-5 rounded-2xl yaadse-card-sand p-4 sm:p-5"
                  >
                    <div className="mb-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h2
                          id="summary-heading"
                          className="text-[15.5px] font-medium text-[#141413] leading-snug"
                        >
                          Latest call summary
                        </h2>
                        <div className="flex flex-wrap items-center gap-1.5">
                          {snapshot.latest_call.urgent ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#FF7850] text-[#141413] text-[10.5px] font-medium">
                              Urgent
                            </span>
                          ) : null}
                          {snapshot.latest_call.review_status === 'needs_review' ? (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-[#CFBD3D]/40 text-[#141413] text-[10.5px] font-medium">
                              Needs review
                            </span>
                          ) : null}
                          {snapshot.latest_call.is_test_data ? (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-[#ECE9E1] text-[#35332E] text-[10.5px] font-medium">
                              Test data
                            </span>
                          ) : null}
                        </div>
                      </div>
                      <p className="text-[11.5px] text-[#5E5B54] mt-0.5 tabular-nums">
                        {snapshot.latest_call.called_at_label} ·{' '}
                        {snapshot.latest_call.duration_label} ·{' '}
                        {snapshot.latest_call.language}
                      </p>
                    </div>

                    <dl className="rounded-xl yaadse-card p-3.5 divide-y divide-[#141413]/7 text-[12.5px]">
                      <div className="py-2 first:pt-0">
                        <dt className="text-[11px] font-medium text-[#5E5B54] flex items-center gap-1.5">
                          <FilledIcon name="medicine" size={12} className="text-[#5E5B54]" />
                          <span>Medicine</span>
                        </dt>
                        <dd className="text-[#141413] mt-0.5">
                          {snapshot.latest_call.medicine}
                        </dd>
                      </div>

                      <div className="py-2">
                        <dt className="text-[11px] font-medium text-[#5E5B54] flex items-center gap-1.5">
                          <FilledIcon
                            name={snapshot.latest_call.problem ? 'sad' : 'smile'}
                            size={12}
                            className="text-[#5E5B54]"
                          />
                          <span>Mood</span>
                        </dt>
                        <dd className="text-[#141413] mt-0.5">
                          {snapshot.latest_call.mood}
                        </dd>
                      </div>

                      <div className="py-2">
                        <dt className="text-[11px] font-medium text-[#5E5B54] flex items-center gap-1.5">
                          <FilledIcon name="food" size={12} className="text-[#5E5B54]" />
                          <span>Food</span>
                        </dt>
                        <dd className="text-[#141413] mt-0.5">
                          {snapshot.latest_call.food}
                        </dd>
                      </div>

                      <div className="py-2 last:pb-0">
                        <dt className="text-[11px] font-medium text-[#5E5B54] flex items-center gap-1.5">
                          <FilledIcon
                            name={snapshot.latest_call.problem ? 'alert' : 'checkCircle'}
                            size={12}
                            className={
                              snapshot.latest_call.problem
                                ? 'text-[#B93A18]'
                                : 'text-[#1E5C99]'
                            }
                          />
                          <span>Problem</span>
                        </dt>
                        <dd className="mt-0.5 text-[#141413] font-medium">
                          {snapshot.latest_call.problem ?? 'None reported'}
                        </dd>
                      </div>
                    </dl>
                  </section>
                ) : null}
              </div>
              </ScrollReveal>

              {/* Weekly Chart (EvilCharts Recharts Bar Chart) */}
              <ScrollReveal y={14} delay={0.08}>
              <section id="history" aria-label="Weekly dose chart" className="scroll-mt-20">
                <DashboardWeeklyChart data={snapshot.weekly_adherence} />
              </section>
              </ScrollReveal>
            </>
          ) : null}

          {/* Quiet state preview bar */}
          <div className="pt-3 border-t border-[#141413]/8 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <p className="text-[11.5px] text-[#5E5B54]">
              Sample data preview states:
            </p>
            <div
              role="group"
              aria-label="Preview dashboard state"
              className="flex flex-wrap items-center gap-1.5"
            >
              {VIEW_MODES.map((mode) => {
                const active = viewMode === mode.id;
                return (
                  <button
                    key={mode.id}
                    type="button"
                    onClick={() => setViewMode(mode.id)}
                    aria-pressed={active}
                    className={`h-8 px-3 rounded-full text-[11.5px] font-medium transition-all cursor-pointer whitespace-nowrap ${
                      active ? 'yaadse-btn-dark' : 'yaadse-btn-soft'
                    }`}
                  >
                    {mode.label}
                  </button>
                );
              })}
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}
