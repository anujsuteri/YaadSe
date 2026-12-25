import { EvilBarChart } from '@/components/evilcharts/charts/recharts-bar-chart';
import type { ChartConfig } from '@/components/evilcharts/ui/recharts-chart';
import type { WeeklyAdherenceRow } from '../../data/dashboard';

interface DashboardWeeklyChartProps {
  data: WeeklyAdherenceRow[];
}

const CHART_CONFIG = {
  taken_count: {
    label: 'Taken',
    colors: { light: ['#83BEF8'] },
  },
  missed_count: {
    label: 'Missed',
    colors: { light: ['#FF7850'] },
  },
} satisfies ChartConfig;

export function DashboardWeeklyChart({ data }: DashboardWeeklyChartProps) {
  const totals = data.reduce(
    (acc, row) => ({
      taken: acc.taken + row.taken_count,
      missed: acc.missed + row.missed_count,
    }),
    { taken: 0, missed: 0 }
  );

  const summaryText = `Weekly summary from Monday to Sunday: ${totals.taken} doses taken and ${totals.missed} doses missed. ${data
    .map((row) => `${row.day_full}: ${row.taken_count} taken, ${row.missed_count} missed`)
    .join('; ')}.`;

  const chartData = data.map((row) => ({ ...row }));

  return (
    <div className="rounded-2xl bg-[#FFFFFF] border border-[#141413]/8 p-5 sm:p-6">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-2 mb-4">
        <div>
          <h2 className="text-[20px] sm:text-[22px] font-normal text-[#141413] leading-snug">
            This week
          </h2>
          <p className="text-[14px] text-[#5E5B54] mt-0.5 tabular-nums">
            {totals.taken} taken · {totals.missed} missed · Sample data
          </p>
        </div>
      </div>

      {/* Screen-reader text summary of the weekly chart */}
      <p className="sr-only">{summaryText}</p>

      <EvilBarChart
        data={chartData}
        config={CHART_CONFIG}
        barRadius={6}
        barGap={6}
        animationType="none"
        className="h-[220px] sm:h-[250px] aspect-auto"
        chartProps={{
          margin: { top: 4, right: 4, left: -24, bottom: 0 },
        }}
      >
        <EvilBarChart.Grid stroke="#E6E3DA" strokeDasharray="3 3" vertical={false} />
        <EvilBarChart.XAxis
          dataKey="day_short"
          tick={{ fill: '#5E5B54', fontSize: 12 }}
        />
        <EvilBarChart.YAxis
          allowDecimals={false}
          tick={{ fill: '#5E5B54', fontSize: 12 }}
        />
        <EvilBarChart.Legend
          align="right"
          verticalAlign="top"
          variant="rounded-square"
        />
        <EvilBarChart.Tooltip roundness="xl" />
        <EvilBarChart.Bar
          dataKey="taken_count"
          animationType="none"
          glowing={false}
          radius={6}
        />
        <EvilBarChart.Bar
          dataKey="missed_count"
          animationType="none"
          glowing={false}
          radius={6}
        />
      </EvilBarChart>
    </div>
  );
}
