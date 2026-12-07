import { Activity, HeartPulse, Radio, ShieldAlert, Thermometer } from 'lucide-react';
import { useMemo, useState } from 'react';

import { fetchLatestTelemetry, fetchWorkers } from '../api';
import { RiskBadge } from '../components/Badges';
import { EmptyState, ErrorBanner, LiveDot, LoadingRows, Panel, PanelHeader } from '../components/Panel';
import { usePolling } from '../hooks/usePolling';
import { RISK_ORDER, formatRelativeTime, formatTime, isRecent } from '../lib/ui';
import type { LatestTelemetry, RiskLevel, Worker } from '../types';

type Filter = 'all' | 'attention' | 'anomaly';

const FILTERS: { key: Filter; label: string }[] = [
  { key: 'all', label: 'All workers' },
  { key: 'attention', label: 'Attention' },
  { key: 'anomaly', label: 'ML anomalies' },
];

export function LivePage() {
  const workers = usePolling(fetchWorkers, 5_000);
  const latest = usePolling(fetchLatestTelemetry, 5_000);
  const [filter, setFilter] = useState<Filter>('all');

  const rows = useMemo(() => {
    const telemetryByWorker = new Map<number, LatestTelemetry>(
      (latest.data ?? []).map((row) => [row.worker_id, row]),
    );
    const all = (workers.data ?? []).map((worker: Worker) => ({
      worker,
      telemetry: telemetryByWorker.get(worker.id) ?? null,
    }));

    const matches = (row: (typeof all)[number]) => {
      if (filter === 'all') return true;
      if (!row.telemetry) return false;
      if (filter === 'anomaly') return row.telemetry.is_anomaly;
      return RISK_ORDER[row.telemetry.risk_level] >= RISK_ORDER.medium;
    };

    return all
      .filter(matches)
      .sort((a, b) => {
        const riskA = a.telemetry ? RISK_ORDER[a.telemetry.risk_level] : -1;
        const riskB = b.telemetry ? RISK_ORDER[b.telemetry.risk_level] : -1;
        if (riskA !== riskB) return riskB - riskA;
        return a.worker.name.localeCompare(b.worker.name);
      });
  }, [workers.data, latest.data, filter]);

  const telemetryRows = latest.data ?? [];
  const anomalyCount = telemetryRows.filter((row) => row.is_anomaly).length;
  const criticalCount = telemetryRows.filter((row) => row.risk_level === 'critical').length;

  return (
    <div className="space-y-5">
      {(workers.error ?? latest.error) ? (
        <ErrorBanner message={workers.error ?? latest.error ?? ''} onRetry={latest.refresh} />
      ) : null}

      <div className="flex flex-wrap items-center gap-3">
        <div className="panel flex flex-wrap items-center gap-x-5 gap-y-2 px-4 py-2.5">
          <span className="flex items-center gap-2 text-xs font-medium text-emerald-600 dark:text-emerald-400">
            <LiveDot />
            Streaming
          </span>
          <span className="text-xs text-slate-500">Polling every 5s</span>
          <span className="text-xs text-slate-500">
            Updated {latest.lastUpdated ? formatTime(latest.lastUpdated.toISOString()) : '—'}
          </span>
        </div>
        <div className="flex flex-wrap gap-2">
          <span className="chip border-rose-500/30 bg-rose-500/10 text-rose-600 dark:text-rose-400">
            {criticalCount} critical
          </span>
          <span className="chip border-amber-500/30 bg-amber-500/10 text-amber-600 dark:text-amber-400">
            {anomalyCount} anomalous
          </span>
          <span className="chip border-slate-500/20 bg-slate-500/10 text-slate-500 dark:text-slate-400">
            {telemetryRows.length}/{workers.data?.length ?? 10} reporting
          </span>
        </div>
      </div>

      <Panel>
        <PanelHeader
          title="Worker vitals"
          subtitle="Latest reading per wearable device"
          action={
            <div className="flex rounded-lg border border-slate-200 p-0.5 dark:border-slate-700">
              {FILTERS.map((item) => (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setFilter(item.key)}
                  className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                    filter === item.key
                      ? 'bg-slate-900 text-white dark:bg-cyan-500/15 dark:text-cyan-300'
                      : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          }
        />

        {workers.loading || latest.loading ? (
          <LoadingRows rows={7} />
        ) : rows.length === 0 ? (
          <EmptyState
            icon={filter === 'all' ? Radio : Activity}
            title={filter === 'all' ? 'No workers reporting' : 'Nothing needs attention'}
            description={
              filter === 'all'
                ? 'Start the simulator to stream telemetry, or check that the backend is reachable.'
                : 'No worker currently matches this filter. That is a good sign.'
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] text-sm">
              <thead>
                <tr className="border-b border-slate-200/80 text-left text-[10px] uppercase tracking-[0.14em] text-slate-400 dark:border-slate-800/80">
                  <th className="px-5 py-3 font-semibold">Worker</th>
                  <th className="px-3 py-3 font-semibold">
                    <span className="flex items-center gap-1.5">
                      <HeartPulse size={12} aria-hidden /> Heart rate
                    </span>
                  </th>
                  <th className="px-3 py-3 font-semibold">
                    <span className="flex items-center gap-1.5">
                      <Thermometer size={12} aria-hidden /> Body temp
                    </span>
                  </th>
                  <th className="px-3 py-3 font-semibold">Movement</th>
                  <th className="px-3 py-3 font-semibold">Risk</th>
                  <th className="px-5 py-3 text-right font-semibold">Last telemetry</th>
                </tr>
              </thead>
              <tbody>
                {rows.map(({ worker, telemetry }) => (
                  <tr key={worker.id} className="table-row">
                    <td className="px-5 py-3">
                      <p className="font-medium text-slate-800 dark:text-slate-100">{worker.name}</p>
                      <p className="text-[11px] text-slate-500">
                        {worker.department} · {worker.location}
                      </p>
                    </td>
                    {telemetry ? (
                      <>
                        <td className="px-3 py-3">
                          <HeartRateCell value={telemetry.heart_rate} risk={telemetry.risk_level} />
                        </td>
                        <td className="px-3 py-3">
                          <TemperatureCell
                            value={telemetry.body_temperature}
                            risk={telemetry.risk_level}
                          />
                        </td>
                        <td className="px-3 py-3">
                          <MovementCell value={telemetry.movement} />
                        </td>
                        <td className="px-3 py-3">
                          <RiskBadge level={telemetry.risk_level} />
                          <p className="mt-1 font-mono text-[10px] text-slate-500">
                            score {telemetry.anomaly_score.toFixed(2)}
                          </p>
                        </td>
                        <td className="px-5 py-3 text-right">
                          <span className="flex items-center justify-end gap-1.5 text-[11px] text-slate-500">
                            {isRecent(telemetry.created_at) ? <LiveDot /> : null}
                            {formatRelativeTime(telemetry.created_at)}
                          </span>
                          <p className="font-mono text-[10px] text-slate-400">
                            {formatTime(telemetry.created_at)}
                          </p>
                        </td>
                      </>
                    ) : (
                      <td colSpan={5} className="px-3 py-3">
                        <span className="flex items-center gap-2 text-xs text-slate-400">
                          <ShieldAlert size={13} aria-hidden />
                          Awaiting first reading
                        </span>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      <p className="px-1 text-[11px] leading-relaxed text-slate-500">
        Risk levels combine the Isolation Forest anomaly verdict with transparent safety rules
        (heart rate ≥ 150 bpm, temperature ≥ 39.5 °C, immobility with elevated heart rate). An
        anomalous reading automatically raises an alert.
      </p>
    </div>
  );
}

function HeartRateCell({ value, risk }: { value: number; risk: RiskLevel }) {
  return (
    <div>
      <p
        className={`font-mono text-base font-semibold tabular-nums ${
          risk === 'critical' ? 'text-rose-500' : 'text-slate-700 dark:text-slate-200'
        }`}
      >
        {value.toFixed(0)}
        <span className="ml-1 text-[10px] font-normal text-slate-500">bpm</span>
      </p>
      <div className="mt-1 h-1 w-20 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
        <div
          className={`h-full rounded-full ${value >= 150 ? 'bg-rose-500' : value >= 115 ? 'bg-amber-500' : 'bg-cyan-500'}`}
          style={{ width: `${Math.min(100, (value / 190) * 100)}%` }}
        />
      </div>
    </div>
  );
}

function TemperatureCell({ value, risk }: { value: number; risk: RiskLevel }) {
  return (
    <p
      className={`font-mono text-base font-semibold tabular-nums ${
        risk === 'critical' ? 'text-rose-500' : 'text-slate-700 dark:text-slate-200'
      }`}
    >
      {value.toFixed(1)}
      <span className="ml-1 text-[10px] font-normal text-slate-500">°C</span>
    </p>
  );
}

function MovementCell({ value }: { value: number }) {
  return (
    <div>
      <p className="font-mono text-xs tabular-nums text-slate-600 dark:text-slate-300">
        {(value * 100).toFixed(0)}%
      </p>
      <div className="mt-1.5 h-1 w-20 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
        <div
          className={`h-full rounded-full ${value < 0.05 ? 'bg-slate-400' : 'bg-emerald-500'}`}
          style={{ width: `${Math.max(2, value * 100)}%` }}
        />
      </div>
    </div>
  );
}
