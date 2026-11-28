import { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { format, parseISO } from 'date-fns';
import type { WeekPoint } from '../lib/calc';
import { formatHours, formatMoney } from '../lib/format';
import type { Settings } from '../core';
import { Segmented } from './ui';

type Metric = 'earnings' | 'hours';

function compact(value: number, metric: Metric): string {
  if (metric === 'hours') return `${Math.round(value)}h`;
  if (value >= 1000) return `£${(value / 1000).toFixed(1)}k`;
  return `£${Math.round(value)}`;
}

export function WeeklyChart({
  data,
  settings,
}: {
  data: WeekPoint[];
  settings: Settings;
}) {
  const [metric, setMetric] = useState<Metric>('earnings');

  const chartData = useMemo(
    () =>
      data.map((point) => ({
        ...point,
        label: format(parseISO(point.weekStart), 'd MMM'),
      })),
    [data],
  );

  return (
    <div>
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold tracking-tight text-ink">Last 8 weeks</h2>
          <p className="mt-0.5 text-xs text-muted">
            {metric === 'earnings' ? 'Gross earnings per week' : 'Paid hours per week'}
          </p>
        </div>
        <Segmented
          value={metric}
          onChange={setMetric}
          options={[
            { value: 'earnings', label: 'Earnings' },
            { value: 'hours', label: 'Hours' },
          ]}
        />
      </div>
      <div className="h-[236px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={chartData} margin={{ top: 8, right: 0, left: -20, bottom: 0 }} barCategoryGap="28%">
            <CartesianGrid vertical={false} stroke="rgb(var(--line))" strokeDasharray="3 3" />
            <XAxis
              dataKey="label"
              axisLine={false}
              tickLine={false}
              tick={{ fill: 'rgb(var(--muted))', fontSize: 11 }}
              dy={8}
            />
            <YAxis
              axisLine={false}
              tickLine={false}
              tick={{ fill: 'rgb(var(--muted))', fontSize: 11 }}
              tickFormatter={(value: number) => compact(value, metric)}
              width={52}
            />
            <Tooltip
              cursor={{ fill: 'rgb(var(--surface-2))', opacity: 0.55 }}
              content={({ active, payload }) => {
                const point = payload?.[0]?.payload as WeekPoint | undefined;
                if (!active || !point) return null;
                return (
                  <div className="rounded-xl border border-line bg-surface px-3 py-2 shadow-soft">
                    <div className="text-[11px] font-medium text-muted">
                      Week of {format(parseISO(point.weekStart), 'd MMM')}
                    </div>
                    <div className="mt-0.5 text-sm font-semibold text-ink">
                      {metric === 'earnings'
                        ? formatMoney(point.earnings, settings)
                        : formatHours(point.hours)}
                    </div>
                    <div className="text-[11px] text-muted">
                      {metric === 'earnings' ? formatHours(point.hours) : formatMoney(point.earnings, settings)}
                    </div>
                  </div>
                );
              }}
            />
            <Bar
              dataKey={metric}
              fill="rgb(var(--accent))"
              radius={[7, 7, 3, 3]}
              maxBarSize={34}
            />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
