"use client";

import { useI18n } from "../i18n";
import { CaretDownIcon } from "../icons";

/** Every figure of the Excel row, under its own heading. */
export function Cells({ cells, className = "", open }: { cells: { h: string; v: string }[]; className?: string; open?: boolean }) {
  const { t } = useI18n();
  const list = cells.filter((c) => c.v !== "");
  if (!list.length) return null;
  return (
    <details open={open} className={`group ${className}`}>
      <summary className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-2 hover:text-ink">{t.salary.allCells}<CaretDownIcon size={14} weight="bold" className="transition-transform group-open:rotate-180" /></summary>
      <dl className="mt-2.5 grid grid-cols-[repeat(auto-fill,minmax(148px,1fr))] gap-px overflow-hidden rounded-md bg-line text-sm">
        {list.map((c, i) => <div key={i} className="min-w-0 bg-surface px-3 py-1.5"><dt className="truncate text-xs text-ink-3" title={c.h} dir="auto">{c.h || "–"}</dt><dd className={`truncate font-medium ${/^-\d/.test(c.v) ? "text-bad" : ""}`} dir="auto" title={c.v}><bdi>{c.v}</bdi></dd></div>)}
      </dl>
    </details>
  );
}
