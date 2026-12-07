import {
  Activity,
  ArrowRight,
  Bell,
  Radio,
  ShieldAlert,
  Thermometer,
  Users,
  HeartPulse,
} from 'lucide-react';

import { fetchAlerts, fetchLatestTelemetry, fetchOverview } from '../api';
import { RiskBadge } from '../components/Badges';
import { EmptyState, ErrorBanner, LoadingRows, LiveDot, Panel, PanelHeader } from '../components/Panel';
import { StatCard } from '../components/StatCard';
import { usePolling } from '../hooks/usePolling';
import { ALERT_TYPE_LABELS, formatNumber, formatRelativeTime, isRecent } from '../lib/ui';
import type { PageKey } from '../types';

export function OverviewPage({ onNavigate }: { onNavigate: (page: PageKey) => void }) {
  const overview = usePolling(fetchOverview, 5_000);
  const latest = usePolling(fetchLatestTelemetry, 5_000);
  const alerts = usePolling(() => fetchAlerts({ limit: 5 }), 5_000);

  const data = overview.data;
  const latestRows = (latest.data ?? []).slice(0, 6);

  return (
    <div className="space-y-5">
      {overview.error ? <ErrorBanner message={overview.error} onRetry={overview.refresh} /> : null}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <StatCard
          label="Total workers"
          value={data?.total_workers ?? 0}
          hint="Registered on site"
          icon={Users}
          tone="neutral"
          loading={overview.loading}
        />
        <StatCard
          label="Active workers"
          value={data?.active_workers ?? 0}
          hint="Reading in last 2 min"
          icon={Radio}
          tone="emerald"
          loading={overview.loading}
        />
        <StatCard
          label="Total alerts"
          value={data?.total_alerts ?? 0}
          hint="All recorded incidents"
          icon={Bell}
          tone="amber"
          loading={overview.loading}
        />
        <StatCard
          label="Critical alerts"
          value={data?.critical_alerts ?? 0}
          hint="Unresolved, needs action"
          icon={ShieldAlert}
          tone="rose"
          loading={overview.loading}
        />
        <StatCard
          label="Anomalies (24h)"
          value={data?.anomalies_detected ?? 0}
          hint="Flagged by Isolation Forest"
          icon={Activity}
          tone="sky"
          loading={overview.loading}
        />
      </div>

      <div className="panel grid grid-cols-2 divide-slate-200/80 px-2 py-4 sm:grid-cols-4 sm:divide-x dark:divide-slate-800/80">
        <div className="px-4">
          <p className="field-label flex items-center gap-1.5">
            <HeartPulse size={13} aria-hidden /> Avg heart rate
          </p>
          <p className="metric mt-1 text-lg font-semibold">
            {formatNumber(data?.avg_heart_rate ?? null, 1)}{' '}
            <span className="text-[11px] font-normal text-slate-500">bpm · 15m</span>
          </p>
        </div>
        <div className="px-4">
          <p className="field-label flex items-center gap-1.5">
            <Thermometer size={13} aria-hidden /> Avg temperature
          </p>
          <p className="metric mt-1 text-lg font-semibold">
            {formatNumber(data?.avg_body_temperature ?? null, 2)}{' '}
            <span className="text-[11px] font-normal text-slate-500">°C · 15m</span>
          </p>
        </div>
        <div className="px-4">
          <p className="field-label">Readings (24h)</p>
          <p className="metric mt-1 text-lg font-semibold">{data?.readings_24h ?? 0}</p>
        </div>
        <div className="px-4">
          <p className="field-label">Open alerts</p>
          <p className="metric mt-1 text-lg font-semibold">{data?.open_alerts ?? 0}</p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-5">
        <Panel className="xl:col-span-3">
          <PanelHeader
            title="Live workforce"
            subtitle="Highest risk workers, updated every 5 seconds"
            action={
              <button
                type="button"
                onClick={() => onNavigate('live')}
                className="btn btn-ghost"
              >
                Open monitor
                <ArrowRight size={13} aria-hidden />
              </button>
            }
          />
          {latest.error ? (
            <div className="p-4">
              <ErrorBanner message={latest.error} onRetry={latest.refresh} />
            </div>
          ) : latest.loading ? (
            <LoadingRows rows={5} />
          ) : latestRows.length === 0 ? (
            <EmptyState
              icon={Radio}
              title="No telemetry yet"
              description="Start the IoT simulator (npm run sim) to stream wearable readings for the workforce."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-[10px] uppercase tracking-[0.14em] text-slate-400">
                    <th className="px-5 py-2.5 font-semibold">Worker</th>
                    <th className="px-3 py-2.5 font-semibold">Heart rate</th>
                    <th className="px-3 py-2.5 font-semibold">Temp</th>
                    <th className="px-3 py-2.5 font-semibold">Risk</th>
                    <th className="px-5 py-2.5 text-right font-semibold">Last seen</th>
                  </tr>
                </thead>
                <tbody>
                  {latestRows.map((row) => (
                    <tr key={row.worker_id} className="table-row">
                      <td className="px-5 py-3">
                        <p className="font-medium text-slate-800 dark:text-slate-100">
                          {row.worker_name}
                        </p>
                        <p className="text-[11px] text-slate-500">{row.department}</p>
                      </td>
                      <td className="px-3 py-3 font-mono tabular-nums text-slate-600 dark:text-slate-300">
                        {row.heart_rate.toFixed(0)} <span className="text-[10px] text-slate-500">bpm</span>
                      </td>
                      <td className="px-3 py-3 font-mono tabular-nums text-slate-600 dark:text-slate-300">
                        {row.body_temperature.toFixed(1)} <span className="text-[10px] text-slate-500">°C</span>
                      </td>
                      <td className="px-3 py-3">
                        <RiskBadge level={row.risk_level} />
                      </td>
                      <td className="px-5 py-3 text-right">
                        <span className="flex items-center justify-end gap-1.5 text-[11px] text-slate-500">
                          {isRecent(row.created_at) ? <LiveDot /> : null}
                          {formatRelativeTime(row.created_at)}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>

        <Panel className="xl:col-span-2">
          <PanelHeader
            title="Recent alerts"
            subtitle="Latest incidents raised by the pipeline"
            action={
              <button type="button" onClick={() => onNavigate('alerts')} className="btn btn-ghost">
                All alerts
              </button>
            }
          />
          {alerts.error ? (
            <div className="p-4">
              <ErrorBanner message={alerts.error} onRetry={alerts.refresh} />
            </div>
          ) : alerts.loading ? (
            <LoadingRows rows={4} />
          ) : (alerts.data ?? []).length === 0 ? (
            <EmptyState
              icon={ShieldAlert}
              title="No alerts raised"
              description="The worker fleet is operating within normal parameters. Anomalous readings will appear here automatically."
            />
          ) : (
            <ul className="divide-y divide-slate-100 dark:divide-slate-800/70">
              {(alerts.data ?? []).map((alert) => (
                <li key={alert.id} className="px-5 py-3.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <RiskBadge level={alert.severity} />
                    <span className="text-[11px] font-medium uppercase tracking-wide text-slate-500">
                      {ALERT_TYPE_LABELS[alert.alert_type]}
                    </span>
                    <span className="ml-auto text-[11px] text-slate-500">
                      {formatRelativeTime(alert.created_at)}
                    </span>
                  </div>
                  <p className="mt-1.5 text-sm font-medium text-slate-800 dark:text-slate-100">
                    {alert.worker_name}
                    <span className="ml-1.5 font-normal text-slate-500">· {alert.department}</span>
                  </p>
                  <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-slate-500">
                    {alert.description}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </div>
  );
}
