const TONE_STYLES = {
  green: {
    iconBg: 'bg-emerald-50 text-emerald-600 border-emerald-100',
    accent: 'border-l-emerald-500',
  },
  amber: {
    iconBg: 'bg-amber-50 text-amber-600 border-amber-100',
    accent: 'border-l-amber-500',
  },
  blue: {
    iconBg: 'bg-blue-50 text-blue-600 border-blue-100',
    accent: 'border-l-blue-600',
  },
  navy: {
    iconBg: 'bg-slate-100 text-slate-800 border-slate-200',
    accent: 'border-l-slate-800',
  },
};

export function StatCard({ title, value, subtitle, icon: Icon, tone = 'green', badge }) {
  const palette = TONE_STYLES[tone] || TONE_STYLES.green;

  return (
    <div
      className={`rounded-xl border border-slate-200 border-l-4 ${palette.accent} bg-white p-5 shadow-sm transition-shadow hover:shadow-md`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            {title}
          </p>
          <p className="mt-2 font-display text-2xl font-bold tracking-tight text-slate-900 tabular-nums">
            {value}
          </p>
          {subtitle && (
            <p className="mt-1.5 text-xs text-slate-500">{subtitle}</p>
          )}
        </div>
        {Icon && (
          <div
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border ${palette.iconBg}`}
          >
            <Icon className="h-5 w-5" />
          </div>
        )}
      </div>
      {badge && <div className="mt-3">{badge}</div>}
    </div>
  );
}
