"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { voidCostAction } from "@/actions/costs";
import type { Coming, CostView } from "@/lib/costs/view";
import { addMonths } from "@/lib/dates";
import { fill, fmtDate, fmtPeriod, matches, plural, sar } from "@/lib/format";
import { Avatar } from "../avatar";
import { NoteField, SheetForm } from "../form";
import { useI18n } from "../i18n";
import { ArrowUUpLeftIcon, DotsThreeIcon, MagnifyingGlassIcon, PaperclipIcon, PlusIcon, PrinterIcon, SignatureIcon, StampIcon, UserIcon } from "../icons";
import { Menu, MenuItem } from "../menu";
import { QuickButton } from "../quick/provider";
import { Money, Say } from "../riyal";
import { Chip, Empty } from "../ui";

const FILTERS = ["all", "open", "iqama", "transfer", "licence"] as const;
type Filter = (typeof FILTERS)[number];
const fits: Record<Filter, (c: CostView) => boolean> = {
  all: () => true, open: (c) => c.left > 0, iqama: (c) => ["IQAMA", "WORK_PERMIT", "LEVY", "IQAMA_FINE"].includes(c.type), transfer: (c) => c.type.startsWith("TRANSFER"), licence: (c) => ["LICENSE", "DRIVING_SCHOOL", "LICENSE_TRANSLATE", "TGA_CARD"].includes(c.type),
};

