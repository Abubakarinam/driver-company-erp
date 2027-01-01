"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import type { CarRow } from "@/lib/cars/view";
import { fill, fmtDate, matches } from "@/lib/format";
import { CarPicture } from "../car-picture";
import { useI18n } from "../i18n";
import { MagnifyingGlassIcon } from "../icons";

const SHOWS = ["all", "out", "free", "workshop"] as const;
type Show = (typeof SHOWS)[number];
const TEST: Record<Show, (c: CarRow) => boolean> = {
  all: (c) => c.status !== "SOLD", out: (c) => Boolean(c.driver), free: (c) => c.status === "AVAILABLE", workshop: (c) => c.status === "IN_WORKSHOP" || c.status === "OUT_OF_SERVICE",
};

/** All cars in one short list: the car in its own colour, the plate, and who has it. */
export function CarList({ cars, now }: { cars: CarRow[]; now: string | null }) {
  const { t, locale } = useI18n();
  const [q, setQ] = useState("");
  const [show, setShow] = useState<Show>("all");
  const list = useMemo(
    () => cars.filter((c) => (q ? matches([c.plate, c.plate.replace(/\s/g, ""), c.title, c.driver?.name, c.driver?.nameAr].filter(Boolean).join(" "), q) : TEST[show](c))),
    [cars, q, show],
  );
  /** What is wrong with a car, in words. */
  const flags = (c: CarRow) => ([
    c.late ? [t.carMore.flags.late, "text-bad"] : null, c.open ? [t.carMore.flags.open, "text-bad"] : c.condition && c.condition !== "GOOD" ? [t.labels.condition[c.condition], c.condition === "DAMAGED" ? "text-bad" : "text-warn"] : null,
    c.serviceDue ? [t.carMore.flags.service, "text-warn"] : null,
  ] as ([string, string] | null)[]).filter((x) => x !== null);
  return (
    <div className="card flex min-h-0 flex-col overflow-hidden">
      <div className="grid gap-2 border-b border-line px-3 pt-3">
        <label className="relative">
          <span className="sr-only">{t.common.search}</span>
          <MagnifyingGlassIcon size={18} className="pointer-events-none absolute start-3.5 top-1/2 -translate-y-1/2 text-ink-3" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t.common.search} className="input !ps-10" />
        </label>
        <div role="group" aria-label={t.common.status} className="tabs !gap-3.5 !border-b-0">
          {SHOWS.map((s) => {
            const on = !q && show === s;
            return <button key={s} type="button" aria-pressed={on} onClick={() => { setShow(s); setQ(""); }} className="tab text-sm">{t.cars.filters[s]}<span className="num">{cars.filter(TEST[s]).length}</span></button>;
          })}
        </div>
      </div>
      <ul className="grid min-h-0 content-start divide-y divide-line overflow-y-auto lg:max-h-[calc(100dvh-224px)]">
        {list.map((c) => {
          const on = c.id === now;
          const who = c.driver ? (locale === "ar" && c.driver.nameAr ? c.driver.nameAr : c.driver.name) : null;
          return (
            <li key={c.id}>
              <Link href={`/cars?car=${c.id}`} scroll={false} aria-current={on ? "true" : undefined} className={`flex min-h-14 items-center gap-3 px-3 py-2 ${on ? "bg-brand-soft" : "hover:bg-canvas"}`}>
                <span className="grid w-16 shrink-0 place-items-center"><CarPicture id={`l${c.id}`} body={c.body} color={c.color} width={c.body === "MOTORCYCLE" ? 44 : 64} /></span>
                <span className="min-w-0 flex-1 leading-snug">
                  <span className="num block font-medium">{c.plate}</span>
                  <span className={`block truncate text-sm ${who ? "text-ink-2" : c.status === "AVAILABLE" ? "text-good" : "text-warn"}`}>{who ?? t.labels.carStatus[c.status]}</span>
                  {flags(c).map(([text, tone]) => <span key={text} className={`me-2 inline-block text-xs ${tone}`}>{text}</span>)}
                </span>
                {c.driver && c.since ? <span className="shrink-0 text-sm text-ink-3">{fill(t.cars.since, { date: fmtDate(c.since, locale, "short") })}</span> : null}
              </Link>
            </li>
          );
        })}
        {!list.length ? <li className="px-4 py-8 text-center text-ink-2">{t.common.nothingFound}</li> : null}
      </ul>
    </div>
  );
}
