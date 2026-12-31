"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import type { DriverRow } from "@/lib/drivers/view";
import { fmtPhone, matches } from "@/lib/format";
import { Avatar } from "../avatar";
import { useI18n } from "../i18n";
import { MagnifyingGlassIcon, RowsIcon, SquaresFourIcon, UsersThreeIcon, XIcon } from "../icons";
import { Money } from "../riyal";
import { Chip, Empty } from "../ui";
import { Badge, PaperBar, paperText, STATUS_TONE } from "./badge";

export const SHOWS = ["working", "owing", "papers", "review", "noCar", "kafala", "freelance", "left", "all"] as const;
export type Show = (typeof SHOWS)[number];
const SORTS = ["name", "owes", "papers", "newest"] as const;
type Sort = (typeof SORTS)[number];

const TEST: Record<Show, (d: DriverRow) => boolean> = {
  working: (d) => d.status !== "EXITED",
  owing: (d) => (d.net ?? 0) < 0,
  papers: (d) => d.status !== "EXITED" && d.expired + d.soon + d.missing > 0,
  review: (d) => d.review,
  noCar: (d) => d.status !== "EXITED" && !d.car,
  kafala: (d) => d.status !== "EXITED" && d.kind === "KAFALA",
  freelance: (d) => d.status !== "EXITED" && d.kind === "FREELANCER",
  left: (d) => d.status === "EXITED",
  all: () => true,
};

const ORDER: Record<Sort, (a: DriverRow, b: DriverRow) => number> = {
  name: (a, b) => a.name.localeCompare(b.name),
  owes: (a, b) => (a.net ?? 0) - (b.net ?? 0),
  papers: (a, b) => b.expired * 100 + b.missing * 10 + b.soon - (a.expired * 100 + a.missing * 10 + a.soon) || a.name.localeCompare(b.name),
  newest: (a, b) => b.created.localeCompare(a.created),
};

/** Every driver as a badge on a wall, or as a table. Search and filters answer at once. */
export function DriverWall({ drivers, first, view: firstView, companies }: { drivers: DriverRow[]; first: Show; view: "cards" | "table"; companies: { code: string; name: string }[] }) {
  const { t, locale } = useI18n();
  const [q, setQ] = useState("");
  const [show, setShow] = useState<Show>(first);
  const [sort, setSort] = useState<Sort>(first === "owing" ? "owes" : first === "papers" ? "papers" : "name");
  const [company, setCompany] = useState("");
  const [view, setView] = useState(firstView);
  const w = t.drivers;

  const inCompany = useMemo(() => drivers.filter((d) => !company || d.company === company), [drivers, company]);
  const count = (s: Show) => inCompany.filter(TEST[s]).length;
  const list = useMemo(
    () => inCompany
      .filter((d) => (q ? true : TEST[show](d)) && (!q || matches([d.number, d.number.replace(/\D/g, ""), d.name, d.nameAr, d.iqama, d.phone, d.phone?.replace(/^\+966/, "0"), d.code, d.city, d.car?.plate, d.car?.plate.replace(/\s/g, ""), ...d.apps].filter(Boolean).join(" "), q)))
      .sort(ORDER[sort]),
    [inCompany, q, show, sort],
  );

  const choose = (s: Show) => {
    setShow(s);
    setQ("");
    if (s === "owing") setSort("owes");
    if (s === "papers") setSort("papers");
    window.history.replaceState(null, "", s === "working" ? "/drivers" : `/drivers?show=${s}`);
  };
  const change = (v: "cards" | "table") => {
    setView(v);
    document.cookie = `drivers=${v}; path=/; max-age=31536000; samesite=lax`;
  };
  const shows = SHOWS.filter((s) => s === "working" || s === "all" || (s === "owing" ? drivers.some((d) => d.net !== null) && count(s) : count(s)));

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-2.5">
        <label className="relative min-w-[250px] flex-1 max-sm:basis-full">
          <span className="sr-only">{t.common.search}</span>
          <MagnifyingGlassIcon size={20} className="pointer-events-none absolute start-4 top-1/2 -translate-y-1/2 text-ink-3" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={w.searchPlaceholder} className="input !bg-surface !ps-11 !pe-11" />
          {q ? <button type="button" aria-label={t.common.clear} onClick={() => setQ("")} className="absolute end-2 top-1/2 grid size-8 -translate-y-1/2 place-items-center rounded-lg text-ink-2 hover:bg-raised"><XIcon size={16} weight="bold" /></button> : null}
        </label>
        {companies.length > 1 ? (
          <select aria-label={t.common.company} value={company} onChange={(e) => setCompany(e.target.value)} className="input !w-auto max-w-[220px] !bg-surface max-sm:min-w-0 max-sm:flex-1">
            <option value="">{w.allCompanies}</option>
            {companies.map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}
          </select>
        ) : null}
        <select aria-label={w.sort.name} value={sort} onChange={(e) => setSort(e.target.value as Sort)} className="input !w-auto !bg-surface max-sm:min-w-0 max-sm:flex-1">
          {SORTS.filter((s) => s !== "owes" || drivers.some((d) => d.net !== null)).map((s) => <option key={s} value={s}>{w.sort[s]}</option>)}
        </select>
        <div className="flex rounded-[13px] bg-surface p-1 shadow-[inset_0_0_0_1px_var(--line)]">
          {([["cards", SquaresFourIcon, w.viewCards], ["table", RowsIcon, w.viewTable]] as const).map(([v, I, label]) => (
            <button key={v} type="button" aria-label={label} title={label} aria-pressed={view === v} onClick={() => change(v)} className={`grid size-[38px] place-items-center rounded-[10px] ${view === v ? "bg-ink text-surface" : "text-ink-2 hover:text-ink"}`}><I size={20} weight="fill" /></button>
          ))}
        </div>
      </div>
      <div role="group" aria-label={t.common.status} className="-mx-1 mb-5 flex gap-1 overflow-x-auto px-1 py-1 [scrollbar-width:none]">
        {shows.map((s) => (
          <button key={s} type="button" aria-pressed={!q && show === s} onClick={() => choose(s)} className={`flex min-h-10 shrink-0 items-center gap-2 rounded-full px-4 font-[590] transition-colors ${!q && show === s ? "bg-ink text-surface" : "text-ink-2 hover:bg-sunken hover:text-ink"}`}>
            {w.filters[s]}<span className={`num tnum text-[13px] ${!q && show === s ? "opacity-70" : "text-ink-3"}`}>{count(s)}</span>
          </button>
        ))}
      </div>

      {!list.length ? <div className="card"><Empty icon={UsersThreeIcon} title={t.common.nothingFound} text={t.common.tryOther} /></div>
      : view === "cards" ? (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(232px,1fr))] gap-4 max-sm:grid-cols-2 max-sm:gap-3">
          {list.map((d) => <Badge key={d.id} d={d} t={t} locale={locale} />)}
        </div>
      ) : <Table list={list} />}
    </>
  );
}

