const BADGE_STYLES = {
  PROSUMER: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
  CONSUMER: 'bg-blue-50 text-blue-700 ring-blue-600/20',
  BOTH: 'bg-amber-50 text-amber-800 ring-amber-600/20',
  ADMIN: 'bg-slate-900 text-white ring-slate-900/20',
  ACTIVE: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
  INACTIVE: 'bg-slate-100 text-slate-600 ring-slate-500/20',
  MAINTENANCE: 'bg-amber-50 text-amber-800 ring-amber-600/20',
  COMPLETED: 'bg-blue-50 text-blue-700 ring-blue-600/20',
  CANCELLED: 'bg-rose-50 text-rose-700 ring-rose-600/20',
  PENDING: 'bg-amber-50 text-amber-800 ring-amber-600/20',
  PAID: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
  FAILED: 'bg-rose-50 text-rose-700 ring-rose-600/20',
};

export function StatusBadge({ value, className = '' }) {
  const key = String(value || '').toUpperCase();
  const style = BADGE_STYLES[key] || 'bg-slate-100 text-slate-700 ring-slate-500/20';

  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset ${style} ${className}`}
    >
      {key || 'UNKNOWN'}
    </span>
  );
}
