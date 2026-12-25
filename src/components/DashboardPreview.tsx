import { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { HugeiconsIcon } from '@hugeicons/react';
import {
  Clock01Icon,
  TranslateIcon,
  HeartCheckIcon,
} from '@hugeicons/core-free-icons';
import { EvilBarChart } from '@/components/evilcharts/charts/recharts-bar-chart';
import type { ChartConfig } from '@/components/evilcharts/ui/recharts-chart';
import {
  SAMPLE_DOSES,
  SAMPLE_WEEKLY_CHART,
  type SampleDose,
} from '../data/content';
import { StatusBadge } from './StatusBadge';
import { ScrollReveal, YAADSE_EASE } from './Reveal';

type FilterOption = 'all' | 'taken' | 'not_taken' | 'no_answer';
type ChartViewMode = 'stacked' | 'default';

const FILTER_OPTIONS: { id: FilterOption; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'taken', label: 'Taken' },
  { id: 'not_taken', label: 'Not taken' },
  { id: 'no_answer', label: 'No answer' },
];

const LANDING_CHART_CONFIG = {
  taken: {
    label: 'Taken',
    colors: { light: ['#CFBD3D'] },
  },
  notTaken: {
    label: 'Not taken',
    colors: { light: ['#FF7850'] },
  },
  noAnswer: {
    label: 'No answer',
    colors: { light: ['#83BEF8'] },
  },
} satisfies ChartConfig;

const SERIES_LABELS: Record<string, string> = {
  taken: 'Taken',
  notTaken: 'Not taken',
  noAnswer: 'No answer',
};

