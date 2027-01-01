"use client";

import { useState } from "react";
import { fill, fmtShortMoney, sar } from "@/lib/format";
import { useI18n } from "../i18n";
import { BAR_COLOR, BAR_KEYS, type BarKey } from "./colors";

/** White reads well on blue; the other colours need dark digits. */
const INK: Record<BarKey, string> = { drivers: "#fff", salaries: "#14161b", office: "#10201c", cars: "#1d1604", left: "var(--ink)" };

/**
 * Where the month's money went, as one bar. Every part is its own block with its amount inside when it fits.
 * The names and exact amounts always stand in the list next to it.
 */
export function MoneyBar({ parts, label, className = "", height = 28 }: { parts: Record<BarKey, number>; label: string; className?: string; height?: number }) {
  const { t, locale } = useI18n();
  const [on, setOn] = useState<BarKey | null>(null);
  const shown = BAR_KEYS.filter((k) => parts[k] > 0);
  const total = shown.reduce((a, k) => a + parts[k], 0);
  if (!total) return <div className={`rounded bg-sunken ${className}`} style={{ height }} />;
  return (
    <div className={`relative ${className}`} role="group" aria-label={label}>
      <div className="flex gap-0.5" style={{ height }}>
        {shown.map((k) => (
            <button
              key={k}
              type="button"
              aria-label={`${t.labels.group[k]}: ${sar(parts[k], locale)}`}
              onPointerEnter={() => setOn(k)}
              onPointerLeave={() => setOn(null)}
              onFocus={() => setOn(k)}
              onBlur={() => setOn(null)}
              style={{ flexGrow: parts[k], flexBasis: 0, background: BAR_COLOR[k], color: INK[k] }}
              className={`relative min-w-[4px] overflow-hidden rounded-[3px] text-start transition-[filter] ${on && on !== k ? "brightness-[0.97] saturate-50" : ""}`}
            >
              {/* An amount that is too wide for its block drops to a second line, out of sight. */}
              <span aria-hidden className={`flex flex-wrap overflow-hidden px-2 ${height < 20 ? "invisible" : ""}`} style={{ height }}>
                <i className="h-full w-px" />
                <span className="num tnum text-sm font-medium" style={{ lineHeight: `${height}px` }}>{fmtShortMoney(parts[k])}</span>
              </span>
            </button>
        ))}
      </div>
      {on ? (
        <div role="tooltip" className="pointer-events-none absolute start-0 bottom-[calc(100%+8px)] z-10 flex items-center gap-2 rounded-md bg-ink px-3.5 py-2 text-sm font-medium whitespace-nowrap text-surface shadow-float">
          <i className="size-2.5 rounded-sm" style={{ background: BAR_COLOR[on] }} />
          {t.labels.group[on]}
          <span className="num tnum font-semibold">{sar(parts[on], locale)}</span>
          <span className="opacity-70">{fill(t.cash.ofMoney, { part: `${Math.round((parts[on] / total) * 100)}%`, whole: sar(total, locale) })}</span>
        </div>
      ) : null}
    </div>
  );
}
