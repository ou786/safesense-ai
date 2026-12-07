import { Menu, Moon, RefreshCw, Sun } from 'lucide-react';
import { useEffect, useState } from 'react';

import { fetchHealth } from './api';
import { Sidebar } from './components/Sidebar';
import { usePolling } from './hooks/usePolling';
import { AlertsPage } from './pages/AlertsPage';
import { AnalyticsPage } from './pages/AnalyticsPage';
import { LivePage } from './pages/LivePage';
import { OverviewPage } from './pages/OverviewPage';
import { useTheme } from './theme';
import type { PageKey } from './types';

const PAGES: Record<PageKey, { title: string; subtitle: string }> = {
  overview: {
    title: 'Operations overview',
    subtitle: 'Plant-wide safety posture and live workforce status',
  },
  live: {
    title: 'Live monitoring',
    subtitle: 'Real-time wearable telemetry for every worker on shift',
  },
  analytics: {
    title: 'Safety analytics',
    subtitle: 'Vital-sign trends, anomaly distribution and alert volume',
  },
  alerts: {
    title: 'Alert management',
    subtitle: 'Triage, acknowledge and resolve safety incidents',
  },
};

function parseHash(): PageKey {
  const hash = window.location.hash.replace('#', '');
  return hash === 'live' || hash === 'analytics' || hash === 'alerts' ? hash : 'overview';
}

export function App() {
  const [page, setPage] = useState<PageKey>(parseHash);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const { theme, toggle } = useTheme();
  const health = usePolling(fetchHealth, 15_000);
  const meta = PAGES[page];

  useEffect(() => {
    const onHashChange = () => setPage(parseHash());
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const navigate = (next: PageKey) => {
    setPage(next);
    window.location.hash = next;
    setSidebarOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const apiOnline = health.data?.status === 'ok';

  return (
    <div className="app-shell">
      <Sidebar
        page={page}
        onNavigate={navigate}
        open={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        health={health.data}
      />

      <div className="lg:pl-64">
        <header className="sticky top-0 z-20 border-b border-slate-200/80 bg-[#f1f4f8]/85 backdrop-blur-xl dark:border-slate-800/80 dark:bg-[#070b10]/85">
          <div className="mx-auto flex max-w-[1500px] items-center gap-3 px-4 py-3.5 sm:px-6 lg:px-8">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="rounded-lg border border-slate-200 p-2 text-slate-500 hover:bg-white dark:border-slate-700 dark:hover:bg-slate-800 lg:hidden"
              aria-label="Open navigation"
            >
              <Menu size={18} />
            </button>

            <div className="min-w-0 flex-1">
              <h1 className="truncate text-base font-semibold tracking-tight text-slate-900 dark:text-white sm:text-lg">
                {meta.title}
              </h1>
              <p className="hidden truncate text-xs text-slate-500 sm:block">{meta.subtitle}</p>
            </div>

            <div className="flex items-center gap-2">
              <span
                className={`hidden items-center gap-2 rounded-full border px-3 py-1.5 text-[11px] font-medium sm:flex ${
                  apiOnline
                    ? 'border-emerald-500/25 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                    : 'border-rose-500/25 bg-rose-500/10 text-rose-600 dark:text-rose-400'
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${apiOnline ? 'bg-emerald-500' : 'bg-rose-500'}`}
                  aria-hidden
                />
                {apiOnline ? 'Pipeline online' : 'Pipeline offline'}
              </span>

              <button
                type="button"
                onClick={health.refresh}
                className="rounded-lg border border-slate-200 p-2 text-slate-500 transition-colors hover:bg-white hover:text-slate-900 dark:border-slate-700 dark:hover:bg-slate-800 dark:hover:text-white"
                aria-label="Refresh status"
              >
                <RefreshCw size={16} className={health.loading ? 'animate-spin' : ''} />
              </button>

              <button
                type="button"
                onClick={toggle}
                className="rounded-lg border border-slate-200 p-2 text-slate-500 transition-colors hover:bg-white hover:text-slate-900 dark:border-slate-700 dark:hover:bg-slate-800 dark:hover:text-white"
                aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
              >
                {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
              </button>
            </div>
          </div>
        </header>

        <main className="mx-auto max-w-[1500px] px-4 py-5 sm:px-6 lg:px-8 lg:py-6">
          {page === 'overview' ? <OverviewPage onNavigate={navigate} /> : null}
          {page === 'live' ? <LivePage /> : null}
          {page === 'analytics' ? <AnalyticsPage /> : null}
          {page === 'alerts' ? <AlertsPage /> : null}
        </main>
      </div>
    </div>
  );
}
