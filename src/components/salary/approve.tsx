"use client";

import { useState } from "react";
import { approveSheetAction, cancelSheetAction, sheetColumnsAction } from "@/actions/salary";
import type { SheetFile } from "@/lib/salary/view";
import { fill, fmtPeriod, sar } from "@/lib/format";
import { NoteField, SelectField, SheetForm } from "../form";
import { useI18n } from "../i18n";
import { ArrowUUpLeftIcon, CheckIcon, DotsThreeIcon, FileXlsIcon, HashIcon, PrinterIcon, TableIcon } from "../icons";
import { Menu, MenuItem, MenuLine } from "../menu";
import { Money } from "../riyal";

const KEYS = ["number", "name", "name2", "courier", "net", "advance"] as const;

/** The last look: the numbers that must match the Excel, and one button that says what will happen. */
export function ApproveStep({ s, open, canApprove }: { s: SheetFile; open: boolean; canApprove: boolean }) {
  const { t, locale } = useI18n();
  const w = t.salary;
  const [ask, setAsk] = useState(false);
  const x = s.sums;
  const line = (label: string, v: number, strong?: boolean) => <div className="flex items-baseline justify-between gap-6 border-b border-line py-3"><dt className={strong ? "font-[640]" : "text-ink-2"}>{label}</dt><dd><Money value={v} className={strong ? "display text-[30px]" : "text-[18px] font-[620]"} /></dd></div>;
  const values = { period: fmtPeriod(s.period, locale), n: s.lines.length, pay: sar(x.pay, locale), take: sar(x.take, locale) };
  return (
    <section className="card grid gap-x-12 gap-y-6 p-7 max-md:p-5 lg:grid-cols-2">
      <div>
        <p className="mb-3 text-ink-2">{w.approveText}</p>
        <dl>{line(w.sumNet, x.net)}{line(w.sumTake, -x.take)}{x.below ? line(w.sumBelow, s.lines.filter((l) => l.net < 0).reduce((a, l) => a - l.net, 0)) : null}{line(w.sumPay, x.pay, true)}</dl>
      </div>
      <div className="grid content-between gap-6">
        <dl>{line(w.sumOwed, x.owed)}{line(w.sumAfter, x.after)}</dl>
        <div className="grid gap-3">
          <p className="text-[14.5px] text-ink-2">{open ? w.approveWait : canApprove ? w.approveOnce : w.approveRight}</p>
          <button type="button" disabled={open || !canApprove} onClick={() => setAsk(true)} className="btn btn-primary btn-lg"><CheckIcon size={21} weight="bold" />{w.approve}</button>
        </div>
      </div>
      <SheetForm box open={ask} onClose={() => setAsk(false)} title={fill(w.approveTitle, values)} sub={fill(w.approveSub, values)} action={approveSheetAction} submit={w.approveSubmit}>
        <input type="hidden" name="id" value={s.id} /><input type="hidden" name="drivers" value={s.lines.length} />
        {(["net", "take", "pay"] as const).map((k) => <input key={k} type="hidden" name={k} value={x[k].toFixed(2)} />)}
      </SheetForm>
    </section>
  );
}

/** The Excel files of this sheet, which column is what, and cancelling. */
export function SheetMenu({ s, canEdit, canCancel }: { s: SheetFile; canEdit: boolean; canCancel: boolean }) {
  const { t, locale } = useI18n();
  const w = t.salary;
  const [open, setOpen] = useState<{ what: "columns" | "cancel"; on: boolean } | null>(null);
  const period = fmtPeriod(s.period, locale);
  return (
    <>
      <a href={`/salary-file?kind=numbers&id=${s.id}`} title={w.withNumbersSub} className="btn btn-plain"><FileXlsIcon size={20} weight="duotone" />{w.withNumbers}</a>
      <Menu label={w.more} className="btn btn-plain btn-icon" button={<DotsThreeIcon size={24} weight="bold" />}>
        {s.fileId ? <MenuItem icon={FileXlsIcon} href={`/files/${s.fileId}?download=1`} newTab>{w.original}</MenuItem> : null}
        <MenuItem icon={HashIcon} href="/salary-file?kind=list" newTab>{w.list}</MenuItem>
        {s.status === "POSTED" ? <MenuItem icon={PrinterIcon} href={`/print/slips/${s.id}`} newTab>{w.slips}</MenuItem> : null}
        {canEdit && s.status === "DRAFT" ? <MenuItem icon={TableIcon} onClick={() => setOpen({ what: "columns", on: true })}>{w.columns}</MenuItem> : null}
        {canCancel && s.status !== "CANCELLED" ? <><MenuLine /><MenuItem icon={ArrowUUpLeftIcon} tone="bad" onClick={() => setOpen({ what: "cancel", on: true })}>{w.cancel}</MenuItem></> : null}
      </Menu>
      {open?.what === "columns" ? (
        <SheetForm open={open.on} onClose={() => setOpen({ ...open, on: false })} title={w.columns} sub={w.columnsSub} action={sheetColumnsAction} submit={w.columnsSave}>
          <input type="hidden" name="id" value={s.id} />
          {KEYS.map((k) => <SelectField key={k} label={w.col[k]} name={k} defaultValue={String(s.columns[k] ?? "")} empty={k === "net" ? undefined : w.noColumn} options={s.headers.map((h) => ({ value: String(h.col), label: h.text }))} />)}
        </SheetForm>
      ) : null}
      {open?.what === "cancel" ? (
        <SheetForm box open={open.on} onClose={() => setOpen({ ...open, on: false })} title={fill(w.cancelTitle, { period })} sub={s.status === "POSTED" ? w.cancelPosted : w.cancelDraft} action={cancelSheetAction} submit={w.cancelSubmit} submitClass="btn-bad btn-lg">
          <input type="hidden" name="id" value={s.id} /><NoteField label={w.cancelReason} name="reason" optional={false} autoFocus />
        </SheetForm>
      ) : null}
    </>
  );
}