/** Every cost in one table: what it was, who paid which part, and how much of the driver's part is still open. */
export function Costs({ list, driverId, canEdit }: { list: CostView[]; driverId?: string; canEdit: boolean }) {
  const { t, locale } = useI18n();
  const w = t.costs;
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [undo, setUndo] = useState<{ c: CostView; on: boolean } | null>(null);
  const shown = useMemo(() => list.filter((c) => fits[filter](c) && matches([c.driver.name, c.driver.nameAr, c.driver.number, c.label, c.reference, c.note].filter(Boolean).join(" "), q)), [list, q, filter]);

  const What = ({ c }: { c: CostView }) => (
    <div className="min-w-0 leading-snug">
      <p className={`font-medium ${c.undone !== null ? "line-through" : ""}`} dir="auto">{c.label}</p>
      <p className="flex flex-wrap items-center gap-x-2 text-sm text-ink-3">
        <span>{c.from && c.to ? fill(w.coversText, { from: fmtDate(c.from, locale, "short"), to: fmtDate(c.to, locale) }) : fmtDate(c.date, locale)}</span>
        {c.reference ? <span className="num">{c.reference}</span> : null}
        {c.file ? <a href={`/files/${c.file.id}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-ink-2 hover:underline"><PaperclipIcon size={14} />{w.receipt}</a> : null}
        {c.agreement ? <a href={`/files/${c.agreement.id}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-ink-2 hover:underline"><SignatureIcon size={14} />{w.agreement}</a> : null}
        {c.undone !== null ? <span dir="auto">{t.common.undone}: {c.undone}</span> : null}
      </p>
    </div>
  );
  const Plan = ({ c }: { c: CostView }) => (c.monthly && c.first ? <span className="block text-sm text-ink-3">{c.monthly >= c.driverPart ? fmtPeriod(c.first, locale) : <Say>{fill(w.planShort, { amount: sar(c.monthly, locale) })}</Say>}</span> : null);
  const More = ({ c }: { c: CostView }) => (
    <Menu label={t.common.more} className="btn btn-quiet btn-icon btn-sm" button={<DotsThreeIcon size={18} weight="bold" />}>
      {driverId ? null : <MenuItem icon={UserIcon} href={`/drivers/${c.driver.id}?tab=costs`}>{c.driver.name}</MenuItem>}
      {c.driverPart ? <MenuItem icon={PrinterIcon} href={`/print/cost/${c.id}`} newTab>{w.print}</MenuItem> : null}
      {canEdit && c.undone === null ? <MenuItem icon={ArrowUUpLeftIcon} onClick={() => setUndo({ c, on: true })}>{w.undo}</MenuItem> : null}
    </Menu>
  );
  const Sum = ({ v }: { v: number }) => (v ? <Money value={v} /> : <span className="text-ink-3">–</span>);

  if (!list.length) return <div className="card"><Empty icon={StampIcon} title={w.empty} text={driverId ? w.emptyDriver : w.emptyText}><QuickButton q={{ kind: "cost", driverId }}><PlusIcon size={18} weight="bold" />{w.add}</QuickButton></Empty></div>;
  return (
    <section>
      {driverId && list.length < 6 ? null : (
        <div className="mb-3 flex flex-wrap items-center gap-x-6 gap-y-3">
          <label className="relative min-w-[230px] max-w-[420px] flex-1"><MagnifyingGlassIcon size={18} className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-ink-3" /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder={w.search} aria-label={w.search} className="input !ps-9" /></label>
          <div className="tabs">
            {FILTERS.map((f) => <button key={f} type="button" aria-pressed={filter === f} onClick={() => setFilter(f)} className="tab">{w.filters[f]}</button>)}
          </div>
        </div>
      )}
      {shown.length ? (
        <>
          <div className="card overflow-x-auto max-md:hidden">
            <table className="table min-w-[820px]">
              <thead><tr><th>{w.cost}</th>{driverId ? null : <th>{w.driver}</th>}<th className="!text-end">{w.sumCompany}</th><th className="!text-end">{w.sumDriver}</th><th className="!text-end">{w.sumLeft}</th><th className="!text-end">{w.sum}</th><th className="w-10"><span className="sr-only">{t.common.more}</span></th></tr></thead>
              <tbody>
                {shown.map((c) => (
                  <tr key={c.id} className={`align-top ${c.undone !== null ? "opacity-55" : ""}`}>
                    <td className="max-w-[320px]"><What c={c} /></td>
                    {driverId ? null : <td><Link href={`/drivers/${c.driver.id}?tab=costs`} className="flex items-center gap-2.5"><Avatar name={c.driver.name} photoId={c.driver.photoId} size={28} /><span className="truncate">{locale === "ar" && c.driver.nameAr ? c.driver.nameAr : c.driver.name}</span></Link></td>}
                    <td className="text-end"><Sum v={c.company} />{c.other ? <span className="block text-sm text-ink-3">{c.otherName ?? w.other} <Money value={c.other} /></span> : null}</td>
                    <td className="text-end"><Sum v={c.driverPart} />{c.driverPart && c.plan === "PAID" ? <span className="block text-sm text-ink-3">{w.paidSelf}</span> : null}</td>
                    <td className="text-end">{c.left > 0 && c.undone === null ? <><Money value={c.left} className="font-medium text-bad" /><Plan c={c} /></> : <span className="text-ink-3">–</span>}</td>
                    <td className="text-end"><Money value={c.total} className={`font-medium ${c.undone !== null ? "line-through" : ""}`} /></td>
                    <td className="!ps-0"><More c={c} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <ul className="card divide-y divide-line md:hidden">
            {shown.map((c) => (
              <li key={c.id} className={`grid grid-cols-[minmax(0,1fr)_auto_32px] gap-x-3 px-4 py-3 ${c.undone !== null ? "opacity-55" : ""}`}>
                <div className="min-w-0"><What c={c} />{driverId ? null : <Link href={`/drivers/${c.driver.id}?tab=costs`} className="mt-1 flex items-center gap-2 text-sm"><Avatar name={c.driver.name} photoId={c.driver.photoId} size={20} />{locale === "ar" && c.driver.nameAr ? c.driver.nameAr : c.driver.name}</Link>}</div>
                <div className="text-end"><Money value={c.total} className={`font-medium ${c.undone !== null ? "line-through" : ""}`} />{c.left > 0 && c.undone === null ? <span className="block text-sm text-bad"><Say>{fill(w.leftShort, { left: sar(c.left, locale) })}</Say></span> : null}</div>
                <More c={c} />
              </li>
            ))}
          </ul>
        </>
      ) : <p className="card px-6 py-10 text-center text-ink-2">{t.common.nothingFound}</p>}
      {undo ? (
        <SheetForm key={undo.c.id} box open={undo.on} onClose={() => setUndo({ ...undo, on: false })} title={w.undoTitle} sub={w.undoText} action={voidCostAction} submit={w.undoSubmit} submitClass="btn-bad btn-lg">
          <input type="hidden" name="id" value={undo.c.id} />
          <NoteField label={t.common.reason} name="reason" optional={false} autoFocus />
        </SheetForm>
      ) : null}
    </section>
  );
}

/** The parts as one thin bar with words, so nobody needs to know the colours. */
export function Parts({ c }: { c: Pick<CostView, "company" | "driverPart" | "other" | "total" | "otherName"> }) {
  const { t } = useI18n();
  const w = t.costs;
  const list: [string, number, string][] = [[w.company, c.company, "bg-brand"], [w.driver, c.driverPart, "bg-c-salaries"], [c.otherName ?? w.other, c.other, "bg-c-office"]];
  const on = list.filter(([, v]) => v > 0);
  return (
    <>
      <span aria-hidden className="flex h-2 gap-0.5 overflow-hidden rounded-full">{on.map(([l, v, k]) => <i key={l} className={`h-full ${k}`} style={{ width: `${(v / c.total) * 100}%` }} />)}</span>
      {on.length > 1 ? <span className="mt-1.5 flex flex-wrap gap-x-4 text-sm">{on.map(([l, v, k]) => <span key={l} className="flex items-center gap-1.5"><i className={`size-2 rounded-full ${k}`} />{l} <Money value={v} className="font-medium" /></span>)}</span> : null}
    </>
  );
}

/** Iqamas that end soon, each with one press to add the renewal. */
export function ComingUp({ list }: { list: Coming[] }) {
  const { t, locale } = useI18n();
  const w = t.costs;
  const [all, setAll] = useState(false);
  if (!list.length) return null;
  return (
    <section className="mb-8">
      <h2 className="head mb-3 text-lg">{w.coming}</h2>
      <ul className="card grid gap-x-10 px-4 lg:grid-cols-2">
        {list.slice(0, all ? undefined : 6).map((x) => (
          <li key={x.id} className="flex min-h-12 items-center gap-4 border-t border-line py-2 lg:[&:nth-child(-n+2)]:border-t-0 max-lg:first:border-t-0">
            <Link href={`/drivers/${x.driver.id}`} className="row min-w-0 flex-1 hover:underline"><Avatar name={x.driver.name} photoId={x.driver.photoId} size={28} /><span className="min-w-0 truncate font-medium">{locale === "ar" && x.driver.nameAr ? x.driver.nameAr : x.driver.name}</span></Link>
            <span className={`text-sm ${x.days < 0 ? "text-bad" : x.days < 31 ? "text-warn" : "text-ink-2"}`} title={fmtDate(x.expires, locale)}>{plural(x.days < 0 ? w.ago : w.inDays, Math.abs(x.days), locale)}</span>
            <QuickButton q={{ kind: "cost", driverId: x.driver.id, type: "IQAMA" }} className="btn btn-plain btn-sm">{w.renew}</QuickButton>
          </li>
        ))}
      </ul>
      {list.length > 6 && !all ? <button type="button" className="link mt-2 text-sm" onClick={() => setAll(true)}>{t.common.seeAll} ({list.length})</button> : null}
    </section>
  );
}
