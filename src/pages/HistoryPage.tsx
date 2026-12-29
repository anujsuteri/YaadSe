import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { HugeiconsIcon } from '@hugeicons/react';
import {
  ArrowDown01Icon,
  Cancel01Icon,
  Loading03Icon,
  RefreshIcon,
  Search01Icon,
} from '@hugeicons/core-free-icons';
import {
  groupHistoryByDate,
  type CallHistoryRow,
  type HistoryFilter,
} from '@/data/history';
import { StatusBadge } from '@/components/StatusBadge';
import { FilledIcon } from '@/components/dashboard/FilledIcon';
import { TriageBadge } from '@/components/dashboard/TriageBadge';
import { SummaryTranslateBar } from '@/components/dashboard/SummaryTranslateBar';
import { resolveCallTriageLevel } from '@/lib/sarvamExtras';
import { AnimatePresence, motion } from 'motion/react';
import { ScrollReveal, SPRING_SNAPPY, YAADSE_EASE } from '@/components/Reveal';
import { mapCallRecordToHistoryRow } from '@/lib/callsApi';
import { haptic } from '@/lib/haptics';
import {
  fetchCalls,
  fetchProblemRecurrence,
  peekCalls,
  peekProblemRecurrence,
  searchCallsSemantic,
  type ProblemRecurrenceEntry,
  type SemanticSearchMatch,
} from '@/lib/yaadseDb';

const INITIAL_PAGE_SIZE = 10;
const PAGE_STEP = 10;

const FILTER_OPTIONS: { id: HistoryFilter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'missed', label: 'Missed' },
  { id: 'problems', label: 'Problems' },
];

