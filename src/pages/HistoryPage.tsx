import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { HugeiconsIcon } from '@hugeicons/react';
import {
  ArrowLeft01Icon,
  ArrowDown01Icon,
  Cancel01Icon,
  RefreshIcon,
} from '@hugeicons/core-free-icons';
import {
  SAMPLE_CALL_HISTORY,
  groupHistoryByDate,
  type CallHistoryRow,
  type HistoryFilter,
  type HistoryViewMode,
} from '@/data/history';
import { StatusBadge } from '@/components/StatusBadge';
import { DashboardNav } from '@/components/dashboard/DashboardNav';
import { FilledIcon } from '@/components/dashboard/FilledIcon';
import { ScrollReveal } from '@/components/Reveal';
import {
  fetchCallsFromSupabase,
  mapCallRecordToHistoryRow,
} from '@/lib/callsApi';

const INITIAL_PAGE_SIZE = 6;
const PAGE_STEP = 6;

const FILTER_OPTIONS: { id: HistoryFilter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'missed', label: 'Missed' },
  { id: 'problems', label: 'Problems' },
];

const VIEW_MODES: { id: HistoryViewMode; label: string }[] = [
  { id: 'default', label: 'Default' },
  { id: 'loading', label: 'Loading' },
  { id: 'empty', label: 'Empty' },
  { id: 'no_results', label: 'No results' },
  { id: 'error', label: 'Error' },
];

