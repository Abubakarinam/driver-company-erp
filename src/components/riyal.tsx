import { fmtMoney, fmtNumber } from "@/lib/format";

/** The Saudi riyal sign. Drawing from Lucide (ISC licence). */
export function Riyal({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="1 1 22 22" fill="none" stroke="currentColor" strokeWidth={2.3} strokeLinecap="round" strokeLinejoin="round" aria-hidden className={`inline-block size-[0.86em] shrink-0 ${className}`}>
      <path d="M10 2.977v13.19a2 2 0 0 1-1.23 1.846L4 19.999" />
      <path d="M14 4v9.523a1 1 0 0 0 1.371.928L19 13" />
      <path d="m19 18-5 2" />
      <path d="M19 8 4 14" />
    </svg>
  );
}

/** An amount in riyals: sign, riyal sign, digits. Always reads left to right. */
export function Money({ value, plus = false, whole = false, className = "" }: { value: number; plus?: boolean; whole?: boolean; className?: string }) {
  const abs = Math.abs(value);
  return (
    <span className={`num tnum inline-flex items-baseline gap-[0.22em] ${className}`}>
      <span className="sr-only">SAR </span>
      {value < 0 ? "−" : plus && value > 0 ? "+" : null}
      <Riyal className="translate-y-[0.07em] opacity-80" />
      {whole || Number.isInteger(abs) ? fmtNumber(abs) : fmtMoney(abs)}
    </span>
  );
}

/** The one big amount on a page. Halalas are smaller, so the riyals read first. */
export function BigMoney({ value, className = "" }: { value: number; className?: string }) {
  const [riyals, halalas] = fmtMoney(Math.abs(value)).split(".");
  return (
    <span className={`num display inline-flex items-baseline gap-[0.16em] ${className}`}>
      <span className="sr-only">SAR </span>
      {value < 0 ? "−" : null}
      <Riyal className="size-[0.68em] translate-y-[0.01em]" />
      <span>
        {riyals}
        <span className="text-[0.48em] font-medium opacity-60">.{halalas}</span>
      </span>
    </span>
  );
}

/** A sentence with amounts in it. "SAR 400" and "400 ريال" are drawn with the riyal sign, like everywhere else on the screen. */
export function Say({ children }: { children: string }) {
  return children.split(/(SAR\u00a0[−-]?[\d,]+(?:\.\d+)?|[−-]?[\d,]+(?:\.\d+)?\u00a0ريال)/).map((x, i) => (i % 2 ? <Money key={i} value={Number(x.replace(/[^\d.−-]/g, "").replace("−", "-"))} /> : x));
}
