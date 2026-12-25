import { useState } from 'react';
import { HugeiconsIcon } from '@hugeicons/react';
import {
  CheckmarkCircle02Icon,
  CancelCircleIcon,
  CallMissed01Icon,
  Clock01Icon,
  TranslateIcon,
  HeartCheckIcon,
} from '@hugeicons/core-free-icons';
import {
  SAMPLE_DOSES,
  SAMPLE_WEEKLY_CHART,
  type SampleDose,
} from '../data/content';
import { StatusBadge } from './StatusBadge';

type FilterOption = 'all' | 'taken' | 'not_taken' | 'no_answer';

const FILTER_OPTIONS: { id: FilterOption; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'taken', label: 'Taken' },
  { id: 'not_taken', label: 'Not taken' },
  { id: 'no_answer', label: 'No answer' },
];

export function DashboardPreview() {
  const [filter, setFilter] = useState<FilterOption>('all');
  const [selectedDoseId, setSelectedDoseId] = useState<string>(SAMPLE_DOSES[1].id);

  const filteredDoses =
    filter === 'all'
      ? SAMPLE_DOSES
      : SAMPLE_DOSES.filter((dose) => dose.status === filter);

  const selectedDose: SampleDose =
    SAMPLE_DOSES.find((dose) => dose.id === selectedDoseId) ?? SAMPLE_DOSES[0];

  const maxTotal = Math.max(
    ...SAMPLE_WEEKLY_CHART.map((d) => d.taken + d.notTaken + d.noAnswer),
    4
  );

  const weeklyTotals = SAMPLE_WEEKLY_CHART.reduce(
    (acc, day) => ({
      taken: acc.taken + day.taken,
      notTaken: acc.notTaken + day.notTaken,
      noAnswer: acc.noAnswer + day.noAnswer,
    }),
    { taken: 0, notTaken: 0, noAnswer: 0 }
  );

  return (
    <section
      id="dashboard"
      aria-labelledby="dashboard-heading"
      className="py-14 sm:py-20 bg-[#F3F1EB]"
    >
      <div className="max-w-5xl mx-auto px-4 sm:px-6">
        <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3 mb-7">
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
                  className={`min-h-[34px] px-3 rounded-full text-[12px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-[#141413] text-[#F3F1EB]'
                      : 'bg-[#E6E3DA] text-[#141413] hover:bg-[#DBD6C9]'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Sleek minimalist white dashboard window */}
        <div className="rounded-2xl bg-[#FFFFFF] border border-[#141413]/8 shadow-[0_12px_32px_rgba(20,20,19,0.05)] overflow-hidden">
          <div className="grid grid-cols-1 lg:grid-cols-12">
            {/* Compact dose rows */}
            <div className="lg:col-span-7 p-4 sm:p-5 border-b lg:border-b-0 lg:border-r border-[#141413]/7">
              <div className="flex items-center justify-between text-[12px] text-[#5E5B54] mb-3">
                <span>Amma&apos;s doses · Sample data</span>
                <span className="tabular-nums">{filteredDoses.length} shown</span>
              </div>

              <ul className="flex flex-col gap-2">
                {filteredDoses.map((dose) => {
                  const isSelected = dose.id === selectedDose.id;
                  return (
                    <li key={dose.id}>
                      <button
                        type="button"
                        onClick={() => setSelectedDoseId(dose.id)}
                        aria-current={isSelected ? 'true' : undefined}
                        className={`w-full text-left rounded-xl px-3.5 py-3 border transition-colors cursor-pointer flex items-center justify-between gap-3 ${
                          isSelected
                            ? 'bg-[#FBFBF8] border-[#141413]/45'
                            : 'bg-[#FFFFFF] border-[#141413]/7 hover:bg-[#F7F6F2]'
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
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>

            {/* Compact call summary */}
            <div className="lg:col-span-5 p-4 sm:p-5 bg-[#FBFBF8] flex flex-col justify-between gap-3.5">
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
            </div>
          </div>

          {/* Slim minimalist weekly bar chart using exact brand sheet colors */}
          <div className="px-4 py-4 sm:px-5 sm:py-5 border-t border-[#141413]/7 bg-[#FFFFFF]">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 mb-4">
              <p className="text-[13px] font-medium text-[#141413]">
                Weekly overview <span className="text-[#5E5B54] font-normal">· Sample data</span>
              </p>

              <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1 text-[11.5px] text-[#141413] tabular-nums">
                <span className="inline-flex items-center gap-1">
                  <span className="w-2.5 h-2.5 rounded-[3px] bg-[#CFBD3D] shrink-0" aria-hidden="true" />
                  <HugeiconsIcon icon={CheckmarkCircle02Icon} size={12} strokeWidth={1.8} className="text-[#4D4508]" aria-hidden="true" />
                  <span>Taken ({weeklyTotals.taken})</span>
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="w-2.5 h-2.5 rounded-[3px] bg-[#FF7850] shrink-0" aria-hidden="true" />
                  <HugeiconsIcon icon={CancelCircleIcon} size={12} strokeWidth={1.8} className="text-[#8F2D14]" aria-hidden="true" />
                  <span>Not taken ({weeklyTotals.notTaken})</span>
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="w-2.5 h-2.5 rounded-[3px] bg-[#83BEF8] shrink-0" aria-hidden="true" />
                  <HugeiconsIcon icon={CallMissed01Icon} size={12} strokeWidth={1.8} className="text-[#1B426E]" aria-hidden="true" />
                  <span>No answer ({weeklyTotals.noAnswer})</span>
                </span>
              </div>
            </div>

            <div
              role="img"
              aria-label={`Weekly sample dose bar chart: ${weeklyTotals.taken} taken, ${weeklyTotals.notTaken} not taken, ${weeklyTotals.noAnswer} no answer across Monday to Sunday.`}
              className="grid grid-cols-7 gap-1.5 sm:gap-3 items-end"
            >
              {SAMPLE_WEEKLY_CHART.map((day) => {
                const takenPct = (day.taken / maxTotal) * 100;
                const notTakenPct = (day.notTaken / maxTotal) * 100;
                const noAnswerPct = (day.noAnswer / maxTotal) * 100;

                return (
                  <div
                    key={day.day}
                    className="flex flex-col items-center gap-1.5 min-w-0"
                    title={`${day.fullDay}: ${day.taken} Taken, ${day.notTaken} Not taken, ${day.noAnswer} No answer`}
                  >
                    <div className="w-full max-w-[44px] h-[96px] sm:h-[112px] rounded-lg bg-[#F3F1EB] p-1 flex flex-col justify-end gap-0.5">
                      {day.noAnswer > 0 ? (
                        <div
                          style={{ height: `${noAnswerPct}%` }}
                          className="w-full rounded-[4px] bg-[#83BEF8] min-h-[14px] flex items-center justify-center text-[10px] font-medium text-[#141413] tabular-nums"
                        >
                          {day.noAnswer}
                        </div>
                      ) : null}
                      {day.notTaken > 0 ? (
                        <div
                          style={{ height: `${notTakenPct}%` }}
                          className="w-full rounded-[4px] bg-[#FF7850] min-h-[14px] flex items-center justify-center text-[10px] font-medium text-[#141413] tabular-nums"
                        >
                          {day.notTaken}
                        </div>
                      ) : null}
                      {day.taken > 0 ? (
                        <div
                          style={{ height: `${takenPct}%` }}
                          className="w-full rounded-[4px] bg-[#CFBD3D] min-h-[14px] flex items-center justify-center text-[10px] font-medium text-[#141413] tabular-nums"
                        >
                          {day.taken}
                        </div>
                      ) : null}
                    </div>
                    <span className="text-[11px] text-[#5E5B54] leading-none">
                      {day.day}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
