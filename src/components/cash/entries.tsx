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
  const dot = e.group ? <i className="absolute -end-0.5 -bottom-0.5 size-3.5 rounded-[5px] ring-[2.5px] ring-surface" style={{ background: BAR_COLOR[e.group] }} /> : null;
  if (e.car && e.kind === "VEHICLE") return <span className="relative grid h-11 w-[60px] shrink-0 place-items-center"><CarPicture id={`e${e.id}`} body={e.car.body} color={e.car.color} width={60} />{dot}</span>;
  if (e.driver) return <span className="relative mx-2 shrink-0"><Avatar name={e.driver.name} photoId={e.driver.photoId} size={44} />{dot}</span>;
  const I = e.kind === "OFFICE" ? (OFFICE_ICON[e.category ?? "OTHER"] ?? FileTextIcon) : e.kind === "RETURNED" ? HandArrowUpIcon : CalculatorIcon;
  return <span className="relative mx-2 grid size-11 shrink-0 place-items-center rounded-2xl bg-raised text-ink-2"><I size={22} weight="duotone" />{dot}</span>;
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
    <>
      {groups.length > 1 ? (
        <div role="group" aria-label={t.cash.entries} className="-mx-1 mb-2 flex gap-1.5 overflow-x-auto px-1 py-1 [scrollbar-width:none]">
          {(["all", ...groups] as const).map((g) => (
            <button key={g} type="button" aria-pressed={show === g} onClick={() => setShow(g)} className="flex min-h-9 shrink-0 items-center gap-2 rounded-full px-3.5 text-[14px] font-[590] text-ink-2 hover:bg-raised aria-pressed:bg-ink aria-pressed:text-surface">
              {g === "all" ? t.cash.filterAll : <><i className="size-2.5 rounded-[3px]" style={{ background: BAR_COLOR[g] }} />{t.labels.group[g]}</>}
            </button>
          ))}
        </div>
      ) : null}
      {days.map((d) => (
        <section key={d} aria-label={fmtDate(d, locale, "long")} className="grid grid-cols-[46px_minmax(0,1fr)] gap-x-3 border-t border-line py-1.5 first-of-type:border-t-0 max-sm:grid-cols-[34px_minmax(0,1fr)] max-sm:gap-x-1.5">
          <h3 className="pt-3 text-center leading-none">
            <span className="num tnum block text-[19px] font-[680]">{Number(d.slice(8))}</span>
            <span className="mt-1 block text-[12px] text-ink-3">{fmtWeekday(d, locale)}</span>
          </h3>
          <ul>
            {list.filter((e) => e.date === d).map((e) => (
              <li key={e.id} className={`flex items-center gap-3 py-1.5 max-sm:gap-2 ${e.undone !== null ? "opacity-55" : ""}`}>
                <Face e={e} />
                <div className="min-w-0 flex-1">
                  {e.driver && e.kind !== "VEHICLE" ? <Link href={`/drivers/${e.driver.id}?tab=money`} className="block truncate font-[610] hover:underline">{title(e)}</Link> : <p className={`truncate font-[610] ${e.undone !== null ? "line-through" : ""}`}>{title(e)}</p>}
                  <p className="truncate text-[14px] text-ink-2">{e.undone !== null ? `${t.common.undone}: ${e.undone}` : sub(e)}</p>
                </div>
                {e.file ? (
                  <button type="button" aria-label={`${t.cash.receipt}: ${title(e)}`} className="btn btn-quiet btn-icon btn-sm max-sm:hidden" onClick={() => viewer.open([{ id: e.file!.id, pdf: e.file!.pdf, title: `${t.cash.receipt}: ${title(e)}` }])}>
                    <PaperclipIcon size={18} />
                  </button>
                ) : null}
                <Money value={e.amount} plus className={`text-[16.5px] font-[660] ${e.undone !== null ? "line-through" : e.amount > 0 ? "text-good" : ""}`} />
                <Menu label={t.common.more} className="btn btn-quiet btn-icon btn-sm -me-1.5" button={<DotsThreeIcon size={22} weight="bold" />}>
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
      {hidden ? <button type="button" className="link mt-3 text-[14px]" onClick={() => setUndone((v) => !v)} aria-pressed={undone}>{undone ? `${t.common.close}: ${t.common.undone}` : `${t.cash.showUndone} (${hidden})`}</button> : null}
      <SheetForm
        box open={Boolean(undo)} onClose={() => setUndo(null)} action={undoEntryAction} title={t.cash.undoTitle} submit={t.cash.undoSubmit} submitClass="btn-bad btn-lg"
        sub={undo ? <><strong className="text-ink">{title(undo)}, {sar(Math.abs(undo.amount), locale)}</strong><br />{t.cash.undoText}</> : null}
      >
        <input type="hidden" name="entryId" value={undo?.id ?? ""} />
        <NoteField label={t.common.reason} optional={false} name="reason" placeholder={t.cash.undoPlaceholder} autoFocus />
      </SheetForm>
      <span className="sr-only">{fill(t.cash.barLabel, { period })}</span>
    </>
  );
}
