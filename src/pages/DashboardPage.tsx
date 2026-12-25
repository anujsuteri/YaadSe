import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { HugeiconsIcon } from '@hugeicons/react';
import {
  BellIcon,
  Call02Icon,
  CheckmarkCircle02Icon,
  Alert02Icon,
  CallMissed01Icon,
  Medicine02Icon,
  SmileIcon,
  Sad01Icon,
  Restaurant01Icon,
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
  const bellRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);

  const snapshot: DashboardSnapshot =
    viewMode === 'all_good'
      ? DASHBOARD_SNAPSHOT_ALL_GOOD
      : viewMode === 'empty'
        ? DASHBOARD_SNAPSHOT_EMPTY
        : DASHBOARD_SNAPSHOT_ALERTS;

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
      ? `${snapshot.elder.display_name} may need a quick check-in. ${alertCount} ${
          alertCount === 1 ? 'alert needs' : 'alerts need'
        } attention.`
      : `All good right now. ${snapshot.elder.display_name} is on track today.`;

  return (
    <div className="dashboard-theme min-h-screen flex flex-col lg:flex-row">
      <a
        href="#dashboard-main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:px-4 focus:py-2 focus:rounded-full focus:bg-[#141413] focus:text-[#F3F1EB] focus:text-[14px]"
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
          className="hidden lg:block absolute top-20 right-0 w-40 h-24 ruled-lines-subtle pointer-events-none"
        />

        {/* Header matching locked landing page style */}
        <header className="sticky top-0 z-30 bg-[#F3F1EB]/92 backdrop-blur-md border-b border-[#141413]/8">
          <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 min-w-0">
              <Link
                to="/"
                aria-label="Back to YaadSe home"
                className="lg:hidden w-11 h-11 -ml-2 rounded-full inline-flex items-center justify-center text-[#141413] hover:bg-[#E8E5DC] transition-colors shrink-0"
              >
                <HugeiconsIcon
                  icon={ArrowLeft01Icon}
                  size={19}
                  strokeWidth={1.8}
                  aria-hidden="true"
                />
              </Link>

              <div className="min-w-0">
                <h1 className="text-[20px] sm:text-[24px] leading-tight text-[#141413] truncate">
                  {snapshot.elder.display_name}{' '}
                  <span className="text-[#5E5B54] hidden sm:inline">
                    · {snapshot.elder.full_name}
                  </span>
                </h1>
                <p className="text-[13px] text-[#5E5B54] leading-tight truncate">
                  {snapshot.date_label} · Sample data
                </p>
              </div>
            </div>

            {/* Notification Bell + Accessible Panel */}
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
                className="relative w-11 h-11 rounded-full bg-[#FFFFFF] border border-[#141413]/12 text-[#141413] inline-flex items-center justify-center hover:bg-[#E8E5DC] transition-colors cursor-pointer"
              >
                <HugeiconsIcon
                  icon={BellIcon}
                  size={19}
                  strokeWidth={1.8}
                  aria-hidden="true"
                />
                {alertCount > 0 && !isLoading && !isError && !isEmpty ? (
                  <span
                    aria-hidden="true"
                    className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#FF7850] text-[#141413] border border-[#F3F1EB] text-[11px] font-medium inline-flex items-center justify-center tabular-nums"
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
                  className="absolute right-0 mt-2 w-[300px] sm:w-[330px] max-w-[calc(100vw-2rem)] rounded-2xl bg-[#FFFFFF] border border-[#141413]/10 shadow-[0_14px_38px_rgba(20,20,19,0.14)] overflow-hidden z-50"
                >
                  <div className="px-4 py-3 border-b border-[#141413]/8 flex items-center justify-between gap-2">
                    <p className="text-[15px] font-medium text-[#141413]">
                      Updates
                    </p>
                    <button
                      type="button"
                      onClick={() => setNotifOpen(false)}
                      aria-label="Close notifications"
                      className="w-9 h-9 rounded-full inline-flex items-center justify-center text-[#141413] hover:bg-[#E8E5DC] transition-colors cursor-pointer"
                    >
                      <HugeiconsIcon icon={Cancel01Icon} size={16} strokeWidth={1.9} aria-hidden="true" />
                    </button>
                  </div>

                  {snapshot.notifications.length === 0 || isError ? (
                    <p className="p-4 text-[14px] text-[#5E5B54]">
                      No notifications yet.
                    </p>
                  ) : (
                    <ul className="divide-y divide-[#141413]/7">
                      {snapshot.notifications.map((item) => (
                        <li key={item.id} className="px-4 py-3 flex items-start gap-2.5">
                          <HugeiconsIcon
                            icon={
                              item.kind === 'alert'
                                ? Alert02Icon
                                : CheckmarkCircle02Icon
                            }
                            size={16}
                            strokeWidth={1.8}
                            className={`mt-0.5 shrink-0 ${
                              item.kind === 'alert'
                                ? 'text-[#141413]'
                                : 'text-[#144B30]'
                            }`}
                            aria-hidden="true"
                          />
                          <div className="min-w-0">
                            <p className="text-[14px] text-[#141413] leading-snug">
                              {item.title}
                            </p>
                            <p className="text-[12px] text-[#5E5B54] tabular-nums mt-0.5">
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
          className="flex-1 max-w-4xl w-full mx-auto px-4 sm:px-6 lg:px-8 pt-5 pb-24 lg:pt-7 lg:pb-12 flex flex-col gap-4 sm:gap-5"
        >
          {isLoading ? <DashboardSkeleton /> : null}

          {isError ? (
            <section
              aria-labelledby="error-state-heading"
              className="rounded-2xl bg-[#FFFFFF] border border-[#FF7850] p-7 sm:p-10 text-center"
            >
              <div className="w-11 h-11 mx-auto rounded-xl bg-[#FF7850]/25 text-[#141413] flex items-center justify-center mb-3.5">
                <HugeiconsIcon icon={Alert02Icon} size={22} strokeWidth={1.8} aria-hidden="true" />
              </div>
              <h2 id="error-state-heading" className="text-[22px] text-[#141413]">
                Could not load today&apos;s updates
              </h2>
              <p className="mt-2 text-[15px] text-[#5E5B54] max-w-md mx-auto">
                We had trouble reaching the latest call records. Please check your connection and try again.
              </p>
              <div className="mt-5">
                <button
                  type="button"
                  onClick={handleRetry}
                  className="min-h-[46px] px-6 rounded-full bg-[#141413] text-[#F3F1EB] text-[14px] font-medium inline-flex items-center justify-center gap-2 hover:bg-[#2E2D2A] active:scale-[0.98] transition-[background-color,transform] cursor-pointer"
                >
                  <HugeiconsIcon icon={RefreshIcon} size={16} strokeWidth={2} aria-hidden="true" />
                  <span>Try again</span>
                </button>
              </div>
            </section>
          ) : null}

          {isEmpty ? (
            <section
              aria-labelledby="empty-state-heading"
              className="rounded-2xl bg-[#FFFFFF] border border-[#141413]/8 p-7 sm:p-10 text-center"
            >
              <div className="w-11 h-11 mx-auto rounded-xl bg-[#E8E5DC] text-[#141413] flex items-center justify-center mb-3.5">
                <HugeiconsIcon icon={Medicine02Icon} size={22} strokeWidth={1.8} aria-hidden="true" />
              </div>
              <h2 id="empty-state-heading" className="text-[22px] text-[#141413]">
                Add the first medicine
              </h2>
              <p className="mt-2 text-[15px] text-[#5E5B54] max-w-md mx-auto">
                Once you add a medicine and preferred time for {snapshot.elder.display_name}, daily doses and call summaries will appear here.
              </p>
              <div className="mt-5">
                <Link
                  to="/dashboard/schedule"
                  className="min-h-[46px] px-6 rounded-full bg-[#141413] text-[#F3F1EB] text-[14px] font-medium inline-flex items-center justify-center gap-2 hover:bg-[#2E2D2A] active:scale-[0.98] transition-[background-color,transform]"
                >
                  <HugeiconsIcon icon={PlusSignIcon} size={16} strokeWidth={2} aria-hidden="true" />
                  <span>Add a medicine</span>
                </Link>
              </div>
            </section>
          ) : null}

          {!isLoading && !isError && !isEmpty ? (
            <>
              {/* Top Status Card framed with landing page gradient */}
              <section
                id="today"
                aria-labelledby="status-card-heading"
                className="scroll-mt-24 dashboard-status-gradient rounded-2xl p-3 sm:p-4 border border-[#141413]/8"
              >
                <div className="rounded-xl bg-[#FFFFFF]/95 p-5 sm:p-6">
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
                    <span className="inline-flex items-center gap-1.5 text-[14px] font-medium text-[#141413]">
                      <HugeiconsIcon
                        icon={alertCount > 0 ? Alert02Icon : CheckmarkCircle02Icon}
                        size={16}
                        strokeWidth={1.9}
                        aria-hidden="true"
                      />
                      <span>
                        {alertCount > 0 ? 'Needs a check-in' : 'All good today'}
                      </span>
                    </span>

                    <span className="text-[13px] text-[#5E5B54] tabular-nums">
                      {upcomingCount > 0
                        ? `${upcomingCount} upcoming`
                        : 'All calls done'}
                    </span>
                  </div>

                  <h2
                    id="status-card-heading"
                    className="text-[28px] sm:text-[36px] leading-[1.08] text-[#141413] tabular-nums"
                  >
                    {statusHeadline}
                  </h2>
                  <p className="mt-1.5 text-[15px] text-[#5E5B54] max-w-xl leading-relaxed">
                    {statusSummary}
                  </p>

                  <div className="mt-4">
                    <div
                      role="progressbar"
                      aria-valuenow={progressPct}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-label={`${takenCount} of ${dueCount} due doses taken`}
                      className="h-2 w-full rounded-full bg-[#E8E5DC] overflow-hidden"
                    >
                      <div
                        className="h-full rounded-full bg-[#141413] transition-[width] duration-300"
                        style={{ width: `${progressPct}%` }}
                      />
                    </div>
                  </div>
                </div>
              </section>

              {/* Alerts section with Call family member tel: link */}
              <section
                id="family"
                aria-labelledby="alerts-heading"
                className="scroll-mt-24"
              >
                {alertCount > 0 ? (
                  <div className="rounded-2xl bg-[#FFFFFF] border border-[#141413]/8 p-5 sm:p-6">
                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-4">
                      <div>
                        <h2
                          id="alerts-heading"
                          className="text-[20px] sm:text-[22px] text-[#141413] leading-snug"
                        >
                          Alerts ({alertCount})
                        </h2>
                        <p className="text-[14px] text-[#5E5B54] mt-0.5">
                          Reported problems or unanswered calls
                        </p>
                      </div>

                      <a
                        href={`tel:${snapshot.family_contact.phone_e164}`}
                        className="min-h-[44px] px-4 rounded-full bg-[#141413] text-[#F3F1EB] text-[13px] font-medium inline-flex items-center justify-center gap-1.5 hover:bg-[#2E2D2A] active:scale-[0.98] transition-[background-color,transform] whitespace-nowrap shrink-0"
                      >
                        <HugeiconsIcon icon={Call02Icon} size={15} strokeWidth={2} aria-hidden="true" />
                        <span>Call family member</span>
                      </a>
                    </div>

                    <ul className="flex flex-col gap-2.5">
                      {snapshot.alerts.map((alert) => {
                        const isProblem = alert.severity === 'problem';
                        return (
                          <li
                            key={alert.id}
                            className={`rounded-xl p-4 border flex items-start gap-3 ${
                              isProblem
                                ? 'bg-[#FF7850]/18 border-[#FF7850]/65'
                                : 'bg-[#83BEF8]/22 border-[#83BEF8]/75'
                            }`}
                          >
                            <HugeiconsIcon
                              icon={isProblem ? Alert02Icon : CallMissed01Icon}
                              size={18}
                              strokeWidth={1.9}
                              className="mt-0.5 shrink-0 text-[#141413]"
                              aria-hidden="true"
                            />
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                                <p className="text-[15px] font-medium text-[#141413]">
                                  {alert.title}
                                </p>
                                <span className="text-[13px] text-[#141413]/75 tabular-nums">
                                  {alert.reported_at_label}
                                </span>
                              </div>
                              <p className="text-[14px] text-[#141413]/85 mt-0.5 leading-relaxed">
                                {alert.description}
                              </p>
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                ) : (
                  <div className="rounded-2xl bg-[#FFFFFF] border border-[#141413]/8 p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                    <div className="flex items-start gap-3">
                      <span className="w-9 h-9 rounded-xl bg-[#CFBD3D]/35 text-[#141413] inline-flex items-center justify-center shrink-0">
                        <HugeiconsIcon icon={CheckmarkCircle02Icon} size={19} strokeWidth={1.9} aria-hidden="true" />
                      </span>
                      <div>
                        <h2
                          id="alerts-heading"
                          className="text-[19px] text-[#141413] leading-snug"
                        >
                          No alerts right now
                        </h2>
                        <p className="text-[14px] text-[#5E5B54] mt-0.5">
                          No missed calls or problems reported today.
                        </p>
                      </div>
                    </div>

                    <a
                      href={`tel:${snapshot.family_contact.phone_e164}`}
                      className="min-h-[44px] px-4 rounded-full bg-[#141413] text-[#F3F1EB] text-[13px] font-medium inline-flex items-center justify-center gap-1.5 hover:bg-[#2E2D2A] active:scale-[0.98] transition-[background-color,transform] whitespace-nowrap shrink-0"
                    >
                      <HugeiconsIcon icon={Call02Icon} size={15} strokeWidth={2} aria-hidden="true" />
                      <span>Call family member</span>
                    </a>
                  </div>
                )}
              </section>

              {/* Today's Doses + Latest Call Summary */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5 items-start">
                <section
                  id="schedule"
                  aria-labelledby="doses-heading"
                  className="lg:col-span-7 scroll-mt-24 rounded-2xl bg-[#FFFFFF] border border-[#141413]/8 p-5 sm:p-6"
                >
                  <div className="flex items-center justify-between gap-2 mb-3.5">
                    <h2
                      id="doses-heading"
                      className="text-[20px] sm:text-[22px] text-[#141413] leading-snug"
                    >
                      Today&apos;s doses
                    </h2>
                    <Link
                      to="/dashboard/schedule"
                      className="text-[13px] font-medium text-[#141413] hover:underline underline-offset-4 min-h-[44px] inline-flex items-center"
                    >
                      Edit schedule
                    </Link>
                  </div>

                  <ul className="divide-y divide-[#141413]/7">
                    {snapshot.doses.map((dose) => (
                      <li
                        key={dose.id}
                        className="py-3 first:pt-1 last:pb-1 flex flex-wrap items-center justify-between gap-3"
                      >
                        <div className="flex items-start gap-3 min-w-0">
                          <span className="w-9 h-9 rounded-xl bg-[#E8E5DC] text-[#141413] inline-flex items-center justify-center shrink-0 mt-0.5">
                            <HugeiconsIcon icon={Medicine02Icon} size={17} strokeWidth={1.7} aria-hidden="true" />
                          </span>
                          <div className="min-w-0">
                            <p className="text-[15px] font-medium text-[#141413] leading-snug">
                              {dose.medicine_name} {dose.dosage}
                            </p>
                            <p className="text-[13.5px] text-[#5E5B54] tabular-nums">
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
                    className="lg:col-span-5 rounded-2xl bg-[#E8E5DC] p-5 sm:p-6"
                  >
                    <div className="mb-3.5">
                      <h2
                        id="summary-heading"
                        className="text-[20px] sm:text-[22px] text-[#141413] leading-snug"
                      >
                        Latest call summary
                      </h2>
                      <p className="text-[13px] text-[#5E5B54] mt-0.5 tabular-nums">
                        {snapshot.latest_call.called_at_label} ·{' '}
                        {snapshot.latest_call.duration_label} ·{' '}
                        {snapshot.latest_call.language}
                      </p>
                    </div>

                    <dl className="rounded-xl bg-[#FFFFFF] border border-[#141413]/7 p-4 divide-y divide-[#141413]/7 text-[15px]">
                      <div className="py-2.5 first:pt-0">
                        <dt className="text-[12.5px] font-medium text-[#5E5B54] flex items-center gap-1.5">
                          <HugeiconsIcon icon={Medicine02Icon} size={14} strokeWidth={1.8} aria-hidden="true" />
                          <span>Medicine</span>
                        </dt>
                        <dd className="text-[#141413] mt-0.5">
                          {snapshot.latest_call.medicine}
                        </dd>
                      </div>

                      <div className="py-2.5">
                        <dt className="text-[12.5px] font-medium text-[#5E5B54] flex items-center gap-1.5">
                          <HugeiconsIcon
                            icon={snapshot.latest_call.problem ? Sad01Icon : SmileIcon}
                            size={14}
                            strokeWidth={1.8}
                            aria-hidden="true"
                          />
                          <span>Mood</span>
                        </dt>
                        <dd className="text-[#141413] mt-0.5">
                          {snapshot.latest_call.mood}
                        </dd>
                      </div>

                      <div className="py-2.5">
                        <dt className="text-[12.5px] font-medium text-[#5E5B54] flex items-center gap-1.5">
                          <HugeiconsIcon icon={Restaurant01Icon} size={14} strokeWidth={1.8} aria-hidden="true" />
                          <span>Food</span>
                        </dt>
                        <dd className="text-[#141413] mt-0.5">
                          {snapshot.latest_call.food}
                        </dd>
                      </div>

                      <div className="py-2.5 last:pb-0">
                        <dt className="text-[12.5px] font-medium text-[#5E5B54] flex items-center gap-1.5">
                          <HugeiconsIcon
                            icon={
                              snapshot.latest_call.problem
                                ? Alert02Icon
                                : CheckmarkCircle02Icon
                            }
                            size={14}
                            strokeWidth={1.8}
                            aria-hidden="true"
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

              {/* Weekly Chart (EvilCharts Recharts Bar Chart) */}
              <section id="history" aria-label="Weekly dose chart" className="scroll-mt-24">
                <DashboardWeeklyChart data={snapshot.weekly_adherence} />
              </section>
            </>
          ) : null}

          {/* Quiet state preview bar */}
          <div className="pt-4 border-t border-[#141413]/8 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
            <p className="text-[13px] text-[#5E5B54]">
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
                    className={`min-h-[44px] px-3.5 rounded-full text-[13px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                      active
                        ? 'bg-[#141413] text-[#F3F1EB]'
                        : 'bg-[#E8E5DC] text-[#141413] hover:bg-[#DBD6C9]'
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
