/** An ink stamp, a little uneven like a real one. */
export function Stamp({ text, sub, tone = "good", size = "md", land = false, className = "" }: { text: string; sub?: string; tone?: "good" | "bad" | "wait"; size?: "sm" | "md" | "lg"; land?: boolean; className?: string }) {
  const color = { good: "text-good", bad: "text-bad", wait: "text-ink-3" }[tone];
  const dims = { sm: "rounded-lg border-2 px-2 py-0.5 text-[12.5px]", md: "rounded-xl border-[3px] px-3.5 py-1 text-[17px]", lg: "rounded-2xl border-[4px] px-5 py-1.5 text-[30px]" }[size];
  return (
    <span className={`relative inline-grid -rotate-[9deg] justify-items-center leading-tight ${dims} ${tone === "wait" ? "border-dashed" : ""} border-current font-[780] ${color} ${land ? "stamped" : ""} ${className}`} style={{ filter: size === "sm" || tone === "wait" ? undefined : "url(#ink)", fontStretch: "112%" }}>
      {text}
      {sub ? <span className="num tnum text-[0.46em] font-[640]">{sub}</span> : null}
    </span>
  );
}

/** Place once on a page that shows large stamps. */
export const InkFilter = () => (
  <svg aria-hidden width="0" height="0" className="absolute">
    <filter id="ink" x="-10%" y="-20%" width="120%" height="140%">
      <feTurbulence type="fractalNoise" baseFrequency="0.7" numOctaves="2" seed="4" result="n" />
      <feColorMatrix in="n" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -7 4.7" result="m" />
      <feComposite in="SourceGraphic" in2="m" operator="in" result="c" />
      <feMerge><feMergeNode in="c" /></feMerge>
    </filter>
  </svg>
);
