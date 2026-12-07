import {
  Activity,
  Bell,
  LayoutDashboard,
  LineChart,
  ShieldCheck,
  X,
  type LucideIcon,
} from 'lucide-react';

import type { HealthStatus, PageKey } from '../types';

const NAV: { key: PageKey; label: string; hint: string; icon: LucideIcon }[] = [
  { key: 'overview', label: 'Overview', hint: 'Plant health', icon: LayoutDashboard },
  { key: 'live', label: 'Live Monitoring', hint: 'Worker vitals', icon: Activity },
  { key: 'analytics', label: 'Analytics', hint: 'Trends & risk mix', icon: LineChart },
  { key: 'alerts', label: 'Alerts', hint: 'Incident queue', icon: Bell },
];

interface SidebarProps {
  page: PageKey;
  onNavigate: (page: PageKey) => void;
  open: boolean;
  onClose: () => void;
  health: HealthStatus | null;
}

function StatusRow({ label, ok, detail }: { label: string; ok: boolean; detail: string }) {
  return (
    <div className="flex items-center justify-between gap-2 text-xs">
      <span className="flex items-center gap-2 text-slate-500 dark:text-slate-400">
        <span
          className={`h-1.5 w-1.5 rounded-full ${ok ? 'bg-emerald-500' : 'bg-rose-500'}`}
          aria-hidden
        />
        {label}
      </span>
      <span className={ok ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}>
        {detail}
      </span>
    </div>
  );
}

export function Sidebar({ page, onNavigate, open, onClose, health }: SidebarProps) {
  const mlOnline = Boolean(health?.ml.model_loaded);
  const apiOnline = health?.status === 'ok';

  return (
    <>
      {open ? (
        <div
          className="fixed inset-0 z-30 bg-slate-950/60 backdrop-blur-sm lg:hidden"
          onClick={onClose}
          aria-hidden
        />
      ) : null}

      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-64 flex-col border-r border-slate-200 bg-white transition-transform duration-200 dark:border-slate-800/80 dark:bg-[#080d14] lg:translate-x-0 ${
          open ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex items-center justify-between px-5 py-5">
          <div className="flex items-center gap-3">
            <span className="grid h-10 w-10 place-items-center rounded-xl bg-gradient-to-br from-cyan-500 to-emerald-500 text-white shadow-lg shadow-cyan-500/20">
              <ShieldCheck size={21} strokeWidth={2.2} aria-hidden />
            </span>
            <div>
              <p className="text-sm font-bold tracking-tight text-slate-900 dark:text-white">
                SafeSense AI
              </p>
              <p className="text-[11px] text-slate-500">Industrial Safety Ops</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 lg:hidden"
            aria-label="Close navigation"
          >
            <X size={18} />
          </button>
        </div>

        <nav className="flex-1 space-y-1 px-3" aria-label="Primary">
          <p className="px-3 pb-2 pt-3 text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-400">
            Monitoring
          </p>
          {NAV.map(({ key, label, hint, icon: Icon }) => {
            const active = page === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => onNavigate(key)}
                aria-current={active ? 'page' : undefined}
                className={`nav-link w-full ${active ? 'nav-link-active' : ''}`}
              >
                <Icon size={17} strokeWidth={2} aria-hidden />
                <span className="flex-1 text-left">
                  <span className="block leading-tight">{label}</span>
                  <span
                    className={`block text-[10px] font-normal ${
                      active ? 'text-slate-400 dark:text-cyan-400/70' : 'text-slate-400'
                    }`}
                  >
                    {hint}
                  </span>
                </span>
              </button>
            );
          })}
        </nav>

        <div className="m-3 rounded-xl border border-slate-200 bg-slate-50/80 p-3.5 dark:border-slate-800 dark:bg-slate-900/40">
          <p className="mb-2.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-400">
            System status
          </p>
          <div className="space-y-2">
            <StatusRow label="API" ok={apiOnline} detail={apiOnline ? 'Operational' : 'Offline'} />
            <StatusRow
              label="ML engine"
              ok={mlOnline}
              detail={mlOnline ? 'Model online' : 'Unavailable'}
            />
            <StatusRow
              label="Database"
              ok={health?.database === 'ok'}
              detail={health?.database === 'ok' ? 'Connected' : 'Error'}
            />
          </div>
        </div>

        <div className="px-5 pb-4 text-[10px] text-slate-400">
          <p>SafeSense AI v1.0 · MVP</p>
          <p className="mt-0.5">Isolation Forest · FastAPI · Fastify</p>
        </div>
      </aside>
    </>
  );
}
