import { EvilBarChart } from '@/components/evilcharts/charts/recharts-bar-chart';
import type { ChartConfig } from '@/components/evilcharts/ui/recharts-chart';

interface DashboardPreviewChartProps {
  chartResetKey: number;
  chartData: Record<string, unknown>[];
  config: ChartConfig;
  selectedSeries: string | null;
  onSelectionChange: (key: string | null) => void;
  onHoverDay: (day: string | null) => void;
}

export default function DashboardPreviewChart({
  chartResetKey,
  chartData,
  config,
  selectedSeries,
  onSelectionChange,
  onHoverDay,
}: DashboardPreviewChartProps) {
  return (
    <EvilBarChart
      key={chartResetKey}
      data={chartData}
      config={config}
      stackType="stacked"
      barRadius={4}
      barGap={0}
      barCategoryGap={28}
      animationType={chartResetKey === 0 ? 'left-to-right' : 'none'}
      defaultSelectedDataKey={selectedSeries}
      onSelectionChange={onSelectionChange}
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
            onHoverDay(label);
          }
        },
        onMouseLeave: () => onHoverDay(null),
      }}
    >
      <EvilBarChart.Grid stroke="#ECE9E1" strokeDasharray="3 4" vertical={false} />
      <EvilBarChart.XAxis dataKey="day" tick={{ fill: '#5E5B54', fontSize: 11.5 }} />
      <EvilBarChart.YAxis allowDecimals={false} tick={{ fill: '#5E5B54', fontSize: 11.5 }} />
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
  );
}