export function DashboardPreview() {
  const [filter, setFilter] = useState<FilterOption>('all');
  const [selectedDoseId, setSelectedDoseId] = useState<string>(SAMPLE_DOSES[1].id);
  const [stackMode, setStackMode] = useState<ChartViewMode>('stacked');
  const [selectedSeries, setSelectedSeries] = useState<string | null>(null);
  const [activeDay, setActiveDay] = useState<string | null>(null);
  const [chartResetKey, setChartResetKey] = useState(0);

  const filteredDoses =
    filter === 'all'
      ? SAMPLE_DOSES
      : SAMPLE_DOSES.filter((dose) => dose.status === filter);

  const selectedDose: SampleDose =
    SAMPLE_DOSES.find((dose) => dose.id === selectedDoseId) ?? SAMPLE_DOSES[0];

  const weeklyTotals = SAMPLE_WEEKLY_CHART.reduce(
    (acc, day) => ({
      taken: acc.taken + day.taken,
      notTaken: acc.notTaken + day.notTaken,
      noAnswer: acc.noAnswer + day.noAnswer,
    }),
    { taken: 0, notTaken: 0, noAnswer: 0 }
  );

  const chartData = SAMPLE_WEEKLY_CHART.map((row) => ({ ...row }));
  const inspectedDay = activeDay
    ? SAMPLE_WEEKLY_CHART.find((d) => d.day === activeDay) ?? null
    : null;

  const summaryText = `Weekly sample dose chart: ${weeklyTotals.taken} taken, ${weeklyTotals.notTaken} not taken, ${weeklyTotals.noAnswer} no answer across Monday to Sunday. ${SAMPLE_WEEKLY_CHART.map(
    (row) => `${row.fullDay}: ${row.taken} taken, ${row.notTaken} not taken, ${row.noAnswer} no answer`
  ).join('; ')}.`;

  const clearSeriesSelection = () => {
    setSelectedSeries(null);
    setChartResetKey((prev) => prev + 1);
  };

  return (
    <section
      id="dashboard"
      aria-labelledby="dashboard-heading"
      className="py-14 sm:py-20 bg-[#F3F1EB]"
    >
      <div className="max-w-5xl mx-auto px-4 sm:px-6">
        <ScrollReveal className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3 mb-7">
          <div>
            <p className="text-[12px] font-medium text-[#5E5B54] mb-1">
              Sample data
            </p>
            <h2
              id="dashboard-heading"
              className="text-[28px] sm:text-[36px] font-normal leading-[1.1] tracking-[-0.025em] text-[#141413]"
            >
              Daily family summary
            </h2>
          </div>

          <div
            role="group"
            aria-label="Filter sample doses by status"
            className="flex flex-wrap items-center gap-1.5"
          >
            {FILTER_OPTIONS.map((opt) => {
              const active = filter === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setFilter(opt.id)}
                  aria-pressed={active}
                  className={`relative min-h-[32px] px-3 rounded-full text-[12px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    active ? 'text-[#F3F1EB]' : 'yaadse-btn-soft'
                  }`}
                >
                  {active ? (
                    <motion.span
                      layoutId="preview-filter-pill"
                      transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                      className="absolute inset-0 rounded-full yaadse-btn-dark -z-0"
                    />
                  ) : null}
                  <span className="relative z-10">{opt.label}</span>
                </button>
              );
            })}
          </div>
        </ScrollReveal>

        {/* Sleek minimalist white dashboard window with layered depth */}
        <ScrollReveal delay={0.05}>
          <div className="rounded-2xl yaadse-card-elevated overflow-hidden">
            <div className="grid grid-cols-1 lg:grid-cols-12">
              {/* Compact dose rows */}
              <div className="lg:col-span-7 p-4 sm:p-5 border-b lg:border-b-0 lg:border-r border-[#141413]/8">
                <div className="flex items-center justify-between text-[12px] text-[#5E5B54] mb-3">
                  <span>Amma&apos;s doses · Sample data</span>
                  <span className="tabular-nums">{filteredDoses.length} shown</span>
                </div>

                <ul className="flex flex-col gap-2">
                  {filteredDoses.map((dose) => {
                    const isSelected = dose.id === selectedDose.id;
                    return (
                      <li key={dose.id}>
                        <motion.button
                          type="button"
                          whileTap={{ scale: 0.99 }}
                          onClick={() => setSelectedDoseId(dose.id)}
                          aria-current={isSelected ? 'true' : undefined}
                          className={`w-full text-left rounded-xl px-3.5 py-2.5 border transition-all cursor-pointer flex items-center justify-between gap-3 ${
                            isSelected
                              ? 'bg-[#F8F6F1] border-[#141413]/35 shadow-[0_2px_6px_-2px_rgba(20,20,19,0.1)]'
                              : 'bg-[#FFFFFF] border-[#141413]/8 hover:bg-[#F7F6F2]'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-x-2">
                              <span className="text-[13.5px] font-medium text-[#141413]">
                                {dose.medicine}
                              </span>
                              <span className="text-[12px] text-[#5E5B54] tabular-nums">
                                {dose.time}
                              </span>
                            </div>
                            <p className="text-[12px] text-[#5E5B54] truncate">
                              {dose.schedule}
                            </p>
                          </div>
                          <StatusBadge status={dose.status} />
                        </motion.button>
                      </li>
                    );
                  })}
                </ul>
              </div>

              {/* Compact call summary */}
              <div className="lg:col-span-5 p-4 sm:p-5 bg-[#FBFBF8] flex flex-col justify-between gap-3.5">
                <AnimatePresence mode="wait">
                  <motion.div
                    key={selectedDose.id}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -4 }}
                    transition={{ duration: 0.2, ease: YAADSE_EASE }}
                    className="flex flex-col justify-between gap-3.5 h-full"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-3">
                        <span className="text-[12px] text-[#5E5B54]">Call summary</span>
                        <StatusBadge status={selectedDose.status} />
                      </div>

                      <h3 className="text-[16px] font-medium text-[#141413]">
                        {selectedDose.medicine}
                      </h3>
                      <p className="text-[12px] text-[#5E5B54] mt-0.5 tabular-nums">
                        {selectedDose.time} · {selectedDose.attempts}{' '}
                        {selectedDose.attempts === 1 ? 'attempt' : 'attempts'}
                      </p>

                      <dl className="grid grid-cols-2 gap-2.5 mt-3 pt-3 border-t border-[#141413]/7 text-[12px]">
                        <div>
                          <dt className="text-[#5E5B54] inline-flex items-center gap-1">
                            <HugeiconsIcon icon={Clock01Icon} size={12} strokeWidth={1.8} aria-hidden="true" />
                            <span>Duration</span>
                          </dt>
                          <dd className="text-[#141413] font-medium tabular-nums mt-0.5">
                            {selectedDose.duration}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-[#5E5B54] inline-flex items-center gap-1">
                            <HugeiconsIcon icon={TranslateIcon} size={12} strokeWidth={1.8} aria-hidden="true" />
                            <span>Language</span>
                          </dt>
                          <dd className="text-[#141413] font-medium mt-0.5">
                            {selectedDose.language}
                          </dd>
                        </div>
                      </dl>

                      <div className="mt-3 pt-3 border-t border-[#141413]/7 text-[12px]">
                        <p className="text-[#5E5B54] inline-flex items-center gap-1">
                          <HugeiconsIcon icon={HeartCheckIcon} size={12} strokeWidth={1.8} aria-hidden="true" />
                          <span>Wellness check-in</span>
                        </p>
                        <p className="text-[13px] font-medium text-[#141413] mt-0.5">
                          {selectedDose.feeling}
                        </p>
                      </div>
                    </div>

                    <p className="rounded-xl bg-[#F3F1EB] p-3 text-[12.5px] text-[#141413] leading-relaxed">
                      {selectedDose.summary}
                    </p>
                  </motion.div>
                </AnimatePresence>
              </div>
            </div>

            {/* Interactive EvilCharts weekly bar chart */}
            <div className="px-4 py-4 sm:px-5 sm:py-5 border-t border-[#141413]/7 bg-[#FFFFFF]">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 mb-3">
                <div>
                  <p className="text-[13px] font-medium text-[#141413]">
                    Weekly overview <span className="text-[#5E5B54] font-normal">· Sample data</span>
                  </p>
                  <p className="text-[11.5px] text-[#5E5B54] mt-0.5">
                    Click a bar or legend item to highlight a status, or switch views.
                  </p>
                </div>

                <div
                  role="group"
                  aria-label="Chart layout"
                  className="inline-flex items-center rounded-full bg-[#F3F1EB] p-0.5 border border-[#141413]/8 self-start sm:self-auto"
                >
                  {(
                    [
                      { id: 'stacked', label: 'Stacked' },
                      { id: 'default', label: 'Grouped' },
                    ] as const
                  ).map((mode) => {
                    const isMode = stackMode === mode.id;
                    return (
                      <button
                        key={mode.id}
                        type="button"
                        onClick={() => setStackMode(mode.id)}
                        aria-pressed={isMode}
                        className={`relative px-3 py-1 rounded-full text-[11.5px] font-medium cursor-pointer transition-colors ${
                          isMode ? 'text-[#F3F1EB]' : 'text-[#5E5B54] hover:text-[#141413]'
                        }`}
                      >
                        {isMode ? (
                          <motion.span
                            layoutId="chart-mode-pill"
                            transition={{ type: 'spring', stiffness: 450, damping: 34 }}
                            className="absolute inset-0 rounded-full bg-[#141413]"
                          />
                        ) : null}
                        <span className="relative z-10">{mode.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <p className="sr-only">{summaryText}</p>

              <EvilBarChart
                key={`${stackMode}-${chartResetKey}`}
                data={chartData}
                config={LANDING_CHART_CONFIG}
                stackType={stackMode}
                barRadius={5}
                barGap={stackMode === 'stacked' ? 0 : 4}
                animationType="left-to-right"
                onSelectionChange={setSelectedSeries}
                className="h-[205px] sm:h-[225px] aspect-auto"
                chartProps={{
                  margin: { top: 6, right: 4, left: -24, bottom: 0 },
                  onMouseMove: (state: unknown) => {
                    const label =
                      state && typeof state === 'object' && 'activeLabel' in state
                        ? (state as { activeLabel?: unknown }).activeLabel
                        : null;
                    if (typeof label === 'string') {
                      setActiveDay(label);
                    }
                  },
                  onMouseLeave: () => setActiveDay(null),
                }}
              >
                <EvilBarChart.Grid stroke="#E6E3DA" strokeDasharray="3 3" vertical={false} />
                <EvilBarChart.XAxis
                  dataKey="day"
                  tick={{ fill: '#5E5B54', fontSize: 11.5 }}
                />
                <EvilBarChart.YAxis
                  allowDecimals={false}
                  tick={{ fill: '#5E5B54', fontSize: 11.5 }}
                />
                <EvilBarChart.Legend
                  isClickable
                  align="right"
                  verticalAlign="top"
                  variant="rounded-square"
                />
                <EvilBarChart.Tooltip roundness="xl" />
                <EvilBarChart.Bar
                  dataKey="taken"
                  isClickable
                  enableHoverHighlight
                  glowing={false}
                  radius={5}
                />
                <EvilBarChart.Bar
                  dataKey="notTaken"
                  isClickable
                  enableHoverHighlight
                  glowing={false}
                  radius={5}
                />
                <EvilBarChart.Bar
                  dataKey="noAnswer"
                  isClickable
                  enableHoverHighlight
                  glowing={false}
                  radius={5}
                />
              </EvilBarChart>

              {/* Interactive summary readout + day selector strip */}
              <div className="mt-3 pt-3 border-t border-[#141413]/7 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-[11.5px]">
                <div className="text-[#5E5B54] tabular-nums flex flex-wrap items-center gap-x-2 gap-y-1">
                  {inspectedDay ? (
                    <>
                      <span className="font-medium text-[#141413]">{inspectedDay.fullDay}:</span>
                      <span>{inspectedDay.taken} taken</span>
                      <span aria-hidden="true">·</span>
                      <span>{inspectedDay.notTaken} not taken</span>
                      <span aria-hidden="true">·</span>
                      <span>{inspectedDay.noAnswer} no answer</span>
                    </>
                  ) : (
                    <>
                      <span className="font-medium text-[#141413]">7-day totals:</span>
                      <span>{weeklyTotals.taken} taken</span>
                      <span aria-hidden="true">·</span>
                      <span>{weeklyTotals.notTaken} not taken</span>
                      <span aria-hidden="true">·</span>
                      <span>{weeklyTotals.noAnswer} no answer</span>
                    </>
                  )}

                  {selectedSeries ? (
                    <button
                      type="button"
                      onClick={clearSeriesSelection}
                      className="ml-1 text-[#141413] font-medium underline underline-offset-4 cursor-pointer"
                    >
                      Showing {SERIES_LABELS[selectedSeries] ?? selectedSeries} — reset
                    </button>
                  ) : null}
                </div>

                <div
                  role="group"
                  aria-label="Inspect a day"
                  className="flex items-center gap-1 flex-wrap"
                >
                  {SAMPLE_WEEKLY_CHART.map((day) => {
                    const isActive = activeDay === day.day;
                    return (
                      <button
                        key={day.day}
                        type="button"
                        onClick={() => setActiveDay(isActive ? null : day.day)}
                        aria-pressed={isActive}
                        className={`px-2 py-0.5 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
                          isActive
                            ? 'bg-[#141413] text-[#F3F1EB]'
                            : 'text-[#5E5B54] hover:bg-[#F3F1EB] hover:text-[#141413]'
                        }`}
                      >
                        {day.day}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </ScrollReveal>
      </div>
    </section>
  );
}

