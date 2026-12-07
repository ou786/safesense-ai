import { BellOff, Check, CheckCheck, Clock, MapPin, RotateCcw, ShieldAlert } from 'lucide-react';
import { useState } from 'react';

import { getErrorMessage, fetchAlerts, updateAlertStatus } from '../api';
import { RiskBadge, StatusBadge } from '../components/Badges';
import { EmptyState, ErrorBanner, LoadingRows, Panel, PanelHeader } from '../components/Panel';
import { usePolling } from '../hooks/usePolling';
import { ALERT_TYPE_LABELS, formatRelativeTime, formatTime } from '../lib/ui';
import type { Alert, AlertStatus, RiskLevel } from '../types';

type StatusFilter = 'all' | AlertStatus;
type SeverityFilter = 'all' | RiskLevel;

const STATUS_FILTERS: { key: StatusFilter; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'open', label: 'Open' },
  { key: 'acknowledged', label: 'Acknowledged' },
  { key: 'resolved', label: 'Resolved' },
];

const SEVERITY_FILTERS: SeverityFilter[] = ['all', 'critical', 'high', 'medium'];

export function AlertsPage() {
  const [status, setStatus] = useState<StatusFilter>('all');
  const [severity, setSeverity] = useState<SeverityFilter>('all');
  const [pendingId, setPendingId] = useState<number | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const alerts = usePolling(
    () =>
      fetchAlerts({
        ...(status === 'all' ? {} : { status }),
        ...(severity === 'all' ? {} : { severity }),
        limit: 100,
      }),
    5_000,
    `${status}|${severity}`,
  );

  const changeStatus = async (alert: Alert, next: AlertStatus) => {
    setPendingId(alert.id);
    setActionError(null);
    try {
      await updateAlertStatus(alert.id, next);
      alerts.refresh();
    } catch (error) {
      setActionError(getErrorMessage(error));
    } finally {
      setPendingId(null);
    }
  };

  const rows = alerts.data ?? [];

  return (
    <div className="space-y-5">
      {alerts.error ? <ErrorBanner message={alerts.error} onRetry={alerts.refresh} /> : null}
      {actionError ? <ErrorBanner message={actionError} /> : null}

      <div className="flex flex-wrap items-center gap-3">
        <div className="flex flex-wrap items-center gap-1 rounded-xl border border-slate-200 bg-white p-1 dark:border-slate-800 dark:bg-slate-900/50">
          {STATUS_FILTERS.map((filter) => (
            <button
              key={filter.key}
              type="button"
              onClick={() => setStatus(filter.key)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                status === filter.key
                  ? 'bg-slate-900 text-white dark:bg-cyan-500/15 dark:text-cyan-300'
                  : 'text-slate-500 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              {filter.label}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-1 rounded-xl border border-slate-200 bg-white p-1 dark:border-slate-800 dark:bg-slate-900/50">
          {SEVERITY_FILTERS.map((filter) => (
            <button
              key={filter}
              type="button"
              onClick={() => setSeverity(filter)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold capitalize transition-colors ${
                severity === filter
                  ? 'bg-slate-900 text-white dark:bg-cyan-500/15 dark:text-cyan-300'
                  : 'text-slate-500 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              {filter}
            </button>
          ))}
        </div>
        <span className="ml-auto text-xs text-slate-500">
          {rows.length} alert{rows.length === 1 ? '' : 's'} · auto-refresh 5s
        </span>
      </div>

      <Panel>
        <PanelHeader
          title="Incident queue"
          subtitle="Alerts generated from ML anomaly detections and critical safety rules"
        />

        {alerts.loading ? (
          <LoadingRows rows={6} />
        ) : rows.length === 0 ? (
          <EmptyState
            icon={BellOff}
            title="No alerts match this view"
            description="The pipeline has not raised alerts for this filter. Anomalous telemetry will create incidents automatically."
          />
        ) : (
          <ul className="divide-y divide-slate-100 dark:divide-slate-800/70">
            {rows.map((alert) => (
              <li key={alert.id} className="px-5 py-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <RiskBadge level={alert.severity} />
                      <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                        {ALERT_TYPE_LABELS[alert.alert_type]}
                      </span>
                      <StatusBadge status={alert.status} />
                      <span className="flex items-center gap-1 text-[11px] text-slate-500">
                        <Clock size={11} aria-hidden />
                        {formatRelativeTime(alert.created_at)} · {formatTime(alert.created_at)}
                      </span>
                    </div>

                    <h3 className="mt-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {alert.worker_name}
                      <span className="ml-2 text-xs font-normal text-slate-500">
                        {alert.department}
                      </span>
                    </h3>

                    <p className="mt-1 flex items-center gap-1 text-[11px] text-slate-500">
                      <MapPin size={11} aria-hidden />
                      {alert.location} · worker #{alert.worker_id} · alert #{alert.id}
                    </p>

                    <p className="mt-2 max-w-3xl text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                      {alert.description}
                    </p>
                  </div>

                  <div className="flex shrink-0 flex-wrap gap-2">
                    {alert.status === 'open' ? (
                      <button
                        type="button"
                        disabled={pendingId === alert.id}
                        onClick={() => void changeStatus(alert, 'acknowledged')}
                        className="btn btn-ghost"
                      >
                        <Check size={13} aria-hidden />
                        Acknowledge
                      </button>
                    ) : null}
                    {alert.status !== 'resolved' ? (
                      <button
                        type="button"
                        disabled={pendingId === alert.id}
                        onClick={() => void changeStatus(alert, 'resolved')}
                        className="btn btn-primary"
                      >
                        <CheckCheck size={13} aria-hidden />
                        Resolve
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={pendingId === alert.id}
                        onClick={() => void changeStatus(alert, 'open')}
                        className="btn btn-ghost"
                      >
                        <RotateCcw size={13} aria-hidden />
                        Reopen
                      </button>
                    )}
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <p className="flex items-start gap-2 px-1 text-[11px] leading-relaxed text-slate-500">
        <ShieldAlert size={13} className="mt-0.5 shrink-0" aria-hidden />
        Alerts are de-duplicated per worker and alert type for 2 minutes, so a single heat-stress
        episode creates one incident instead of one per reading. Resolving an alert never deletes
        the underlying telemetry.
      </p>
    </div>
  );
}
