import type { LucideIcon } from 'lucide-react';

type Tone = 'neutral' | 'emerald' | 'amber' | 'rose' | 'sky';

const TONES: Record<Tone, string> = {
  neutral: 'bg-slate-500/10 text-slate-500 dark:text-slate-300',
  emerald: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400',
  amber: 'bg-amber-500/10 text-amber-600 dark:text-amber-400',
  rose: 'bg-rose-500/10 text-rose-600 dark:text-rose-400',
  sky: 'bg-sky-500/10 text-sky-600 dark:text-sky-400',
};

interface StatCardProps {
  label: string;
  value: number | string;
  hint: string;
  icon: LucideIcon;
  tone: Tone;
  loading?: boolean;
}

export function StatCard({ label, value, hint, icon: Icon, tone, loading }: StatCardProps) {
  return (
    <div className="panel flex items-start justify-between gap-4 px-5 py-4">
      <div className="min-w-0">
        <p className="field-label">{label}</p>
        {loading ? (
          <div className="mt-2 h-8 w-16 animate-pulse rounded-md bg-slate-200 dark:bg-slate-800" />
        ) : (
          <p className="mt-1.5 font-mono text-3xl font-semibold tabular-nums tracking-tight text-slate-900 dark:text-white">
            {value}
          </p>
        )}
        <p className="mt-1 truncate text-[11px] text-slate-500">{hint}</p>
      </div>
      <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${TONES[tone]}`}>
        <Icon size={19} strokeWidth={1.9} aria-hidden />
      </span>
    </div>
  );
}