function Table({ list }: { list: DriverRow[] }) {
  const { t, locale } = useI18n();
  const router = useRouter();
  const c = t.drivers.columns;
  const money = list.some((d) => d.net !== null);
  return (
    <div className="card overflow-x-auto p-2">
      <table className="table w-full min-w-[880px]">
        <thead>
          <tr><th>{c.driver}</th><th>{c.iqama}</th><th>{c.mobile}</th><th>{c.car}</th><th>{c.papers}</th>{money ? <th className="text-end">{c.money}</th> : null}<th>{c.status}</th></tr>
        </thead>
        <tbody>
          {list.map((d) => {
            const p = paperText(d, t, locale);
            const name = locale === "ar" && d.nameAr ? d.nameAr : d.name;
            return (
              <tr key={d.id} onClick={(e) => (e.target as HTMLElement).closest("a") || router.push(`/drivers/${d.id}`)} className="cursor-pointer">
                <td>
                  <span className="flex items-center gap-3">
                    <Avatar name={d.name} photoId={d.photoId} size={40} />
                    <span className="min-w-0"><a href={`/drivers/${d.id}`} onClick={(e) => { if (!e.ctrlKey && !e.metaKey && !e.shiftKey) { e.preventDefault(); router.push(`/drivers/${d.id}`); } }} className="block font-[610] hover:underline">{name}</a><span className="block text-[13px] text-ink-3">{[d.number, d.city].filter(Boolean).join(" · ")}</span></span>
                  </span>
                </td>
                <td>{d.iqama ? <span className="num tnum">{d.iqama}</span> : <span className="text-ink-3">{t.drivers.kinds[d.kind]}</span>}</td>
                <td><span className="num tnum">{d.phone ? fmtPhone(d.phone) : "—"}</span></td>
                <td>{d.car ? <span className="num font-[590]">{d.car.plate}</span> : <span className="text-ink-3">{t.drivers.noCar}</span>}</td>
                <td><span className="grid w-[124px] gap-1.5"><PaperBar papers={d.papers} t={t} /><span className={`text-[13px] ${p.tone === "bad" ? "text-bad" : p.tone === "warn" ? "text-warn" : "text-ink-2"}`}>{p.text}</span></span></td>
                {money ? <td className="text-end">{d.net ? <Money value={d.net} className={`font-[640] ${d.net < 0 ? "text-bad" : ""}`} /> : <span className="text-ink-3">{t.drivers.even}</span>}</td> : null}
                <td><Chip tone={STATUS_TONE[d.status]}>{t.labels.status[d.status]}</Chip></td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
