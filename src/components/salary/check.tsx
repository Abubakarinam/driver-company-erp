"use client";

import { useTransition } from "react";
import { acceptPointAction, sheetTotalAction } from "@/actions/salary";
import type { SheetFile, SheetRowView } from "@/lib/salary/view";
import { fill, plural, sar } from "@/lib/format";
import { ActionForm, Submit, TextField } from "../form";
import { useI18n } from "../i18n";
import { CheckCircleIcon, CheckIcon, WarningIcon } from "../icons";
import { Money } from "../riyal";
import { useToast } from "../toast";
import { RowHead, Who } from "./bits";
import { Cells } from "./cells";

const AMOUNT_A = ["NEGATIVE", "BIG", "SMALL", "PARTS_DIFFER"];

/** Step 2. Two totals side by side, then only the rows that need eyes. */
export function CheckStep({ s, canEdit }: { s: SheetFile; canEdit: boolean }) {
  const { t, locale } = useI18n();
  const w = t.salary;
  const toast = useToast();
  const [busy, start] = useTransition();
  const say = (p: SheetRowView["points"][number]) => fill(w.points[p.code], { a: p.a ? (AMOUNT_A.includes(p.code) ? sar(Number(p.a), locale) : p.a) : "", b: p.b ? (p.code === "PARTS_DIFFER" ? sar(Number(p.b), locale) : p.b) : "" });
  const accept = (id: string, code: string, on: boolean) => start(async () => { const r = await acceptPointAction(id, code, on); if (!r.ok) toast(r.error, true); });
  const rows = s.rows.filter((r) => r.points.length).sort((a, b) => b.open - a.open || a.rowNo - b.rowNo);
  const same = s.expected !== null && s.expected === s.total;
  const diff = s.expected === null ? 0 : Math.abs(Math.round((s.total - s.expected) * 100)) / 100;
  return (
    <div className="grid gap-6">
      <section className={`rounded-card p-6 ${same ? "bg-good-soft" : s.totalOk ? "card" : "bg-warn-soft"}`}>
        <div className="flex flex-wrap items-end gap-x-14 gap-y-4">
          <div><p className="text-[14px] text-ink-2">{w.totalExcel}</p>{s.expected !== null ? <Money value={s.expected} className="display text-[32px]" /> : <span className="display text-[32px] text-ink-3">?</span>}</div>
          <span aria-hidden className="display pb-1 text-[28px] text-ink-3">{same ? "=" : "≠"}</span>
          <div><p className="text-[14px] text-ink-2">{w.totalOurs}</p><Money value={s.total} className="display text-[32px]" /></div>
          <p className={`flex min-w-[220px] flex-1 items-center gap-2 pb-1.5 font-[620] ${same ? "text-good" : "text-warn"}`}>{same ? <CheckCircleIcon size={24} weight="fill" /> : <WarningIcon size={24} weight="fill" className="shrink-0" />}{same ? w.totalOk : s.expected === null ? w.totalAsk : fill(w.totalOff, { amount: sar(diff, locale) })}</p>
        </div>
        {!same && canEdit ? (
          <ActionForm action={sheetTotalAction} className="mt-5 flex flex-wrap items-end gap-3 [&_.input]:bg-surface">
            <input type="hidden" name="id" value={s.id} />
            {s.hasFileTotal ? null : <TextField label={w.totalExcel} name="typed" inputMode="decimal" ltr defaultValue={s.expected ?? ""} className="w-[190px]" />}
            {s.expected !== null ? <TextField label={w.totalReason} name="reason" defaultValue={s.totalReason ?? ""} className="min-w-[240px] flex-1" /> : null}
            <Submit className="btn-ink">{w.totalSave}</Submit>
          </ActionForm>
        ) : s.totalReason ? <p className="mt-3 text-ink-2" dir="auto">{s.totalReason}</p> : null}
      </section>

      {rows.length ? (
        <section>
          <p className="mb-4 text-ink-2">{w.checkText}</p>
          <ul className="card divide-y divide-line overflow-hidden">
            {rows.map((r) => (
              <li key={r.id} className="flex">
                <RowHead n={r.rowNo} className={r.open ? "!bg-warn-soft !text-warn" : ""} />
                <div className="grid min-w-0 flex-1 gap-x-6 gap-y-3 px-5 py-4 lg:grid-cols-[minmax(0,260px)_110px_minmax(0,1fr)]">
                  {r.driver ? <Who p={r.driver} locale={locale} sub={r.name && r.name !== r.driver.name ? <bdi>{r.name}</bdi> : undefined} /> : <p className="font-[640]" dir="auto">{r.name ?? "–"}</p>}
                  <span className="pt-2">{r.net !== null ? <Money value={r.net} className={`text-[17px] font-[680] ${r.net < 0 ? "text-bad" : ""}`} /> : <span className="text-ink-3">{r.netText ?? "–"}</span>}</span>
                  <ul className="grid gap-2">
                    {r.points.map((p) => {
                      const by = r.accepted.find((x) => x.code === p.code);
                      const info = p.code === "ID_ROUNDED" || p.code === "NO_NAME";
                      return (
                        <li key={p.code} className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                          <span className={`min-w-[220px] flex-1 ${p.accepted || info ? "text-ink-2" : p.must ? "font-[600] text-bad" : "font-[600]"}`} dir="auto">{say(p)}{p.accepted && by ? <span className="block text-[13px] text-ink-3">{fill(w.acceptedBy, { name: by.by })}</span> : null}</span>
                          {canEdit && !p.must && !info ? <button type="button" disabled={busy} className={`btn btn-sm ${p.accepted ? "btn-quiet" : "btn-ink"}`} onClick={() => accept(r.id, p.code, !p.accepted)}>{p.accepted ? w.rightUndo : <><CheckIcon size={16} weight="bold" />{w.right}</>}</button> : null}
                        </li>
                      );
                    })}
                  </ul>
                  <Cells cells={r.cells} className="lg:col-span-3" />
                </div>
              </li>
            ))}
          </ul>
        </section>
      ) : <p className="flex items-center gap-2.5 rounded-2xl bg-good-soft px-5 py-4 font-[620] text-good"><CheckIcon size={20} weight="bold" />{w.checkDone}</p>}
      <p className="text-[14px] text-ink-3">{plural(w.rows, s.rows.filter((r) => !r.skip).length, locale)}</p>
    </div>
  );
}
