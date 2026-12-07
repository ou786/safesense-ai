import type { AlertStatus, RiskLevel } from '../types';
import { RISK_STYLES, STATUS_STYLES } from '../lib/ui';

export function RiskBadge({ level }: { level: RiskLevel }) {
  return (
    <span className={`chip ${RISK_STYLES[level]}`}>
      <span className="h-1.5 w-1.5 rounded-full bg-current" aria-hidden />
      {level}
    </span>
  );
}

export function StatusBadge({ status }: { status: AlertStatus }) {
  return <span className={`chip ${STATUS_STYLES[status]}`}>{status}</span>;
}
