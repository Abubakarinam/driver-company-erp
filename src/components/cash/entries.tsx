"use client";

import Link from "next/link";
import { useState } from "react";
import { undoEntryAction } from "@/actions/cash";
import type { EntryView } from "@/lib/cash/view";
import { fill, fmtDate, fmtWeekday, sar } from "@/lib/format";
import { Avatar } from "../avatar";
import { CarPicture } from "../car-picture";
import { NoteField, SheetForm } from "../form";
import { useI18n } from "../i18n";
import {
  ArrowUUpLeftIcon, BankIcon, CalculatorIcon, DotsThreeIcon, DropIcon, FileTextIcon, HandArrowUpIcon, PackageIcon, PaperclipIcon, PrinterIcon, ReceiptIcon, SteeringWheelIcon, UserIcon, WrenchIcon, type Icon,
} from "../icons";
import { Menu, MenuItem } from "../menu";
import { Money } from "../riyal";
import { useViewer } from "../viewer";
import { BAR_COLOR, type BarKey } from "./colors";

const OFFICE_ICON: Record<string, Icon> = { SUPPLIES: PackageIcon, FOOD: DropIcon, BILLS: ReceiptIcon, GOVERNMENT: BankIcon, TRANSPORT: SteeringWheelIcon, REPAIRS: WrenchIcon, OTHER: FileTextIcon };

function Face({ e }: { e: EntryView }) {
  if (e.car && e.kind === "VEHICLE") return <span className="grid w-10 shrink-0 place-items-center"><CarPicture id={`e${e.id}`} body={e.car.body} color={e.car.color} width={e.car.body === "MOTORCYCLE" ? 30 : 42} /></span>;
  if (e.driver) return <span className="grid w-10 shrink-0 place-items-center"><Avatar name={e.driver.name} photoId={e.driver.photoId} size={30} /></span>;
  const I = e.kind === "OFFICE" ? (OFFICE_ICON[e.category ?? "OTHER"] ?? FileTextIcon) : e.kind === "RETURNED" ? HandArrowUpIcon : CalculatorIcon;
  return <span className="grid w-10 shrink-0 place-items-center text-ink-2"><I size={18} /></span>;
}

