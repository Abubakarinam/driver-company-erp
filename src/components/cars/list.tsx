"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import type { CarRow } from "@/lib/cars/view";
import { fill, fmtDate, matches } from "@/lib/format";
import { CarPicture } from "../car-picture";
import { useI18n } from "../i18n";
import { ClockCountdownIcon, MagnifyingGlassIcon, WarningOctagonIcon, WrenchIcon } from "../icons";

const SHOWS = ["all", "out", "free", "workshop"] as const;
type Show = (typeof SHOWS)[number];
const TEST: Record<Show, (c: CarRow) => boolean> = {
  all: (c) => c.status !== "SOLD", out: (c) => Boolean(c.driver), free: (c) => c.status === "AVAILABLE", workshop: (c) => c.status === "IN_WORKSHOP" || c.status === "OUT_OF_SERVICE",
};
const DOT = { GOOD: "bg-good-mark", MINOR: "bg-warn-mark", DAMAGED: "bg-bad-mark" } as const;

/** All cars in one short list: the car in its own colour, the plate, and who has it. */
export function CarList({ cars, now }: { cars: CarRow[]; now: string | null }) {
  const { t, locale } = useI18n();
  const [q, setQ] = useState("");
  const [show, setShow] = useState<Show>("all");
  const list = useMemo(
    () => cars.filter((c) => (q ? matches([c.plate, c.plate.replace(/\s/g, ""), c.title, c.driver?.name, c.driver?.nameAr].filter(Boolean).join(" "), q) : TEST[show](c))),
    [cars, q, show],
  );
  return (
    <div className="card flex min-h-0 flex-col p-2.5">
      <div className="grid gap-2 px-1.5 pt-1.5 pb-2">
        <label className="relative">
          <span className="sr-only">{t.common.search}</span>
          <MagnifyingGlassIcon size={19} className="pointer-events-none absolute start-3.5 top-1/2 -translate-y-1/2 text-ink-3" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t.common.search} className="input !ps-10" />
        </label>
        <div role="group" aria-label={t.common.status} className="flex gap-1 overflow-x-auto py-0.5 [scrollbar-width:none]">
          {SHOWS.map((s) => {
            const on = !q && show === s;
            return <button key={s} type="button" aria-pressed={on} onClick={() => { setShow(s); setQ(""); }} className={`flex min-h-9 shrink-0 items-center gap-1.5 rounded-full px-3 text-[14px] font-[590] ${on ? "bg-ink text-surface" : "text-ink-2 hover:bg-raised"}`}>{t.cars.filters[s]}<span className={`num text-[12.5px] ${on ? "opacity-70" : "text-ink-3"}`}>{cars.filter(TEST[s]).length}</span></button>;
          })}
        </div>
      </div>
      <ul className="grid min-h-0 content-start gap-0.5 overflow-y-auto lg:max-h-[calc(100dvh-318px)]">
        {list.map((c) => {
          const on = c.id === now;
          const who = c.driver ? (locale === "ar" && c.driver.nameAr ? c.driver.nameAr : c.driver.name) : null;
          return (
            <li key={c.id}>
              <Link href={`/cars?car=${c.id}`} scroll={false} aria-current={on ? "true" : undefined} className={`flex min-h-[70px] items-center gap-3.5 rounded-2xl px-3 py-2 ${on ? "bg-brand-soft shadow-[inset_0_0_0_2px_var(--brand-text)]" : "hover:bg-raised"}`}>
                <span className="grid w-[82px] shrink-0 place-items-center"><CarPicture id={`l${c.id}`} body={c.body} color={c.color} width={c.body === "MOTORCYCLE" ? 58 : 82} /></span>
                <span className="min-w-0 flex-1 leading-snug">
                  <span className="flex items-center gap-2"><span className="num font-[670]">{c.plate}</span>{c.condition && c.condition !== "GOOD" ? <i title={t.labels.condition[c.condition]} className={`size-2 rounded-full ${DOT[c.condition]}`} /> : null}{c.open ? <WarningOctagonIcon size={16} weight="fill" className="text-bad-mark" aria-label={t.carMore.incidents} /> : null}{c.serviceDue ? <WrenchIcon size={16} weight="fill" className="text-warn-mark" aria-label={t.carMore.service} /> : null}{c.late ? <ClockCountdownIcon size={16} weight="fill" className="text-bad-mark" aria-label={t.hand.returnBy} /> : null}</span>
                  <span className={`block truncate text-[14px] ${who ? "text-ink-2" : c.status === "AVAILABLE" ? "font-[560] text-good" : "text-warn"}`}>{who ?? t.labels.carStatus[c.status]}</span>
                </span>
                {c.driver && c.since ? <span className="shrink-0 text-[13px] text-ink-3">{fill(t.cars.since, { date: fmtDate(c.since, locale, "short") })}</span> : null}
              </Link>
            </li>
          );
        })}
        {!list.length ? <li className="px-4 py-8 text-center text-ink-2">{t.common.nothingFound}</li> : null}
      </ul>
    </div>
  );
}
