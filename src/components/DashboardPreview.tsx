import { useState } from 'react';
import { LayoutGroup, motion, AnimatePresence } from 'motion/react';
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
import { ScrollReveal, SPRING_SNAPPY, YAADSE_EASE } from './Reveal';

type FilterOption = 'all' | 'taken' | 'not_taken' | 'no_answer';

const FILTER_OPTIONS: { id: FilterOption; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'taken', label: 'Taken' },
  { id: 'not_taken', label: 'Not taken' },
  { id: 'no_answer', label: 'No answer' },
];

const LANDING_CHART_CONFIG = {
  taken: {
    label: 'Taken',
    colors: { light: ['#68ABF0', '#96C9F7'] },
  },
  notTaken: {
    label: 'Not taken',
    colors: { light: ['#F26B45', '#F99D81'] },
  },
  noAnswer: {
    label: 'No answer',
    colors: { light: ['#C6B231', '#E0D475'] },
  },
} satisfies ChartConfig;

const SERIES_META = [
  { key: 'taken', label: 'Taken', dot: 'bg-[#83BEF8]', accent: 'text-[#1E5C99]' },
  { key: 'notTaken', label: 'Not taken', dot: 'bg-[#FF7850]', accent: 'text-[#B93A18]' },
  { key: 'noAnswer', label: 'No answer', dot: 'bg-[#CFBD3D]', accent: 'text-[#6E5F04]' },
] as const;

const SERIES_LABELS: Record<string, string> = {
  taken: 'Taken',
  notTaken: 'Not taken',
  noAnswer: 'No answer',
};

