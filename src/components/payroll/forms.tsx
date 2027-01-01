"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { cancelPayrollAction, importPayrollAction, linkRiderAction, paySalariesAction, postPayrollAction, recalculateAction } from "@/actions/payroll";
import { fill, fmtPeriod, sar } from "@/lib/format";
import type { RunFile, Unpaid } from "@/lib/payroll/view";
import { Avatar } from "../avatar";
import { ActionForm, Choice, Field, SelectField, SheetForm, Submit, TextField } from "../form";
import { useI18n } from "../i18n";
import { ArrowsClockwiseIcon, CheckIcon, UploadSimpleIcon } from "../icons";
import { Picker } from "../picker";
import { driverItem } from "../quick/items";
import { useOptions } from "../quick/options";
import { Money } from "../riyal";

export function ImportButton({ companies, className = "btn btn-primary" }: { companies: { id: string; name: string }[]; className?: string }) {
  const { t } = useI18n();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const p = t.payroll;
  return (
    <>
      <button type="button" className={className} onClick={() => setOpen(true)}><UploadSimpleIcon size={18} weight="bold" />{p.import}</button>
      <SheetForm open={open} onClose={() => setOpen(false)} title={p.importTitle} sub={p.importSub} action={importPayrollAction} submit={p.importSubmit} onDone={(r) => { const id = (r as { data?: { id: string } }).data?.id; if (id) router.push(`/payroll/${id}`); }}>
        <SelectField label={t.common.company} name="companyId" options={companies.map((c) => ({ value: c.id, label: c.name }))} />
        <Field label={p.file} hint={p.fileHint}><input type="file" name="file" accept=".xlsx" className="input !py-2.5" /></Field>
        <TextField label={p.month} name="month" type="month" hint={p.monthHint} optional />
      </SheetForm>
    </>
  );
}

/** Salaries that wait for the bank. All are chosen at first; one press marks them as paid. */
export function PayList({ list, today, canPay }: { list: Unpaid[]; today: string; canPay: boolean }) {
  const { t, locale } = useI18n();
  const p = t.payroll;
  /** Nobody is chosen at first, so nobody is paid by mistake. */
  const [on, setOn] = useState<string[]>([]);
  const [open, setOpen] = useState(false);
  const [how, setHow] = useState<"BANK_TRANSFER" | "WPS" | "CASH">("BANK_TRANSFER");
  const chosen = list.filter((d) => on.includes(d.id));
  const total = chosen.reduce((a, d) => a + Math.round(d.pay * 100), 0) / 100;
  return (
    <>
      {canPay && list.length > 1 ? (
        <label className="row cursor-pointer border-b border-line py-2 text-ink-2">
          <input type="checkbox" className="size-4.5 shrink-0 accent-[var(--brand)]" checked={chosen.length === list.length} ref={(el) => { if (el) el.indeterminate = chosen.length > 0 && chosen.length < list.length; }} onChange={(e) => setOn(e.target.checked ? list.map((d) => d.id) : [])} />
          {p.chooseAll}
        </label>
      ) : null}
      <ul className="divide-y divide-line">
        {list.map((d) => (
          <li key={d.id}>
            <label className={`row py-2 ${canPay ? "cursor-pointer" : ""}`}>
              {canPay ? <input type="checkbox" className="size-4.5 shrink-0 accent-[var(--brand)]" checked={on.includes(d.id)} onChange={(e) => setOn((x) => (e.target.checked ? [...x, d.id] : x.filter((y) => y !== d.id)))} /> : null}
              <Avatar name={d.name} photoId={d.photoId} size={32} />
              <span className="min-w-0 flex-1 leading-snug"><span className="block truncate font-medium">{locale === "ar" && d.nameAr ? d.nameAr : d.name}</span><span className="num block truncate text-sm text-ink-3">{d.iban ?? ""}</span></span>
              <Money value={d.pay} className="font-medium" />
            </label>
          </li>
        ))}
      </ul>
      {canPay ? <button type="button" disabled={!chosen.length} className="btn btn-primary btn-lg mt-4 w-full" onClick={() => setOpen(true)}><CheckIcon size={18} weight="bold" />{chosen.length ? fill(p.payAll, { amount: sar(total, locale), n: chosen.length }) : p.payChoose}</button> : null}
      <SheetForm box open={open} onClose={() => setOpen(false)} title={p.payTitle} sub={p.paySub} action={paySalariesAction} submit={fill(p.paySubmit, { amount: sar(total, locale) })}>
        {chosen.map((d) => <input key={d.id} type="hidden" name="driverId" value={d.id} />)}
        <input type="hidden" name="amount" value={total} />
        <Choice name="method" label={p.payHow} value={how} onChange={setHow} options={(["BANK_TRANSFER", "WPS", "CASH"] as const).map((v) => ({ value: v, label: t.labels.method[v] }))} />
        <TextField label={p.payWhen} name="date" type="date" defaultValue={today} />
      </SheetForm>
    </>
  );
}

export function LinkIds({ runId, ids }: { runId: string; ids: string[] }) {
  const { t, locale } = useI18n();
  const o = useOptions();
  const [who, setWho] = useState<Record<string, string>>({});
  return (
    <div className="grid gap-5">
      {ids.map((id) => (
        <ActionForm key={id} action={linkRiderAction} className="grid grid-cols-[110px_minmax(0,1fr)_auto] items-end gap-4 max-md:grid-cols-1">
          <input type="hidden" name="runId" value={runId} /><input type="hidden" name="externalId" value={id} />
          <span className="num tnum pb-2.5 text-lg font-semibold">{id}</span>
          <Picker name="driverId" label={t.payroll.linkTitle} placeholder={t.cash.form.searchDriver} value={who[id] ?? ""} onChange={(v) => setWho((x) => ({ ...x, [id]: v }))} items={o ? o.drivers.map((d) => ({ ...driverItem(d, locale, t), end: undefined })) : null} />
          <Submit className="btn-ink" disabled={!who[id]}>{t.payroll.link}</Submit>
        </ActionForm>
      ))}
    </div>
  );
}

export function RunButtons({ run }: { run: Pick<RunFile, "id" | "period" | "status"> & { drivers: number; unlinked: number } }) {
  const { t, locale } = useI18n();
  const [open, setOpen] = useState<"post" | "cancel" | null>(null);
  const p = t.payroll;
  const period = fmtPeriod(run.period, locale);
  if (run.status === "CANCELLED") return null;
  const id = <input type="hidden" name="runId" value={run.id} />;
  return (
    <>
      <button type="button" className="btn btn-quiet" onClick={() => setOpen("cancel")}>{p.cancel}</button>
      {run.status === "DRAFT" ? (
        <>
          <ActionForm action={recalculateAction}>{id}<Submit className="btn-plain" icon={ArrowsClockwiseIcon}>{p.recalc}</Submit></ActionForm>
          <button type="button" className="btn btn-primary" disabled={run.unlinked > 0} onClick={() => setOpen("post")}><CheckIcon size={18} weight="bold" />{p.post}</button>
        </>
      ) : null}
      <SheetForm box open={open === "post"} onClose={() => setOpen(null)} title={fill(p.postTitle, { period })} sub={fill(p.postText, { n: run.drivers })} action={postPayrollAction} submit={p.post}>{id}</SheetForm>
      <SheetForm box open={open === "cancel"} onClose={() => setOpen(null)} title={fill(p.cancelTitle, { period })} sub={run.status === "POSTED" ? p.cancelPosted : p.cancelDraft} action={cancelPayrollAction} submit={p.cancelSubmit} submitClass="btn-bad btn-lg">{id}</SheetForm>
    </>
  );
}
