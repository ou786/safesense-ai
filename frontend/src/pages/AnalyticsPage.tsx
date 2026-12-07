import { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Activity, ArrowDownRight, ArrowUpRight, Bell, Gauge, Radio, ShieldAlert } from 'lucide-react';

import { fetchTrends } from '../api';
import { EmptyState, ErrorBanner, LoadingRows, Panel, PanelHeader } from '../components/Panel';
import { usePolling } from '../hooks/usePolling';
import { RISK_COLORS, formatNumber } from '../lib/ui';
import { useChartPalette } from '../theme';
import type { RiskLevel } from '../types';

const WINDOWS = [
  { minutes: 30, bucket: 5, label: '30m' },
  { minutes: 60, bucket: 5, label: '1h' },
  { minutes: 180, bucket: 15, label: '3h' },
];

const RISK_LEVELS: RiskLevel[] = ['critical', 'high', 'medium', 'low'];

export function AnalyticsPage() {
  const [windowSize, setWindowSize] = useState(WINDOWS[1] ?? WINDOWS[0]!);
  const palette = useChartPalette();
  const trends = usePolling(
    () => fetchTrends(windowSize.minutes, windowSize.bucket),
    5_000,
    `${windowSize.minutes}`,
  );

  const rawPoints = trends.data?.points ?? [];
  const points = useMemo(
    () =>
      rawPoints.map((point) => ({
        ...point,
        avg_heart_rate: point.readings > 0 ? point.avg_heart_rate : null,
        avg_body_temperature: point.readings > 0 ? point.avg_body_temperature : null,
      })),
    [rawPoints],
  );

  const totals = useMemo(
    () =>
      rawPoints.reduce(
        (acc, point) => ({
          readings: acc.readings + point.readings,
          anomalies: acc.anomalies + point.anomalies,
          alerts: acc.alerts + point.alerts,
        }),
        { readings: 0, anomalies: 0, alerts: 0 },
      ),
    [rawPoints],
  );

  const pieData = useMemo(
    () =>
      RISK_LEVELS.map((level) => ({
        name: level,
        value: trends.data?.risk_distribution[level] ?? 0,
        color: RISK_COLORS[level],
      })).filter((entry) => entry.value > 0),
    [trends.data],
  );

  const riskTotal = pieData.reduce((sum, entry) => sum + entry.value, 0);
  const hasTelemetry = totals.readings > 0;

  const tooltipStyle = {
    backgroundColor: palette.tooltipBg,
    border: `1px solid ${palette.tooltipBorder}`,
    borderRadius: 12,
    fontSize: 12,
    color: palette.tooltipText,
    boxShadow: '0 12px 32px rgba(2, 6, 23, 0.18)',
  };

  const renderEmpty = (
    <EmptyState
      icon={Activity}
      title="No telemetry in this window"
      description="Start the IoT simulator to generate readings, then these charts will populate automatically."
    />
  );

  return (
    <div className="space-y-5">
      {trends.error ? <ErrorBanner message={trends.error} onRetry={trends.refresh} /> : null}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          <MetricChip icon={Radio} label="Readings" value={totals.readings} />
          <MetricChip icon={Bell} label="Alerts" value={totals.alerts} tone="rose" />
          <MetricChip icon={Activity} label="Anomalies" value={totals.anomalies} tone="amber" />
        </div>
        <div className="flex rounded-lg border border-slate-200 bg-white p-0.5 dark:border-slate-700 dark:bg-slate-900/60">
          {WINDOWS.map((item) => (
            <button
              key={item.minutes}
              type="button"
              onClick={() => setWindowSize(item)}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                windowSize.minutes === item.minutes
                  ? 'bg-slate-900 text-white dark:bg-cyan-500/15 dark:text-cyan-300'
                  : 'text-slate-500 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
        <Panel>
          <PanelHeader
            title="Heart rate trend"
            subtitle={`Average across all workers · ${windowSize.bucket}-minute buckets`}
            action={<TrendIcon value={points.at(-1)?.avg_heart_rate ?? null} previous={points.at(-2)?.avg_heart_rate ?? null} />}
          />
          {trends.loading ? (
            <LoadingRows rows={5} />
          ) : !hasTelemetry ? (
            renderEmpty
          ) : (
            <div className="h-64 w-full px-2 pb-4 pt-4">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={points} margin={{ top: 5, right: 18, left: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id="heartRateFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor={palette.heartRate} stopOpacity={0.35} />
                      <stop offset="100%" stopColor={palette.heartRate} stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke={palette.grid} vertical={false} />
                  <XAxis
                    dataKey="label"
                    tick={{ fill: palette.axis, fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                    interval="preserveStartEnd"
                    minTickGap={24}
                  />
                  <YAxis
                    domain={['dataMin - 8', 'dataMax + 8']}
                    tick={{ fill: palette.axis, fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                    width={38}
                    unit=""
                  />
                  <Tooltip
                    contentStyle={tooltipStyle}
                    formatter={(value) => [`${Number(value).toFixed(1)} bpm`, 'Avg heart rate']}
                    labelStyle={{ color: palette.tooltipText, fontWeight: 600 }}
                  />
                  <Area
                    type="monotone"
                    dataKey="avg_heart_rate"
                    stroke={palette.heartRate}
                    strokeWidth={2}
                    fill="url(#heartRateFill)"
                    connectNulls
                    dot={false}
                    activeDot={{ r: 3 }}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </Panel>

        <Panel>
          <PanelHeader
            title="Body temperature trend"
            subtitle={`Site-wide average · ${windowSize.bucket}-minute buckets`}
          />
          {trends.loading ? (
            <LoadingRows rows={5} />
          ) : !hasTelemetry ? (
            renderEmpty
          ) : (
            <div className="h-64 w-full px-2 pb-4 pt-4">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={points} margin={{ top: 5, right: 18, left: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id="temperatureFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor={palette.temperature} stopOpacity={0.35} />
                      <stop offset="100%" stopColor={palette.temperature} stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke={palette.grid} vertical={false} />
                  <XAxis
                    dataKey="label"
                    tick={{ fill: palette.axis, fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                    interval="preserveStartEnd"
                    minTickGap={24}
                  />
                  <YAxis
                    domain={['auto', 'auto']}
                    tick={{ fill: palette.axis, fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                    width={42}
                  />
                  <Tooltip
                    contentStyle={tooltipStyle}
                    formatter={(value) => [`${Number(value).toFixed(2)} °C`, 'Avg temperature']}
                    labelStyle={{ color: palette.tooltipText, fontWeight: 600 }}
                  />
                  <Area
                    type="monotone"
                    dataKey="avg_body_temperature"
                    stroke={palette.temperature}
                    strokeWidth={2}
                    fill="url(#temperatureFill)"
                    connectNulls
                    dot={false}
                    activeDot={{ r: 3 }}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </Panel>

        <Panel>
          <PanelHeader title="Anomaly distribution" subtitle="Risk mix of readings · last 24 hours" />
          {trends.loading ? (
            <LoadingRows rows={5} />
          ) : pieData.length === 0 ? (
            <EmptyState
              icon={ShieldAlert}
              title="No readings recorded"
              description="Risk distribution appears once telemetry has been ingested."
            />
          ) : (
            <div className="flex h-64 flex-col items-center justify-center gap-2 px-4 pb-4 sm:flex-row">
              <div className="relative h-52 w-full max-w-[260px]">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={pieData}
                      dataKey="value"
                      nameKey="name"
                      innerRadius={58}
                      outerRadius={86}
                      paddingAngle={2}
                      stroke="none"
                    >
                      {pieData.map((entry) => (
                        <Cell key={entry.name} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={tooltipStyle}
                      formatter={(value, name) => [`${value} readings`, String(name)]}
                    />
                  </PieChart>
                </ResponsiveContainer>
                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                  <span className="font-mono text-xl font-semibold text-slate-900 dark:text-white">
                    {riskTotal}
                  </span>
                  <span className="text-[10px] uppercase tracking-wider text-slate-500">readings</span>
                </div>
              </div>
              <ul className="grid w-full max-w-[220px] grid-cols-2 gap-2 sm:grid-cols-1">
                {pieData.map((entry) => (
                  <li key={entry.name} className="flex items-center justify-between gap-3 text-xs">
                    <span className="flex items-center gap-2 capitalize text-slate-600 dark:text-slate-300">
                      <span
                        className="h-2 w-2 rounded-full"
                        style={{ backgroundColor: entry.color }}
                        aria-hidden
                      />
                      {entry.name}
                    </span>
                    <span className="font-mono tabular-nums text-slate-500">{entry.value}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </Panel>

        <Panel>
          <PanelHeader title="Alerts over time" subtitle="Alerts vs ML anomalies per bucket" />
          {trends.loading ? (
            <LoadingRows rows={5} />
          ) : !hasTelemetry ? (
            renderEmpty
          ) : (
            <div className="h-64 w-full px-2 pb-4 pt-4">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={points} margin={{ top: 5, right: 18, left: 0, bottom: 0 }} barGap={2}>
                  <CartesianGrid strokeDasharray="3 3" stroke={palette.grid} vertical={false} />
                  <XAxis
                    dataKey="label"
                    tick={{ fill: palette.axis, fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                    interval="preserveStartEnd"
                    minTickGap={24}
                  />
                  <YAxis
                    allowDecimals={false}
                    tick={{ fill: palette.axis, fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                    width={30}
                  />
                  <Tooltip contentStyle={tooltipStyle} cursor={{ fill: palette.grid, opacity: 0.35 }} />
                  <Legend wrapperStyle={{ fontSize: 11, color: palette.axis }} />
                  <Bar
                    dataKey="alerts"
                    name="Alerts"
                    fill={palette.alerts}
                    radius={[4, 4, 0, 0]}
                    maxBarSize={22}
                  />
                  <Bar
                    dataKey="anomalies"
                    name="ML anomalies"
                    fill={palette.anomalies}
                    radius={[4, 4, 0, 0]}
                    maxBarSize={22}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </Panel>
      </div>

      <p className="px-1 text-[11px] leading-relaxed text-slate-500">
        Averages are computed per {windowSize.bucket}-minute bucket from stored telemetry. Charts
        use live backend data and refresh every 5 seconds; empty buckets are left as gaps rather
        than zeroes so outages remain visible.
      </p>
    </div>
  );
}

function MetricChip({
  icon: Icon,
  label,
  value,
  tone = 'neutral',
}: {
  icon: typeof Activity;
  label: string;
  value: number;
  tone?: 'neutral' | 'rose' | 'amber';
}) {
  const tones = {
    neutral: 'text-slate-500 dark:text-slate-300',
    rose: 'text-rose-600 dark:text-rose-400',
    amber: 'text-amber-600 dark:text-amber-400',
  };
  return (
    <span className="chip border-slate-200 bg-white text-slate-500 dark:border-slate-800 dark:bg-slate-900/60">
      <Icon size={12} className={tones[tone]} aria-hidden />
      <span className="text-slate-500 dark:text-slate-400">{label}</span>
      <span className={`font-mono tabular-nums ${tones[tone]}`}>{value}</span>
    </span>
  );
}

function TrendIcon({ value, previous }: { value: number | null; previous: number | null }) {
  if (value === null || previous === null || value === previous) {
    return (
      <span className="flex items-center gap-1 text-[11px] text-slate-500">
        <Gauge size={13} aria-hidden />
        {formatNumber(value, 1)} bpm now
      </span>
    );
  }
  const up = value > previous;
  return (
    <span
      className={`flex items-center gap-1 text-[11px] font-medium ${
        up ? 'text-amber-600 dark:text-amber-400' : 'text-emerald-600 dark:text-emerald-400'
      }`}
    >
      {up ? <ArrowUpRight size={13} aria-hidden /> : <ArrowDownRight size={13} aria-hidden />}
      {formatNumber(value, 1)} bpm now
    </span>
  );
}