function CallDetailContent({
  call,
  recurrence,
  relatedCalls,
  matchSimilarity,
  onSelectCall,
  onClose,
  closeButtonRef,
}: {
  call: CallHistoryRow;
  recurrence?: ProblemRecurrenceEntry;
  relatedCalls: CallHistoryRow[];
  matchSimilarity?: number;
  onSelectCall: (callId: string) => void;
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
            {typeof matchSimilarity === 'number' ? (
              <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-[#ECE9E1] text-[#141413] text-[10.5px] font-medium tabular-nums">
                {Math.round(matchSimilarity * 100)}% semantic match
              </span>
            ) : null}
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
          <dd className="mt-0.5 flex flex-col gap-2">
            {call.problem ? (
              <span className="inline-block self-start rounded-lg bg-[#FF7850]/18 border border-[#FF7850]/65 px-2.5 py-1.5 text-[12px] font-medium text-[#141413]">
                {call.problem}
              </span>
            ) : (
              <span className="text-[#141413]">None reported</span>
            )}

            {call.problem && recurrence && recurrence.count >= 2 ? (
              <div
                role="note"
                className="rounded-xl bg-[#FF7850]/12 border border-[#FF7850]/55 p-3 flex flex-col gap-1.5"
              >
                <p className="text-[12.5px] font-medium text-[#141413]">
                  This problem came up {recurrence.count} times
                </p>
                <p className="text-[11.5px] text-[#35332E] leading-relaxed">
                  Similar problem notes appeared across {recurrence.count} calls. Check in with your parent or share these dates with a doctor (no medical diagnosis).
                </p>
                {relatedCalls.length > 0 ? (
                  <div className="flex flex-wrap gap-1.5 pt-0.5">
                    {relatedCalls.slice(0, 4).map((rel) => (
                      <button
                        key={rel.id}
                        type="button"
                        onClick={() => {
                          haptic.selection();
                          onSelectCall(rel.id);
                        }}
                        className="px-2 py-1 rounded-lg bg-[#FFFFFF]/85 border border-[#141413]/12 hover:bg-[#FFFFFF] text-[11px] text-[#141413] text-left cursor-pointer"
                      >
                        {rel.date_label} · {rel.time_label}
                      </button>
                    ))}
                  </div>
                ) : null}
              </div>
            ) : null}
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

function matchesHistoryFilter(row: CallHistoryRow, filter: HistoryFilter): boolean {
  if (filter === 'missed') {
    return (
      row.status === 'not_taken' ||
      row.status === 'no_answer' ||
      row.call_status === 'no_answer' ||
      row.call_status === 'busy' ||
      row.call_status === 'failed'
    );
  }
  if (filter === 'problems') {
    return (
      resolveCallTriageLevel(row) !== 'normal' ||
      row.stop_requested === true ||
      row.review_status === 'needs_review' ||
      row.problem !== null
    );
  }
  return true;
}

export function HistoryPage() {
  const initialCallsRaw = peekCalls(100);
  const initialRecurrence = peekProblemRecurrence();
  const hasWarmCache = Boolean(initialCallsRaw);

  const [filter, setFilter] = useState<HistoryFilter>('all');
  const [visibleCount, setVisibleCount] = useState<number>(INITIAL_PAGE_SIZE);
  const [selectedCallId, setSelectedCallId] = useState<string | null>(null);
  const [calls, setCalls] = useState<CallHistoryRow[]>(() =>
    initialCallsRaw ? initialCallsRaw.map(mapCallRecordToHistoryRow) : []
  );
  const [loading, setLoading] = useState(!hasWarmCache);
  const [errorMsg, setErrorMsg] = useState('');

  const [recurrenceByCallId, setRecurrenceByCallId] = useState<
    Record<string, ProblemRecurrenceEntry>
  >(() => initialRecurrence?.recurrence_by_call_id ?? {});

  const [searchInput, setSearchInput] = useState('');
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState('');
  const [activeSearch, setActiveSearch] = useState<{
    query: string;
    matches: SemanticSearchMatch[];
  } | null>(null);

  const mobileCloseRef = useRef<HTMLButtonElement>(null);
  const lastTriggerRef = useRef<HTMLButtonElement | null>(null);

  const loadHistory = useCallback(
    async (options?: { force?: boolean; sync?: boolean; silent?: boolean }) => {
      const force = Boolean(options?.force);
      const sync = Boolean(options?.sync);
      if (!options?.silent && !hasWarmCache) {
        setLoading(true);
      }
      if (!options?.silent) {
        setErrorMsg('');
      }
      try {
        const rows = await fetchCalls(100, { sync, force });
        const mapped = rows.map(mapCallRecordToHistoryRow);
        setCalls(mapped);

        if (mapped.some((c) => Boolean(c.problem))) {
          fetchProblemRecurrence({ force })
            .then((res) => {
              setRecurrenceByCallId(res.recurrence_by_call_id ?? {});
            })
            .catch(() => {
              // Keep history usable if embeddings API is unavailable
            });
        } else {
          setRecurrenceByCallId({});
        }
      } catch (err) {
        if (!options?.silent) {
          setErrorMsg(err instanceof Error ? err.message : 'Could not load call history.');
        }
      } finally {
        if (!options?.silent) {
          setLoading(false);
        }
      }
    },
    [hasWarmCache]
  );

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

  const hadInitialActiveCallRef = useRef(
    Boolean(
      initialCallsRaw?.some(
        (c) =>
          c.call_status === 'dialing' ||
          c.call_status === 'connected' ||
          c.call_status === 'queued'
      )
    )
  );

  useEffect(() => {
    void loadHistory({
      sync: hadInitialActiveCallRef.current,
    });
  }, [loadHistory]);

  useEffect(() => {
    if (!hasActiveCall) return;
    const timer = window.setInterval(() => {
      void loadHistory({ silent: true, sync: true, force: true });
    }, 5000);
    return () => window.clearInterval(timer);
  }, [hasActiveCall, loadHistory]);

  const callsById = useMemo(() => {
    const map = new Map<string, CallHistoryRow>();
    for (const c of calls) map.set(c.id, c);
    return map;
  }, [calls]);

  const matchSimilarityById = useMemo(() => {
    const map = new Map<string, number>();
    if (!activeSearch) return map;
    for (const m of activeSearch.matches) {
      map.set(m.call_id, m.similarity);
    }
    return map;
  }, [activeSearch]);

  const filteredRows = useMemo(() => {
    if (activeSearch) {
      const matchedRows: CallHistoryRow[] = [];
      for (const m of activeSearch.matches) {
        const row = callsById.get(m.call_id);
        if (row && matchesHistoryFilter(row, filter)) {
          matchedRows.push(row);
        }
      }
      return matchedRows;
    }
    return calls.filter((row) => matchesHistoryFilter(row, filter));
  }, [activeSearch, calls, callsById, filter]);

  const visibleRows = filteredRows.slice(0, visibleCount);
  const hasMore = visibleRows.length < filteredRows.length;
  const remainingCount = filteredRows.length - visibleRows.length;
  const groupedSections = useMemo(
    () => (activeSearch ? [] : groupHistoryByDate(visibleRows)),
    [activeSearch, visibleRows]
  );

  const selectedCall = selectedCallId
    ? callsById.get(selectedCallId) ?? null
    : null;

  const selectedRecurrence = selectedCall
    ? recurrenceByCallId[selectedCall.id]
    : undefined;

  const selectedRelatedCalls = useMemo(() => {
    if (!selectedRecurrence) return [];
    return selectedRecurrence.related_call_ids
      .map((id) => callsById.get(id))
      .filter((c): c is CallHistoryRow => Boolean(c));
  }, [callsById, selectedRecurrence]);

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
    haptic.light();
    setSelectedCallId(null);
    lastTriggerRef.current?.focus();
  };

  const handleClearSearch = () => {
    haptic.soft();
    setSearchInput('');
    setSearchError('');
    setActiveSearch(null);
    setVisibleCount(INITIAL_PAGE_SIZE);
  };

  const handleSearchSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const query = searchInput.trim();
    if (!query) {
      handleClearSearch();
      return;
    }
    if (query.length < 2) {
      haptic.warning();
      setSearchError('Enter at least 2 characters to search call history.');
      return;
    }

    haptic.medium();
    setSearching(true);
    setSearchError('');
    try {
      const res = await searchCallsSemantic(query);
      setActiveSearch({ query: res.query, matches: res.matches ?? [] });
      setVisibleCount(INITIAL_PAGE_SIZE);
      if ((res.matches ?? []).length > 0) {
        haptic.success();
      } else {
        haptic.soft();
      }
    } catch (err) {
      haptic.error();
      setActiveSearch(null);
      setSearchError(
        err instanceof Error ? err.message : 'Semantic search could not run right now.'
      );
    } finally {
      setSearching(false);
    }
  };

  const renderCallRowButton = (call: CallHistoryRow, showDateInRow = false) => {
    const isSelected = selectedCall?.id === call.id;
    const recurrence = recurrenceByCallId[call.id];
    const similarity = matchSimilarityById.get(call.id);

    return (
      <motion.button
        key={call.id}
        type="button"
        whileHover={{ x: 2 }}
        whileTap={{ scale: 0.992 }}
        transition={{ duration: 0.14, ease: YAADSE_EASE }}
        onClick={(e) => {
          haptic.selection();
          lastTriggerRef.current = e.currentTarget;
          setSelectedCallId(call.id);
        }}
        aria-expanded={isSelected}
        className={`w-full px-3 py-2.5 sm:px-4 sm:py-3 text-left flex flex-col gap-1 transition-colors duration-150 cursor-pointer ${
          isSelected ? 'bg-[#ECE9E1]/85' : 'bg-[#FFFFFF] hover:bg-[#F7F5EF]'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-x-2 min-w-0">
            <span className="text-[11.5px] font-medium text-[#5E5B54] tabular-nums">
              {showDateInRow ? `${call.date_label} · ${call.time_label}` : call.time_label}
            </span>
            <span className="text-[13px] font-medium text-[#141413] truncate">
              {call.medicine_name}
            </span>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {typeof similarity === 'number' ? (
              <span className="px-2 py-0.5 rounded-full bg-[#ECE9E1] text-[#141413] text-[10.5px] font-medium tabular-nums">
                {Math.round(similarity * 100)}% match
              </span>
            ) : null}
            <StatusBadge status={call.status} />
          </div>
        </div>

        <div className="flex items-center justify-between gap-3">
          <p className="text-[12px] text-[#5E5B54] line-clamp-1">{call.one_line_summary}</p>
          <div className="flex items-center gap-1.5 shrink-0">
            {call.problem && recurrence && recurrence.count >= 2 ? (
              <span className="px-2 py-0.5 rounded-full bg-[#FF7850]/16 border border-[#FF7850]/55 text-[#141413] text-[10.5px] font-medium">
                Came up {recurrence.count} times
              </span>
            ) : null}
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
      </motion.button>
    );
  };

  return (
    <div className="flex-1 min-w-0 flex flex-col relative overflow-x-clip">
        <header className="sticky top-0 z-30 bg-[#F3F1EB]/88 backdrop-blur-md border-b border-[#141413]/7">
          <div className="max-w-5xl mx-auto px-3 sm:px-6 h-13 sm:h-14 flex items-center justify-between gap-2.5 sm:gap-3">
            <div className="flex items-center gap-1 sm:gap-1.5 min-w-0">
              <div className="min-w-0">
                <h1 className="text-[15.5px] sm:text-[17px] leading-tight text-[#141413] font-medium truncate">
                  History
                </h1>
                <p className="text-[11px] sm:text-[11.5px] text-[#5E5B54] leading-tight truncate">
                  Past calls &amp; transcripts (IST)
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5 sm:gap-2">
              <span className="text-[11px] sm:text-[11.5px] text-[#5E5B54] tabular-nums">
                {filteredRows.length} {filteredRows.length === 1 ? 'call' : 'calls'}
              </span>
              <motion.button
                type="button"
                whileTap={{ rotate: -120, scale: 0.92 }}
                transition={{ duration: 0.25, ease: YAADSE_EASE }}
                onClick={() => {
                  haptic.light();
                  void loadHistory({ force: true, sync: true });
                }}
                aria-label="Refresh history"
                className="w-8 h-8 rounded-full inline-flex items-center justify-center hover:bg-[#E6E3DA] transition-colors cursor-pointer"
              >
                <HugeiconsIcon icon={RefreshIcon} size={15} strokeWidth={2} aria-hidden="true" />
              </motion.button>
            </div>
          </div>
        </header>

        <main
          id="history-main"
          className="flex-1 max-w-5xl w-full mx-auto px-3 sm:px-6 pt-3.5 pb-[calc(5.25rem+env(safe-area-inset-bottom))] lg:pt-5 lg:pb-10 flex flex-col gap-3 sm:gap-3.5"
        >
          {calls.length > 0 ? (
            <form onSubmit={handleSearchSubmit} className="flex flex-col sm:flex-row gap-2">
              <div className="relative flex-1 min-w-0">
                <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#5E5B54]">
                  <HugeiconsIcon icon={Search01Icon} size={15} strokeWidth={2} aria-hidden="true" />
                </span>
                <input
                  type="search"
                  value={searchInput}
                  onChange={(e) => {
                    const val = e.target.value;
                    setSearchInput(val);
                    if (!val.trim()) {
                      setActiveSearch(null);
                      setSearchError('');
                    }
                  }}
                  aria-label="Search past calls in Hindi or English"
                  placeholder="Search calls in Hindi or English (e.g. knee pain, चक्कर आना, missed tablet)…"
                  className="yaadse-input w-full h-10 pl-9 pr-9 rounded-full bg-[#FFFFFF] border border-[#141413]/12 text-[13px] text-[#141413] placeholder:text-[#5E5B54]/80 focus:outline-none focus:border-[#141413]/45"
                />
                {searchInput ? (
                  <button
                    type="button"
                    data-haptic="off"
                    onClick={handleClearSearch}
                    aria-label="Clear search"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 w-6 h-6 rounded-full inline-flex items-center justify-center text-[#5E5B54] hover:bg-[#ECE9E1] cursor-pointer"
                  >
                    <HugeiconsIcon icon={Cancel01Icon} size={13} strokeWidth={2} aria-hidden="true" />
                  </button>
                ) : null}
              </div>
              <motion.button
                type="submit"
                whileTap={{ scale: 0.96 }}
                data-haptic="off"
                disabled={searching || searchInput.trim().length < 2}
                className="h-10 px-5 rounded-full yaadse-btn-dark text-[12.5px] font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 shrink-0"
              >
                {searching ? (
                  <>
                    <HugeiconsIcon
                      icon={Loading03Icon}
                      size={14}
                      strokeWidth={2}
                      className="animate-spin"
                      aria-hidden="true"
                    />
                    <span>Searching…</span>
                  </>
                ) : (
                  <span>Search</span>
                )}
              </motion.button>
            </form>
          ) : null}

          <AnimatePresence initial={false}>
            {searchError ? (
              <motion.div
                key={searchError}
                role="alert"
                initial={{ opacity: 0, y: -4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.18, ease: YAADSE_EASE }}
                className="rounded-xl bg-[#FFFFFF] border border-[#FF7850]/80 px-3.5 py-2.5 text-[12.5px] text-[#141413] flex items-center justify-between gap-2"
              >
                <span>{searchError}</span>
                <button
                  type="button"
                  data-haptic="off"
                  onClick={handleClearSearch}
                  className="text-[12px] font-medium underline cursor-pointer shrink-0"
                >
                  Dismiss
                </button>
              </motion.div>
            ) : null}
          </AnimatePresence>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div role="group" aria-label="Filter call history" className="flex flex-wrap items-center gap-1.5">
              {FILTER_OPTIONS.map((opt) => {
                const active = filter === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      haptic.selection();
                      setFilter(opt.id);
                      setVisibleCount(INITIAL_PAGE_SIZE);
                    }}
                    aria-pressed={active}
                    className={`relative h-8 px-3 rounded-full text-[12px] font-medium cursor-pointer transition-colors duration-150 ${
                      active
                        ? 'text-[#F3F1EB]'
                        : 'text-[#141413] bg-[#FFFFFF]/80 border border-[#141413]/12 hover:bg-[#FFFFFF]'
                    }`}
                  >
                    {active ? (
                      <motion.span
                        layoutId="history-filter-pill"
                        transition={SPRING_SNAPPY}
                        className="absolute inset-0 rounded-full bg-[#141413]"
                        aria-hidden="true"
                      />
                    ) : null}
                    <span className="relative z-10">{opt.label}</span>
                  </button>
                );
              })}
            </div>
            <p className="text-[12px] text-[#5E5B54]">
              {activeSearch
                ? `Semantic results for “${activeSearch.query}” · only real matches shown`
                : 'Tap any row to view summary and transcript.'}
            </p>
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
              {activeSearch ? (
                <p className="mt-1 text-[12.5px] text-[#5E5B54]">
                  No calls matched “{activeSearch.query}”. Clear search or adjust filters to view all calls.
                </p>
              ) : null}
              <div className="mt-3 flex flex-wrap justify-center gap-2">
                {activeSearch ? (
                  <button
                    type="button"
                    data-haptic="off"
                    onClick={handleClearSearch}
                    className="h-8 px-4 rounded-full yaadse-btn-dark text-[12px] font-medium cursor-pointer"
                  >
                    Clear search
                  </button>
                ) : null}
                {filter !== 'all' ? (
                  <button
                    type="button"
                    onClick={() => {
                      haptic.selection();
                      setFilter('all');
                    }}
                    className="h-8 px-4 rounded-full yaadse-btn-soft text-[12px] font-medium cursor-pointer"
                  >
                    Show all filters
                  </button>
                ) : null}
              </div>
            </section>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
              <div className={selectedCall ? 'lg:col-span-7 flex flex-col gap-3.5' : 'lg:col-span-12 flex flex-col gap-3.5'}>
                {activeSearch ? (
                  <section className="flex flex-col gap-1.5">
                    <div className="flex items-center justify-between px-1">
                      <h2 className="text-[12.5px] font-medium text-[#5E5B54]">
                        Best matches ({filteredRows.length})
                      </h2>
                      <button
                        type="button"
                        data-haptic="off"
                        onClick={handleClearSearch}
                        className="text-[12px] font-medium text-[#141413] underline cursor-pointer"
                      >
                        Reset search
                      </button>
                    </div>
                    <div className="rounded-2xl yaadse-card divide-y divide-[#141413]/7 overflow-hidden">
                      {visibleRows.map((call) => renderCallRowButton(call, true))}
                    </div>
                  </section>
                ) : (
                  groupedSections.map((group, idx) => (
                    <ScrollReveal key={group.date_key} y={14} delay={Math.min(idx * 0.04, 0.12)}>
                      <section className="flex flex-col gap-1.5">
                        <h2 className="text-[12.5px] font-medium text-[#5E5B54] px-1">
                          {group.date_label}
                        </h2>
                        <div className="rounded-2xl yaadse-card divide-y divide-[#141413]/7 overflow-hidden">
                          {group.items.map((call) => renderCallRowButton(call, false))}
                        </div>
                      </section>
                    </ScrollReveal>
                  ))
                )}

                {hasMore ? (
                  <div className="flex justify-center pt-1">
                    <motion.button
                      type="button"
                      whileTap={{ scale: 0.96 }}
                      onClick={() => {
                        haptic.light();
                        setVisibleCount((prev) => prev + PAGE_STEP);
                      }}
                      className="h-9 px-5 rounded-full yaadse-btn-dark text-[12px] font-medium inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <HugeiconsIcon icon={ArrowDown01Icon} size={14} strokeWidth={2} aria-hidden="true" />
                      <span>Load more ({remainingCount} remaining)</span>
                    </motion.button>
                  </div>
                ) : null}
              </div>

              <AnimatePresence mode="wait">
                {selectedCall ? (
                  <motion.aside
                    key={selectedCall.id}
                    initial={{ opacity: 0, y: 10, scale: 0.99 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 6, scale: 0.99 }}
                    transition={{ duration: 0.2, ease: YAADSE_EASE }}
                    className="hidden lg:block lg:col-span-5 lg:sticky lg:top-[72px] rounded-2xl yaadse-card-elevated p-4"
                  >
                    <CallDetailContent
                      call={selectedCall}
                      recurrence={selectedRecurrence}
                      relatedCalls={selectedRelatedCalls}
                      matchSimilarity={matchSimilarityById.get(selectedCall.id)}
                      onSelectCall={(id) => setSelectedCallId(id)}
                      onClose={handleCloseDetail}
                    />
                  </motion.aside>
                ) : null}
              </AnimatePresence>
            </div>
          )}
        </main>

      <AnimatePresence>
        {selectedCall ? (
          <motion.div
            key="mobile-call-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2, ease: YAADSE_EASE }}
            className="lg:hidden fixed inset-0 z-50 flex items-end justify-center bg-[#141413]/45 backdrop-blur-xs"
            role="dialog"
            aria-modal="true"
            onClick={(e) => {
              if (e.target === e.currentTarget) handleCloseDetail();
            }}
          >
            <motion.div
              key={`mobile-call-sheet-${selectedCall.id}`}
              initial={{ y: '100%' }}
              animate={{ y: 0 }}
              exit={{ y: '100%' }}
              transition={{ duration: 0.28, ease: YAADSE_EASE }}
              className="w-full max-h-[84vh] overflow-y-auto rounded-t-3xl yaadse-card-elevated px-4 pt-2.5 pb-6"
            >
              <div aria-hidden="true" className="w-9 h-1 rounded-full bg-[#141413]/20 mx-auto mb-3" />
              <CallDetailContent
                call={selectedCall}
                recurrence={selectedRecurrence}
                relatedCalls={selectedRelatedCalls}
                matchSimilarity={matchSimilarityById.get(selectedCall.id)}
                onSelectCall={(id) => setSelectedCallId(id)}
                onClose={handleCloseDetail}
                closeButtonRef={mobileCloseRef}
              />
            </motion.div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}
