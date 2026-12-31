"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { uploadSheetAction } from "@/actions/salary";
import { addMonths, dayInRiyadh } from "@/lib/dates";
import { Field, NoteField, SelectField, SheetForm, TextField } from "../form";
import { useI18n } from "../i18n";
import { CaretDownIcon, FileXlsIcon, HashIcon, TableIcon } from "../icons";
import { Menu, MenuItem } from "../menu";

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
/** "November 2026 salary.xlsx" → "2026-11". Only a suggestion; the person sees it and can change it. */
export function monthIn(name: string): string | null {
  const y = name.match(/20\d\d/)?.[0];
  const word = name.toLowerCase().match(/(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*/)?.[1];
  if (y && word) return `${y}-${String(MONTHS.indexOf(word) + 1).padStart(2, "0")}`;
  const n = name.match(/(20\d\d)[-_. ](0?[1-9]|1[0-2])(?!\d)/);
  return n ? `${n[1]}-${n[2].padStart(2, "0")}` : null;
}

export function UploadButton({ companies, className = "btn btn-primary btn-lg" }: { companies: { id: string; name: string }[]; className?: string }) {
  const { t } = useI18n();
  const router = useRouter();
  const w = t.salary;
  const [open, setOpen] = useState({ on: false, n: 0 });
  const [month, setMonth] = useState(addMonths(dayInRiyadh().slice(0, 7), -1));
  const [read, setRead] = useState(false);
  return (
    <>
      <button type="button" className={className} onClick={() => setOpen((x) => ({ on: true, n: x.n + 1 }))}><FileXlsIcon size={23} weight="fill" />{w.upload}</button>
      {open.n ? (
        <SheetForm key={open.n} open={open.on} onClose={() => setOpen((x) => ({ ...x, on: false }))} title={w.uploadTitle} sub={w.uploadSub} action={uploadSheetAction} submit={w.uploadSubmit} onDone={(r) => { const id = (r.data as { id: string } | undefined)?.id; if (id) router.push(`/payroll/sheet/${id}`); }}>
          <Field label={w.file} hint={w.fileHint}>
            <input type="file" name="file" accept=".xlsx" className="input !py-2.5" onChange={(e) => { const m = monthIn(e.target.files?.[0]?.name ?? ""); setRead(Boolean(m)); if (m) setMonth(m); }} />
          </Field>
          <TextField label={w.month} name="month" type="month" value={month} onChange={(e) => { setMonth(e.target.value); setRead(false); }} hint={read ? w.monthFromName : undefined} />
          {companies.length === 1 ? <input type="hidden" name="companyId" value={companies[0].id} /> : <SelectField label={t.common.company} name="companyId" options={companies.map((c) => ({ value: c.id, label: c.name }))} />}
          <NoteField label={w.note} name="note" />
        </SheetForm>
      ) : null}
    </>
  );
}

export function SalaryFiles() {
  const { t } = useI18n();
  const w = t.salary;
  return (
    <Menu label={w.more} className="btn btn-plain btn-lg" button={<>Excel<CaretDownIcon size={15} weight="bold" /></>}>
      <MenuItem icon={TableIcon} href="/salary-file?kind=blank" newTab>{w.blank}<span className="block text-[13px] font-normal text-ink-3">{w.blankSub}</span></MenuItem>
      <MenuItem icon={HashIcon} href="/salary-file?kind=list" newTab>{w.list}</MenuItem>
    </Menu>
  );
}
