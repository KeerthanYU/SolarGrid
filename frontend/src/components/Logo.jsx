export function Logo({ dark = false, compact = false }) {
  return (
    <div className="inline-flex items-center gap-2.5 select-none">
      <div className="relative flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-600 text-white shadow-sm">
        <svg
          className="h-5 w-5"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <circle cx="12" cy="12" r="4" className="fill-amber-300 stroke-amber-200" />
          <path d="M12 2v2" />
          <path d="M12 20v2" />
          <path d="m4.93 4.93 1.41 1.41" />
          <path d="m17.66 17.66 1.41 1.41" />
          <path d="M2 12h2" />
          <path d="M20 12h2" />
          <path d="m6.34 17.66-1.41 1.41" />
          <path d="m19.07 4.93-1.41 1.41" />
        </svg>
      </div>
      {!compact && (
        <div className="leading-tight">
          <span
            className={`font-display text-lg font-extrabold tracking-tight ${
              dark ? 'text-white' : 'text-slate-900'
            }`}
          >
            SOLAR<span className="text-emerald-500">GRID</span>
          </span>
          <p
            className={`text-[11px] font-medium tracking-wide ${
              dark ? 'text-slate-400' : 'text-slate-500'
            }`}
          >
            P2P Microgrid Platform
          </p>
        </div>
      )}
    </div>
  );
}