export function Entries({ entries, open, canUndo, period }: { entries: EntryView[]; open: boolean; canUndo: boolean; period: string }) {
  const { t, locale } = useI18n();
  const [show, setShow] = useState<Exclude<BarKey, "left"> | "all">("all");
  const [undone, setUndone] = useState(false);
  const [undo, setUndo] = useState<EntryView | null>(null);
  const viewer = useViewer();

  const live = entries.filter((e) => e.undone === null);
  const groups = (["drivers", "salaries", "office", "cars"] as const).filter((g) => live.some((e) => e.group === g));
  const list = entries.filter((e) => (undone || e.undone === null) && (show === "all" || e.group === show));
  const days = [...new Set(list.map((e) => e.date))];
  const hidden = entries.length - live.length;
  const name = (e: EntryView) => (e.driver ? (locale === "ar" && e.driver.nameAr ? e.driver.nameAr : e.driver.name) : "");
  const title = (e: EntryView) => (e.kind === "OFFICE" ? (e.description ?? t.labels.cash.OFFICE) : e.kind === "VEHICLE" ? `${t.labels.carCost[(e.category ?? "OTHER") as keyof typeof t.labels.carCost]} ${e.car?.plate ?? ""}` : e.driver ? name(e) : t.labels.cash[e.kind]);
  const sub = (e: EntryView) => [
    e.kind === "OFFICE" ? e.own ? (locale === "ar" ? e.own.ar : e.own.en) : t.labels.office[(e.category ?? "OTHER") as keyof typeof t.labels.office] : e.kind === "VEHICLE" ? e.description : t.labels.cash[e.kind],
    e.kind === "VEHICLE" && e.driver ? name(e) : e.kind !== "OFFICE" && e.kind !== "VEHICLE" ? e.description : null,
  ].filter(Boolean).join(" · ");

  return (
    <div className="min-w-0">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
        <h2 className="head text-lg">{t.cash.entries}</h2>
        {groups.length > 1 ? (
          <div role="group" aria-label={t.cash.entries} className="flex flex-wrap gap-1">
            {(["all", ...groups] as const).map((g) => (
              <button key={g} type="button" aria-pressed={show === g} onClick={() => setShow(g)} className={`flex min-h-8 items-center gap-1.5 rounded-md px-2.5 text-sm pointer-coarse:min-h-10 ${show === g ? "bg-sunken font-medium text-ink" : "text-ink-2 hover:bg-raised hover:text-ink"}`}>
                {g === "all" ? t.cash.filterAll : <><i className="size-2 rounded-[2px]" style={{ background: BAR_COLOR[g] }} />{t.labels.group[g]}</>}
              </button>
            ))}
          </div>
        ) : null}
      </div>
      <div className="card overflow-hidden">
        {days.map((d) => (
          <section key={d} aria-label={fmtDate(d, locale, "long")} className="border-t border-line first:border-t-0">
            <ul>
              {list.filter((e) => e.date === d).map((e, i) => (
                <li key={e.id} className={`grid grid-cols-[64px_40px_minmax(0,1fr)_140px_32px_110px_32px] items-center gap-x-3 py-2 ps-4 pe-2.5 max-lg:grid-cols-[52px_40px_minmax(0,1fr)_auto_32px] max-sm:gap-x-2 ${i ? "before:absolute relative before:start-[80px] before:end-0 before:top-0 before:border-t before:border-line max-lg:before:start-[68px]" : ""} ${e.undone !== null ? "opacity-55" : ""}`}>
                  {i ? <span /> : <h3 className="text-sm leading-tight"><span className="tnum block font-medium">{fmtDate(d, locale, "short")}</span><span className="block text-xs text-ink-3">{fmtWeekday(d, locale)}</span></h3>}
                  <Face e={e} />
                  <div className="min-w-0 leading-snug">
                    {e.driver && e.kind !== "VEHICLE" ? <Link href={`/drivers/${e.driver.id}?tab=money`} className="block truncate font-medium">{title(e)}</Link> : <p className={`truncate font-medium ${e.undone !== null ? "line-through" : ""}`}>{title(e)}</p>}
                    <p className="truncate text-sm text-ink-2">{e.undone !== null ? `${t.common.undone}: ${e.undone}` : sub(e)}</p>
                  </div>
                  <span className="flex items-center gap-1.5 text-sm text-ink-2 max-lg:hidden">{e.group ? <><i className="size-2 shrink-0 rounded-[2px]" style={{ background: BAR_COLOR[e.group] }} /><span className="truncate">{t.labels.group[e.group]}</span></> : null}</span>
                  <span className="max-lg:hidden">{e.file ? (
                    <button type="button" aria-label={`${t.cash.receipt}: ${title(e)}`} className="btn btn-quiet btn-icon btn-sm" onClick={() => viewer.open([{ id: e.file!.id, pdf: e.file!.pdf, title: `${t.cash.receipt}: ${title(e)}` }])}>
                      <PaperclipIcon />
                    </button>
                  ) : null}</span>
                  <span className="text-end"><Money value={e.amount} plus className={`font-medium ${e.undone !== null ? "line-through" : e.amount > 0 ? "text-good" : ""}`} /></span>
                  <Menu label={t.common.more} className="btn btn-quiet btn-icon btn-sm" button={<DotsThreeIcon size={18} weight="bold" />}>
                    {e.file ? <MenuItem icon={PaperclipIcon} onClick={() => viewer.open([{ id: e.file!.id, pdf: e.file!.pdf, title: t.cash.receipt }])}>{t.cash.receipt}</MenuItem> : null}
                    <MenuItem icon={PrinterIcon} href={`/print/voucher/${e.id}`} newTab>{t.cash.voucher}</MenuItem>
                    {e.driver ? <MenuItem icon={UserIcon} href={`/drivers/${e.driver.id}?tab=money`}>{name(e)}</MenuItem> : null}
                    {open && canUndo && e.undone === null ? <MenuItem icon={ArrowUUpLeftIcon} tone="bad" onClick={() => setUndo(e)}>{t.common.undo}</MenuItem> : null}
                  </Menu>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
      {hidden ? <button type="button" className="link mt-3 text-sm" onClick={() => setUndone((v) => !v)} aria-pressed={undone}>{undone ? `${t.common.close}: ${t.common.undone}` : `${t.cash.showUndone} (${hidden})`}</button> : null}
      <SheetForm
        box open={Boolean(undo)} onClose={() => setUndo(null)} action={undoEntryAction} title={t.cash.undoTitle} submit={t.cash.undoSubmit} submitClass="btn-bad btn-lg"
        sub={undo ? <><strong className="text-ink">{title(undo)}, {sar(Math.abs(undo.amount), locale)}</strong><br />{t.cash.undoText}</> : null}
      >
        <input type="hidden" name="entryId" value={undo?.id ?? ""} />
        <NoteField label={t.common.reason} optional={false} name="reason" placeholder={t.cash.undoPlaceholder} autoFocus />
      </SheetForm>
      <span className="sr-only">{fill(t.cash.barLabel, { period })}</span>
    </div>
  );
}