export function DashboardPreview() {
  const [filter, setFilter] = useState<FilterOption>('all');
  const [selectedDoseId, setSelectedDoseId] = useState<string>(SAMPLE_DOSES[1].id);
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
      className="py-10 sm:py-20 bg-[#F3F1EB]"
    >
      <div className="max-w-5xl mx-auto px-4 sm:px-6">
        <ScrollReveal className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3 mb-5 sm:mb-7">
          <div>
            <h2
              id="dashboard-heading"
              className="text-[24px] sm:text-[36px] font-normal leading-[1.1] tracking-[-0.025em] text-[#141413]"
            >
              Daily family summary
            </h2>
          </div>

          <LayoutGroup id="preview-dose-filters">
            <div
              role="group"
              aria-label="Filter doses by status"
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
                    className={`relative min-h-[32px] px-3 rounded-full text-[12px] font-medium cursor-pointer whitespace-nowrap border ${
                      active
                        ? 'text-[#F3F1EB] border-[#141413]'
                        : 'text-[#141413] bg-[#FFFFFF] border-[#141413]/11 hover:bg-[#EAE7DF]'
                    } transition-colors duration-150`}
                  >
                    {active ? (
                      <motion.span
                        layoutId="preview-filter-pill"
                        aria-hidden="true"
                        transition={{ type: 'spring', stiffness: 460, damping: 36, mass: 0.7 }}
                        className="absolute -inset-[1px] rounded-full bg-[#141413] pointer-events-none"
                      />
                    ) : null}
                    <span className="relative z-10">{opt.label}</span>
                  </button>
                );
              })}
            </div>
          </LayoutGroup>
        </ScrollReveal>

        {/* Sleek minimalist white dashboard window with layered depth */}
        <ScrollReveal delay={0.05}>
          <div className="rounded-2xl yaadse-card-elevated overflow-hidden">
            <div className="grid grid-cols-1 lg:grid-cols-12">
              {/* Compact dose rows */}
              <div className="lg:col-span-7 p-4 sm:p-5 border-b lg:border-b-0 lg:border-r border-[#141413]/8">
                <div className="flex items-center justify-between text-[12px] text-[#5E5B54] mb-3">
                  <span>Amma&apos;s doses</span>
                  <span className="tabular-nums">{filteredDoses.length} shown</span>
                </div>

                <ul className="flex flex-col gap-2">
                  <AnimatePresence initial={false}>
                    {filteredDoses.map((dose) => {
                      const isSelected = dose.id === selectedDose.id;
                      return (
                        <motion.li
                          key={dose.id}
                          initial={{ opacity: 0, y: 6 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: -4 }}
                          transition={{ duration: 0.16, ease: YAADSE_EASE }}
                        >
                          <motion.button
                            type="button"
                            whileHover={{ x: 2 }}
                            whileTap={{ scale: 0.99 }}
                            transition={{ duration: 0.14 }}
                            onClick={() => setSelectedDoseId(dose.id)}
                            aria-current={isSelected ? 'true' : undefined}
                            className={`w-full text-left rounded-xl px-3.5 py-2.5 border transition-colors cursor-pointer flex items-center justify-between gap-3 ${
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
                        </motion.li>
                      );
                    })}
                  </AnimatePresence>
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
            <div className="px-3 py-4 sm:px-6 sm:py-6 border-t border-[#141413]/7 bg-[#FAF9F5]">
              <div className="mb-4">
                <p className="text-[14px] font-medium text-[#141413] leading-snug">
                  Weekly dose overview
                </p>
                <p className="text-[12px] text-[#5E5B54] mt-0.5">
                  {inspectedDay
                    ? `Showing ${inspectedDay.fullDay} counts — hover or pick another day below.`
                    : 'Select any metric or bar to focus on a single call outcome.'}
                </p>
              </div>

              {/* Compact interactive KPI legend strip */}
              <div className="grid grid-cols-3 gap-2 sm:gap-3 mb-4">
                {SERIES_META.map((series) => {
                  const value = inspectedDay
                    ? inspectedDay[series.key]
                    : weeklyTotals[series.key];
                  const isFocused = selectedSeries === series.key;
                  const isDimmed = selectedSeries !== null && !isFocused;

                  return (
                    <motion.button
                      key={series.key}
                      type="button"
                      whileTap={{ scale: 0.975 }}
                      onClick={() => {
                        setSelectedSeries(isFocused ? null : series.key);
                        setChartResetKey((prev) => prev + 1);
                      }}
                      aria-pressed={isFocused}
                      className={`text-left rounded-xl px-2.5 py-2 sm:px-4 sm:py-3 border transition-[background-color,border-color,box-shadow,opacity] duration-150 cursor-pointer ${
                        isFocused
                          ? 'bg-[#FFFFFF] border-[#141413]/35 shadow-[0_4px_12px_-6px_rgba(20,20,19,0.16)]'
                          : 'bg-[#FFFFFF]/80 border-[#141413]/8 hover:bg-[#FFFFFF] hover:border-[#141413]/18'
                      } ${isDimmed ? 'opacity-50' : 'opacity-100'}`}
                    >
                      <div className="flex items-center gap-1.5 text-[11px] sm:text-[11.5px] font-medium text-[#5E5B54]">
                        <span
                          aria-hidden="true"
                          className={`w-2 h-2 rounded-full shrink-0 ${series.dot}`}
                        />
                        <span className="truncate">{series.label}</span>
                      </div>
                      <p
                        key={`${series.key}-${value}`}
                        className="soft-pop mt-1 text-[18px] sm:text-[24px] font-normal leading-none tracking-[-0.03em] text-[#141413] tabular-nums"
                      >
                        {value}
                        <span className="text-[11px] font-normal text-[#5E5B54] ml-1.5 hidden sm:inline">
                          {inspectedDay ? 'today' : 'doses'}
                        </span>
                      </p>
                    </motion.button>
                  );
                })}
              </div>

              <p className="sr-only">{summaryText}</p>

              {/* Framed chart canvas */}
              <div className="rounded-xl bg-[#FFFFFF] border border-[#141413]/8 px-2.5 pt-4 pb-2 sm:px-4 sm:pt-5 sm:pb-3">
                <EvilBarChart
                  key={chartResetKey}
                  data={chartData}
                  config={LANDING_CHART_CONFIG}
                  stackType="stacked"
                  barRadius={4}
                  barGap={0}
                  barCategoryGap={28}
                  animationType={chartResetKey === 0 ? 'left-to-right' : 'none'}
                  defaultSelectedDataKey={selectedSeries}
                  onSelectionChange={setSelectedSeries}
                  className="h-[188px] sm:h-[240px] aspect-auto"
                  chartProps={{
                    barSize: 32,
                    margin: { top: 8, right: 8, left: -24, bottom: 2 },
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
                  <EvilBarChart.Grid stroke="#ECE9E1" strokeDasharray="3 4" vertical={false} />
                  <EvilBarChart.XAxis
                    dataKey="day"
                    tick={{ fill: '#5E5B54', fontSize: 11.5 }}
                  />
                  <EvilBarChart.YAxis
                    allowDecimals={false}
                    tick={{ fill: '#5E5B54', fontSize: 11.5 }}
                  />
                  <EvilBarChart.Tooltip roundness="xl" />
                  <EvilBarChart.Bar
                    dataKey="taken"
                    isClickable
                    enableHoverHighlight
                    glowing={false}
                    radius={4}
                  />
                  <EvilBarChart.Bar
                    dataKey="notTaken"
                    isClickable
                    enableHoverHighlight
                    glowing={false}
                    radius={4}
                  />
                  <EvilBarChart.Bar
                    dataKey="noAnswer"
                    isClickable
                    enableHoverHighlight
                    glowing={false}
                    radius={4}
                  />
                </EvilBarChart>
              </div>

              {/* Quiet day inspector strip */}
              <div className="mt-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-[11.5px]">
                <div className="text-[#5E5B54] flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span className="font-medium text-[#141413]">
                    {inspectedDay ? inspectedDay.fullDay : 'All 7 days'}
                  </span>
                  {selectedSeries ? (
                    <button
                      type="button"
                      onClick={clearSeriesSelection}
                      className="text-[#141413] font-medium underline underline-offset-4 cursor-pointer"
                    >
                      Filtered: {SERIES_LABELS[selectedSeries] ?? selectedSeries} — reset
                    </button>
                  ) : (
                    <span>· Tap a day to inspect</span>
                  )}
                </div>

                <LayoutGroup id="preview-day-inspector">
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
                          className={`relative px-2.5 py-1 rounded-full text-[11px] font-medium transition-colors duration-150 cursor-pointer ${
                            isActive
                              ? 'text-[#F3F1EB]'
                              : 'text-[#5E5B54] hover:bg-[#ECE9E1] hover:text-[#141413]'
                          }`}
                        >
                          {isActive ? (
                            <motion.span
                              layoutId="preview-day-pill"
                              transition={SPRING_SNAPPY}
                              className="absolute inset-0 rounded-full bg-[#141413] pointer-events-none"
                            />
                          ) : null}
                          <span className="relative z-10">{day.day}</span>
                        </button>
                      );
                    })}
                  </div>
                </LayoutGroup>
              </div>
            </div>
          </div>
        </ScrollReveal>
      </div>
    </section>
  );
}

