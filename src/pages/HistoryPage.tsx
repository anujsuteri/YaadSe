import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { HugeiconsIcon } from '@hugeicons/react';
import {
  ArrowLeft01Icon,
  ArrowDown01Icon,
  Cancel01Icon,
  RefreshIcon,
} from '@hugeicons/core-free-icons';
import {
  groupHistoryByDate,
  type CallHistoryRow,
  type HistoryFilter,
} from '@/data/history';
import { StatusBadge } from '@/components/StatusBadge';
import { DashboardNav } from '@/components/dashboard/DashboardNav';
import { FilledIcon } from '@/components/dashboard/FilledIcon';
import { TriageBadge } from '@/components/dashboard/TriageBadge';
import { SummaryTranslateBar } from '@/components/dashboard/SummaryTranslateBar';
import { resolveCallTriageLevel } from '@/lib/sarvamExtras';
import { ScrollReveal } from '@/components/Reveal';
import { mapCallRecordToHistoryRow } from '@/lib/callsApi';
import { fetchCalls } from '@/lib/yaadseDb';

const INITIAL_PAGE_SIZE = 10;
const PAGE_STEP = 10;

const FILTER_OPTIONS: { id: HistoryFilter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'missed', label: 'Missed' },
  { id: 'problems', label: 'Problems' },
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
            <TriageBadge
              level={resolveCallTriageLevel(call)}
              confidence={call.triage_confidence}
              source={call.triage_source}
              showDetails
            />
            {call.stop_requested ? (
              <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-[#141413] text-[#F3F1EB] text-[10.5px] font-medium">
                Stop requested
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
              {call.attempts} {call.attempts === 1 ? 'attempt' : 'attempts'} · {call.duration_label}
              {call.call_status ? ` · ${call.call_status}` : ''}
            </span>
          </div>
          <h2 id="history-detail-title" className="text-[16px] font-medium text-[#141413]">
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
          className="w-8 h-8 -mr-1 -mt-0.5 rounded-full inline-flex items-center justify-center text-[#141413] hover:bg-[#E8E5DC] cursor-pointer shrink-0"
        >
          <HugeiconsIcon icon={Cancel01Icon} size={15} strokeWidth={2} aria-hidden="true" />
        </button>
      </div>

      <div className="rounded-xl yaadse-well p-3 text-[12.5px] text-[#141413] leading-relaxed">
        {call.full_summary}
      </div>

      <SummaryTranslateBar
        cacheKey={`hist-${call.id}`}
        sourceLanguage="English"
        originalText={call.full_summary}
      />

      <dl className="divide-y divide-[#141413]/8 text-[12.5px]">
        <div className="py-2 first:pt-0">
          <dt className="text-[11px] font-medium text-[#5E5B54]">Mood</dt>
          <dd className="text-[#141413] mt-0.5">{call.mood}</dd>
        </div>
        <div className="py-2">
          <dt className="text-[11px] font-medium text-[#5E5B54]">Food</dt>
          <dd className="text-[#141413] mt-0.5">{call.food}</dd>
        </div>
        <div className="py-2 last:pb-0">
          <dt className="text-[11px] font-medium text-[#5E5B54]">Reported problem</dt>
          <dd className="mt-0.5">
            {call.problem ? (
              <span className="inline-block rounded-lg bg-[#FF7850]/18 border border-[#FF7850]/65 px-2.5 py-1.5 text-[12px] font-medium text-[#141413]">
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
  const [filter, setFilter] = useState<HistoryFilter>('all');
  const [visibleCount, setVisibleCount] = useState<number>(INITIAL_PAGE_SIZE);
  const [selectedCallId, setSelectedCallId] = useState<string | null>(null);
  const [calls, setCalls] = useState<CallHistoryRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');

  const mobileCloseRef = useRef<HTMLButtonElement>(null);
  const lastTriggerRef = useRef<HTMLButtonElement | null>(null);

  const loadHistory = useCallback(async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const rows = await fetchCalls(100);
      setCalls(rows.map(mapCallRecordToHistoryRow));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not load call history.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadHistory();
  }, [loadHistory]);

  const filteredRows = useMemo(() => {
    if (filter === 'missed') {
      return calls.filter(
        (row) =>
          row.status === 'not_taken' ||
          row.status === 'no_answer' ||
          row.call_status === 'no_answer' ||
          row.call_status === 'busy' ||
          row.call_status === 'failed'
      );
    }
    if (filter === 'problems') {
      return calls.filter(
        (row) =>
          resolveCallTriageLevel(row) !== 'normal' ||
          row.stop_requested === true ||
          row.review_status === 'needs_review' ||
          row.problem !== null
      );
    }
    return calls;
  }, [calls, filter]);

  const visibleRows = filteredRows.slice(0, visibleCount);
  const hasMore = visibleRows.length < filteredRows.length;
  const remainingCount = filteredRows.length - visibleRows.length;
  const groupedSections = useMemo(() => groupHistoryByDate(visibleRows), [visibleRows]);

  const selectedCall = selectedCallId
    ? calls.find((row) => row.id === selectedCallId) ?? null
    : null;

  useEffect(() => {
    if (!selectedCall) return;
    const isMobile = window.matchMedia('(max-width: 1023px)').matches;
    if (isMobile) mobileCloseRef.current?.focus();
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

  return (
    <div className="dashboard-theme min-h-screen flex flex-col lg:flex-row">
      <DashboardNav activeSection="history" />

      <div className="flex-1 min-w-0 flex flex-col relative overflow-x-clip">
        <header className="sticky top-0 z-30 bg-[#F3F1EB]/88 backdrop-blur-md border-b border-[#141413]/7">
          <div className="max-w-5xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-3">
            <div className="flex items-center gap-1.5 min-w-0">
              <Link
                to="/dashboard"
                aria-label="Back to Today dashboard"
                className="lg:hidden w-9 h-9 -ml-2 rounded-full inline-flex items-center justify-center text-[#141413] hover:bg-[#E6E3DA] shrink-0"
              >
                <HugeiconsIcon icon={ArrowLeft01Icon} size={17} strokeWidth={2} aria-hidden="true" />
              </Link>
              <div className="min-w-0">
                <h1 className="text-[16px] sm:text-[17px] leading-tight text-[#141413] font-medium truncate">
                  History
                </h1>
                <p className="text-[11.5px] text-[#5E5B54] leading-tight truncate">
                  Past calls &amp; transcripts (IST)
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <span className="text-[11.5px] text-[#5E5B54] tabular-nums">
                {filteredRows.length} calls
              </span>
              <button
                type="button"
                onClick={() => void loadHistory()}
                aria-label="Refresh history"
                className="w-8 h-8 rounded-full inline-flex items-center justify-center hover:bg-[#E6E3DA] cursor-pointer"
              >
                <HugeiconsIcon icon={RefreshIcon} size={15} strokeWidth={2} aria-hidden="true" />
              </button>
            </div>
          </div>
        </header>

        <main
          id="history-main"
          className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 pt-4 pb-24 lg:pt-5 lg:pb-10 flex flex-col gap-3.5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div role="group" aria-label="Filter call history" className="flex flex-wrap items-center gap-1.5">
              {FILTER_OPTIONS.map((opt) => {
                const active = filter === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      setFilter(opt.id);
                      setVisibleCount(INITIAL_PAGE_SIZE);
                    }}
                    aria-pressed={active}
                    className={`h-8 px-3 rounded-full text-[12px] font-medium cursor-pointer ${
                      active ? 'yaadse-btn-dark' : 'yaadse-btn-soft'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
            <p className="text-[12px] text-[#5E5B54]">Tap any row to view summary and transcript.</p>
          </div>

          {loading ? (
            <p className="text-[13px] text-[#5E5B54]">Loading call history…</p>
          ) : errorMsg ? (
            <section className="rounded-2xl yaadse-card border-[#FF7850]/80 p-6 text-center">
              <FilledIcon name="alert" size={24} className="mx-auto text-[#B93A18] mb-2" />
              <p className="text-[13px] text-[#141413]">{errorMsg}</p>
            </section>
          ) : calls.length === 0 ? (
            <section className="rounded-2xl yaadse-card p-6 sm:p-8 text-center">
              <FilledIcon name="clock" size={24} className="mx-auto text-[#141413] mb-2.5" />
              <h2 className="text-[17px] font-medium text-[#141413]">No past calls yet</h2>
              <p className="mt-1.5 text-[13px] text-[#5E5B54] max-w-sm mx-auto">
                Once YaadSe places a test call or scheduled call, every summary and transcript will appear here.
              </p>
              <Link
                to="/dashboard"
                className="mt-4 h-9 px-4 rounded-full yaadse-btn-dark text-[12.5px] font-medium inline-flex items-center justify-center"
              >
                Go to Today
              </Link>
            </section>
          ) : filteredRows.length === 0 ? (
            <section className="rounded-2xl yaadse-card p-6 text-center">
              <p className="text-[14px] font-medium text-[#141413]">No matching calls</p>
              <button
                type="button"
                onClick={() => setFilter('all')}
                className="mt-3 h-8 px-4 rounded-full yaadse-btn-dark text-[12px] font-medium cursor-pointer"
              >
                Show all calls
              </button>
            </section>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
              <div className={selectedCall ? 'lg:col-span-7 flex flex-col gap-3.5' : 'lg:col-span-12 flex flex-col gap-3.5'}>
                {groupedSections.map((group, idx) => (
                  <ScrollReveal key={group.date_key} y={14} delay={Math.min(idx * 0.04, 0.12)}>
                    <section className="flex flex-col gap-1.5">
                      <h2 className="text-[12.5px] font-medium text-[#5E5B54] px-1">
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
                              className={`w-full px-4 py-3 text-left flex flex-col gap-1 cursor-pointer ${
                                isSelected ? 'bg-[#ECE9E1]/85' : 'bg-[#FFFFFF] hover:bg-[#F7F5EF]'
                              }`}
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="flex flex-wrap items-center gap-x-2 min-w-0">
                                  <span className="text-[11.5px] font-medium text-[#5E5B54] tabular-nums">
                                    {call.time_label}
                                  </span>
                                  <span className="text-[13px] font-medium text-[#141413] truncate">
                                    {call.medicine_name}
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
                                    <span className="px-1.5 py-0.5 rounded-full bg-[#ECE9E1] text-[#35332E] text-[10.5px] font-medium">
                                      Test data
                                    </span>
                                  ) : null}
                                  {call.stop_requested ? (
                                    <span className="px-1.5 py-0.5 rounded-full bg-[#141413] text-[#F3F1EB] text-[10.5px] font-medium">
                                      Stop requested
                                    </span>
                                  ) : null}
                                  <TriageBadge
                                    level={resolveCallTriageLevel(call)}
                                    confidence={call.triage_confidence}
                                    source={call.triage_source}
                                  />
                                  {call.review_status === 'needs_review' ? (
                                    <span className="px-2 py-0.5 rounded-full bg-[#CFBD3D]/40 text-[#141413] text-[10.5px] font-medium">
                                      Needs review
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
                      className="h-9 px-5 rounded-full yaadse-btn-dark text-[12px] font-medium inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <HugeiconsIcon icon={ArrowDown01Icon} size={14} strokeWidth={2} aria-hidden="true" />
                      <span>Load more ({remainingCount} remaining)</span>
                    </button>
                  </div>
                ) : null}
              </div>

              {selectedCall ? (
                <aside className="hidden lg:block lg:col-span-5 lg:sticky lg:top-[72px] rounded-2xl yaadse-card-elevated p-4">
                  <CallDetailContent call={selectedCall} onClose={handleCloseDetail} />
                </aside>
              ) : null}
            </div>
          )}
        </main>
      </div>

      {selectedCall ? (
        <div
          className="lg:hidden fixed inset-0 z-50 flex items-end justify-center bg-[#141413]/45 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) handleCloseDetail();
          }}
        >
          <div className="w-full max-h-[84vh] overflow-y-auto rounded-t-3xl yaadse-card-elevated px-4 pt-2.5 pb-6">
            <div aria-hidden="true" className="w-9 h-1 rounded-full bg-[#141413]/20 mx-auto mb-3" />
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