function CallDetailContent({
  call,
  onClose,
  closeButtonRef,
}: {
  call: CallHistoryRow;
  onClose: () => void;
  closeButtonRef?: React.RefObject<HTMLButtonElement | null>;
}) {
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-start justify-between gap-2.5 pb-2.5 border-b border-[#141413]/8">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1.5 mb-1">
            <StatusBadge status={call.status} size="sm" />
            {call.urgent ? (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#FF7850] text-[#141413] text-[10.5px] font-medium">
                <FilledIcon name="alert" size={10} className="text-[#141413]" />
                <span>Urgent</span>
              </span>
            ) : null}
            {call.review_status === 'needs_review' ? (
              <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-[#CFBD3D]/40 text-[#141413] text-[10.5px] font-medium">
                Needs review
              </span>
            ) : null}
            {call.is_test_data ? (
              <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-[#ECE9E1] text-[#35332E] text-[10.5px] font-medium">
                Test data
              </span>
            ) : null}
            <span className="text-[11.5px] text-[#5E5B54] tabular-nums">
              {call.attempts} {call.attempts === 1 ? 'attempt' : 'attempts'} ·{' '}
              {call.duration_label}
            </span>
          </div>
          <h2
            id="history-detail-title"
            className="text-[16px] font-medium text-[#141413] leading-snug"
          >
            {call.medicine_name}
          </h2>
          <p className="text-[12px] text-[#5E5B54] tabular-nums">
            {call.date_label} · {call.time_label} · {call.language}
          </p>
        </div>

        <button
          ref={closeButtonRef}
          type="button"
          onClick={onClose}
          aria-label="Close call details"
          className="w-8 h-8 -mr-1 -mt-0.5 rounded-full inline-flex items-center justify-center text-[#141413] hover:bg-[#E8E5DC] transition-colors cursor-pointer shrink-0"
        >
          <HugeiconsIcon icon={Cancel01Icon} size={15} strokeWidth={2} aria-hidden="true" />
        </button>
      </div>

      <div className="rounded-xl yaadse-well p-3 text-[12.5px] text-[#141413] leading-relaxed">
        {call.full_summary}
      </div>

      <dl className="divide-y divide-[#141413]/8 text-[12.5px]">
        <div className="py-2 first:pt-0">
          <dt className="text-[11px] font-medium text-[#5E5B54] flex items-center gap-1.5">
            <FilledIcon
              name={call.problem ? 'sad' : 'smile'}
              size={12}
              className="text-[#5E5B54]"
            />
            <span>Mood</span>
          </dt>
          <dd className="text-[#141413] mt-0.5">{call.mood}</dd>
        </div>

        <div className="py-2">
          <dt className="text-[11px] font-medium text-[#5E5B54] flex items-center gap-1.5">
            <FilledIcon name="food" size={12} className="text-[#5E5B54]" />
            <span>Food</span>
          </dt>
          <dd className="text-[#141413] mt-0.5">{call.food}</dd>
        </div>

        <div className="py-2 last:pb-0">
          <dt className="text-[11px] font-medium text-[#5E5B54] flex items-center gap-1.5">
            <FilledIcon
              name={call.problem ? 'alert' : 'checkCircle'}
              size={12}
              className={call.problem ? 'text-[#B93A18]' : 'text-[#1E5C99]'}
            />
            <span>Reported problem</span>
          </dt>
          <dd className="mt-0.5">
            {call.problem ? (
              <span className="inline-block rounded-lg bg-[#FF7850]/18 border border-[#FF7850]/65 px-2.5 py-1.5 text-[12px] font-medium text-[#141413] mt-0.5">
                {call.problem}
              </span>
            ) : (
              <span className="text-[#141413]">None reported</span>
            )}
          </dd>
        </div>
      </dl>

      {call.transcript ? (
        <div className="pt-2 border-t border-[#141413]/8">
          <p className="text-[11px] font-medium text-[#5E5B54] mb-1">
            Call transcript{call.is_test_data ? ' (test data)' : ''}
          </p>
          <p className="rounded-xl bg-[#F3F1EB] p-2.5 text-[12px] text-[#141413] whitespace-pre-line leading-relaxed">
            {call.transcript}
          </p>
        </div>
      ) : null}
    </div>
  );
}

export function HistoryPage() {
  const [viewMode, setViewMode] = useState<HistoryViewMode>('default');
  const [filter, setFilter] = useState<HistoryFilter>('all');
  const [visibleCount, setVisibleCount] = useState<number>(INITIAL_PAGE_SIZE);
  const [selectedCallId, setSelectedCallId] = useState<string | null>(null);
  const [liveCalls, setLiveCalls] = useState<CallHistoryRow[]>([]);

  const mobileCloseRef = useRef<HTMLButtonElement>(null);
  const lastTriggerRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    let active = true;
    void fetchCallsFromSupabase('elder_001').then((rows) => {
      if (!active || !rows) return;
      setLiveCalls(rows.map(mapCallRecordToHistoryRow));
    });
    return () => {
      active = false;
    };
  }, []);

  const allCalls = useMemo(() => {
    if (liveCalls.length === 0) return SAMPLE_CALL_HISTORY;
    return [...liveCalls, ...SAMPLE_CALL_HISTORY];
  }, [liveCalls]);

  const sourceRows: CallHistoryRow[] =
    viewMode === 'empty' || viewMode === 'no_results' ? [] : allCalls;

  const filteredRows = useMemo(() => {
    if (viewMode === 'no_results') return [];
    if (filter === 'missed') {
      return sourceRows.filter(
        (row) => row.status === 'not_taken' || row.status === 'no_answer'
      );
    }
    if (filter === 'problems') {
      return sourceRows.filter(
        (row) =>
          row.urgent === true ||
          row.review_status === 'needs_review' ||
          row.problem !== null
      );
    }
    return sourceRows;
  }, [sourceRows, filter, viewMode]);

  const visibleRows = filteredRows.slice(0, visibleCount);
  const hasMore = visibleRows.length < filteredRows.length;
  const remainingCount = filteredRows.length - visibleRows.length;
  const groupedSections = useMemo(
    () => groupHistoryByDate(visibleRows),
    [visibleRows]
  );

  const selectedCall =
    viewMode === 'default' && selectedCallId
      ? allCalls.find((row) => row.id === selectedCallId) ?? null
      : null;

  useEffect(() => {
    if (!selectedCall) return;

    const isMobile = window.matchMedia('(max-width: 1023px)').matches;
    if (isMobile) {
      mobileCloseRef.current?.focus();
    }

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setSelectedCallId(null);
        lastTriggerRef.current?.focus();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedCall]);

  const handleCloseDetail = () => {
    setSelectedCallId(null);
    lastTriggerRef.current?.focus();
  };

  const handleFilterChange = (nextFilter: HistoryFilter) => {
    setFilter(nextFilter);
    setVisibleCount(INITIAL_PAGE_SIZE);
    if (viewMode === 'no_results') {
      setViewMode('default');
    }
  };

  const handleRetry = () => {
    setViewMode('loading');
    window.setTimeout(() => setViewMode('default'), 450);
  };

  const showNoResults =
    viewMode === 'no_results' ||
    (viewMode === 'default' && sourceRows.length > 0 && filteredRows.length === 0);

  return (
    <div className="dashboard-theme min-h-screen flex flex-col lg:flex-row">
      <a
        href="#history-main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:px-3.5 focus:py-2 focus:rounded-full focus:bg-[#141413] focus:text-[#F3F1EB] focus:text-[12.5px]"
      >
        Skip to history content
      </a>

      <DashboardNav activeSection="history" />

      <div className="flex-1 min-w-0 flex flex-col relative overflow-x-clip">
        <div
          aria-hidden="true"
          className="hidden lg:block absolute top-16 right-0 w-40 h-20 ruled-lines-subtle pointer-events-none"
        />

        <header className="sticky top-0 z-30 bg-[#F3F1EB]/88 backdrop-blur-md border-b border-[#141413]/7">
          <div className="max-w-5xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-3">
            <div className="flex items-center gap-1.5 min-w-0">
              <Link
                to="/dashboard"
                aria-label="Back to Today dashboard"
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
                  History
                </h1>
                <p className="text-[11.5px] text-[#5E5B54] leading-tight truncate">
                  Past calls, newest first
                </p>
              </div>
            </div>

            {viewMode === 'default' ? (
              <span className="text-[11.5px] text-[#5E5B54] whitespace-nowrap shrink-0 tabular-nums">
                {filteredRows.length} calls
              </span>
            ) : null}
          </div>
        </header>

        <main
          id="history-main"
          className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 pt-4 pb-24 lg:pt-5 lg:pb-10 flex flex-col gap-3.5"
        >
          {/* Filters */}
          <ScrollReveal y={14}>
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div
              role="group"
              aria-label="Filter call history"
              className="flex flex-wrap items-center gap-1.5"
            >
              {FILTER_OPTIONS.map((opt) => {
                const active = filter === opt.id && viewMode !== 'no_results';
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => handleFilterChange(opt.id)}
                    aria-pressed={active}
                    className={`h-8 px-3 rounded-full text-[12px] font-medium transition-all cursor-pointer whitespace-nowrap ${
                      active ? 'yaadse-btn-dark' : 'yaadse-btn-soft'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>

            <p className="text-[12px] text-[#5E5B54]">
              Tap any call row to inspect mood, food, and notes.
            </p>
          </div>
          </ScrollReveal>

          {/* Loading skeleton */}
          {viewMode === 'loading' ? (
            <div
              aria-busy="true"
              aria-label="Loading call history"
              className="flex flex-col gap-3.5"
            >
              {[1, 2].map((group) => (
                <div key={group} className="flex flex-col gap-2">
                  <div className="h-4 w-36 rounded-md bg-[#E8E5DC] dash-skeleton" />
                  <div className="rounded-2xl yaadse-card p-3.5 flex flex-col gap-2">
                    {[1, 2, 3].map((item) => (
                      <div
                        key={item}
                        className="h-[52px] rounded-lg bg-[#E8E5DC]/70 dash-skeleton"
                      />
                    ))}
                  </div>
                </div>
              ))}
            </div>
          ) : null}

          {/* Error state */}
          {viewMode === 'error' ? (
            <section
              aria-labelledby="history-error-heading"
              className="rounded-2xl yaadse-card border-[#FF7850]/80 p-6 sm:p-8 text-center"
            >
              <FilledIcon name="alert" size={24} className="mx-auto text-[#B93A18] mb-2.5" />
              <h2 id="history-error-heading" className="text-[17px] font-medium text-[#141413]">
                Could not load call history
              </h2>
              <p className="mt-1.5 text-[13px] text-[#5E5B54] max-w-sm mx-auto">
                We could not reach past call records right now. Check your connection and try again.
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

          {/* Empty state */}
          {viewMode === 'empty' ? (
            <section
              aria-labelledby="history-empty-heading"
              className="rounded-2xl yaadse-card p-6 sm:p-8 text-center"
            >
              <FilledIcon name="clock" size={24} className="mx-auto text-[#141413] mb-2.5" />
              <h2 id="history-empty-heading" className="text-[17px] font-medium text-[#141413]">
                No past calls yet
              </h2>
              <p className="mt-1.5 text-[13px] text-[#5E5B54] max-w-sm mx-auto">
                Once YaadSe completes medicine check-in calls, every summary will appear here grouped by date.
              </p>
              <div className="mt-4">
                <Link
                  to="/dashboard/schedule"
                  className="h-9 px-4 rounded-full yaadse-btn-dark text-[12.5px] font-medium inline-flex items-center justify-center"
                >
                  Go to schedule
                </Link>
              </div>
            </section>
          ) : null}

          {/* No results state */}
          {showNoResults ? (
            <section
              aria-labelledby="history-no-results-heading"
              className="rounded-2xl yaadse-card p-6 sm:p-8 text-center"
            >
              <FilledIcon name="filter" size={22} className="mx-auto text-[#1E5C99] mb-2.5" />
              <h2 id="history-no-results-heading" className="text-[17px] font-medium text-[#141413]">
                No matching calls found
              </h2>
              <p className="mt-1.5 text-[13px] text-[#5E5B54] max-w-sm mx-auto">
                There are no calls matching the selected filter. Try viewing all calls instead.
              </p>
              <div className="mt-4">
                <button
                  type="button"
                  onClick={() => handleFilterChange('all')}
                  className="h-9 px-4 rounded-full yaadse-btn-dark text-[12.5px] font-medium inline-flex items-center justify-center cursor-pointer"
                >
                  Show all calls
                </button>
              </div>
            </section>
          ) : null}

          {/* Populated list + Desktop side panel */}
          {viewMode === 'default' && !showNoResults ? (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
              <div
                className={
                  selectedCall
                    ? 'lg:col-span-7 flex flex-col gap-3.5'
                    : 'lg:col-span-12 flex flex-col gap-3.5'
                }
              >
                {groupedSections.map((group, idx) => (
                  <ScrollReveal key={group.date_key} y={14} delay={Math.min(idx * 0.04, 0.12)}>
                  <section
                    aria-labelledby={`date-${group.date_key}`}
                    className="flex flex-col gap-1.5"
                  >
                    <h2
                      id={`date-${group.date_key}`}
                      className="text-[12.5px] font-medium text-[#5E5B54] px-1"
                    >
                      {group.date_label}
                    </h2>

                    <div className="rounded-2xl yaadse-card divide-y divide-[#141413]/7 overflow-hidden">
                      {group.items.map((call) => {
                        const isSelected = selectedCall?.id === call.id;
                        return (
                          <button
                            key={call.id}
                            type="button"
                            onClick={(e) => {
                              lastTriggerRef.current = e.currentTarget;
                              setSelectedCallId(call.id);
                            }}
                            aria-expanded={isSelected}
                            className={`w-full px-4 py-3 text-left flex flex-col gap-1 transition-colors cursor-pointer ${
                              isSelected
                                ? 'bg-[#ECE9E1]/85'
                                : 'bg-[#FFFFFF] hover:bg-[#F7F5EF]'
                            }`}
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 min-w-0">
                                <span className="text-[11.5px] font-medium text-[#5E5B54] tabular-nums shrink-0">
                                  {call.time_label}
                                </span>
                                <span className="text-[13px] font-medium text-[#141413] inline-flex items-center gap-1.5 min-w-0">
                                  <FilledIcon
                                    name="medicine"
                                    size={13}
                                    className={
                                      call.status === 'taken'
                                        ? 'text-[#1E5C99]'
                                        : call.status === 'not_taken'
                                          ? 'text-[#B93A18]'
                                          : 'text-[#A95308]'
                                    }
                                  />
                                  <span className="truncate">{call.medicine_name}</span>
                                </span>
                              </div>
                              <StatusBadge status={call.status} />
                            </div>

                            <div className="flex items-center justify-between gap-3">
                              <p className="text-[12px] text-[#5E5B54] line-clamp-1">
                                {call.one_line_summary}
                              </p>
                              <div className="flex items-center gap-1.5 shrink-0">
                                {call.is_test_data ? (
                                  <span className="px-1.5 py-0.5 rounded-full bg-[#ECE9E1] text-[#35332E] text-[10.5px] font-medium whitespace-nowrap">
                                    Test data
                                  </span>
                                ) : null}
                                {call.urgent ? (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#FF7850] text-[#141413] text-[10.5px] font-medium whitespace-nowrap">
                                    <FilledIcon name="alert" size={10} className="text-[#141413]" />
                                    <span>Urgent</span>
                                  </span>
                                ) : call.review_status === 'needs_review' ? (
                                  <span className="px-2 py-0.5 rounded-full bg-[#CFBD3D]/40 text-[#141413] text-[10.5px] font-medium whitespace-nowrap">
                                    Needs review
                                  </span>
                                ) : call.problem ? (
                                  <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#B93A18] whitespace-nowrap">
                                    <FilledIcon name="alert" size={11} className="text-[#B93A18]" />
                                    <span>Problem</span>
                                  </span>
                                ) : null}
                              </div>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </section>
                  </ScrollReveal>
                ))}

                {hasMore ? (
                  <div className="flex justify-center pt-1">
                    <button
                      type="button"
                      onClick={() => setVisibleCount((prev) => prev + PAGE_STEP)}
                      className="h-9 px-5 rounded-full yaadse-btn-dark text-[12px] font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <HugeiconsIcon
                        icon={ArrowDown01Icon}
                        size={14}
                        strokeWidth={2}
                        aria-hidden="true"
                      />
                      <span>Load more ({remainingCount} remaining)</span>
                    </button>
                  </div>
                ) : null}
              </div>

              {/* Desktop side panel */}
              {selectedCall ? (
                <aside
                  aria-labelledby="history-detail-title"
                  className="hidden lg:block lg:col-span-5 lg:sticky lg:top-[72px] rounded-2xl yaadse-card-elevated p-4"
                >
                  <CallDetailContent call={selectedCall} onClose={handleCloseDetail} />
                </aside>
              ) : null}
            </div>
          ) : null}

          {/* Quiet preview state controls */}
          <ScrollReveal y={14} delay={0.04}>
          <div className="pt-3 border-t border-[#141413]/8 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <p className="text-[11.5px] text-[#5E5B54]">Sample data preview states:</p>
            <div
              role="group"
              aria-label="Preview history state"
              className="flex flex-wrap items-center gap-1.5"
            >
              {VIEW_MODES.map((mode) => {
                const active = viewMode === mode.id;
                return (
                  <button
                    key={mode.id}
                    type="button"
                    onClick={() => {
                      setViewMode(mode.id);
                      setSelectedCallId(null);
                    }}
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
          </ScrollReveal>
        </main>
      </div>

      {/* Mobile bottom sheet */}
      {selectedCall ? (
        <div
          className="lg:hidden fixed inset-0 z-50 flex items-end justify-center bg-[#141413]/45 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="history-detail-title"
          onClick={(event) => {
            if (event.target === event.currentTarget) handleCloseDetail();
          }}
        >
          <div className="w-full max-h-[84vh] overflow-y-auto rounded-t-3xl yaadse-card-elevated px-4 pt-2.5 pb-6">
            <div
              aria-hidden="true"
              className="w-9 h-1 rounded-full bg-[#141413]/20 mx-auto mb-3"
            />
            <CallDetailContent
              call={selectedCall}
              onClose={handleCloseDetail}
              closeButtonRef={mobileCloseRef}
            />
          </div>
        </div>
      ) : null}
    </div>
  );
}
