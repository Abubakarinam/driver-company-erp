/** The sign of the system: a steering wheel. Used where a company has no logo of its own yet. */
export function Mark({ size = 42, inverse = false }: { size?: number; inverse?: boolean }) {
  return (
    <svg viewBox="0 0 48 48" width={size} height={size} aria-hidden className="shrink-0">
      <rect width="48" height="48" rx="14.5" className={inverse ? "fill-white" : "fill-brand"} />
      <g className={inverse ? "stroke-brand" : "stroke-white"} fill="none" strokeWidth="4.2" strokeLinecap="round">
        <circle cx="24" cy="24" r="13.4" />
        <path d="M11.6 21.4C18 18.6 30 18.6 36.4 21.4M24 28.4V37" />
      </g>
      <circle cx="24" cy="24.4" r="4.7" className={inverse ? "fill-brand" : "fill-white"} />
    </svg>
  );
}
