"use client";

import { useState, useTransition } from "react";
import { closeBoxAction, countBoxAction, reopenBoxAction } from "@/actions/cash";
import { NOTES } from "@/lib/cash/notes";
import type { BoxView } from "@/lib/cash/view";
import { addMonths } from "@/lib/dates";
import { fill, fmtMoment, fmtPeriod, fmtShortMoney, sar } from "@/lib/format";
import { Choice, NoteField, SheetForm } from "../form";
import { useI18n } from "../i18n";
import { CalculatorIcon, CheckCircleIcon, HandArrowUpIcon, LockIcon, LockOpenIcon, MinusIcon, PlusIcon, VaultIcon, WarningCircleIcon } from "../icons";
import { Money } from "../riyal";
import { useToast } from "../toast";

/** Colours close to the real notes, so the right row is found at a glance. */
const TINT: Record<string, [string, string]> = {
  500: ["#dbe6f5", "#294c87"], 200: ["#e4e0da", "#5d5447"], 100: ["#f7e0db", "#8e3329"], 50: ["#ddefe2", "#2a6646"], 20: ["#ddeef2", "#2a6675"], 10: ["#f0e4d3", "#7a5324"], 5: ["#e9e0f2", "#5f3f87"],
  2: ["#e8e8ec", "#4d525d"], 1: ["#f3ead0", "#7a6220"], 0.5: ["#e8e8ec", "#4d525d"], 0.25: ["#e8e8ec", "#4d525d"],
};

export function CountDifference({ difference, className = "" }: { difference: number; className?: string }) {
  const { t, locale } = useI18n();
  const ok = Math.abs(difference) < 0.005;
  const amount = sar(Math.abs(difference), locale);
  return (
    <span className={`inline-flex items-center gap-2 font-[640] ${ok ? "text-good" : "text-bad"} ${className}`}>
      {ok ? <CheckCircleIcon size={21} weight="fill" /> : <WarningCircleIcon size={21} weight="fill" />}
      {ok ? t.cash.matches : fill(difference < 0 ? t.cash.short : t.cash.over, { amount })}
    </span>
  );
}

function Leftover({ box, amount, value, onChange }: { box: BoxView; amount: number; value: "KEEP" | "RETURN"; onChange: (v: "KEEP" | "RETURN") => void }) {
  const { t, locale } = useI18n();
  if (amount <= 0) return <input type="hidden" name="leftover" value="KEEP" />;
  return (
    <Choice<"KEEP" | "RETURN">
      name="leftover" label={t.cash.leftoverAsk} value={value} onChange={onChange} columns={1}
      options={[
        { value: "KEEP", label: fill(t.cash.keep, { period: fmtPeriod(addMonths(box.period, 1), locale) }), icon: VaultIcon },
        ...(box.canReturn ? [{ value: "RETURN" as const, label: t.cash.returnIt, icon: HandArrowUpIcon }] : []),
      ]}
    />
  );
}

/** The holder counts the notes and coins. The total and the difference follow every press. */
function CountSheet({ box, open, onClose }: { box: BoxView; open: boolean; onClose: () => void }) {
  const { t, locale } = useI18n();
  const [q, setQ] = useState<Record<string, number>>({});
  const [leftover, setLeftover] = useState<"KEEP" | "RETURN">("KEEP");
  const total = NOTES.reduce((a, n) => a + n * (q[n] ?? 0), 0);
  const expected = box.totals.left;
  const difference = Math.round((total - expected) * 100) / 100;
  const set = (n: number, v: number) => setQ((x) => ({ ...x, [n]: Math.max(0, Math.min(99_999, Math.floor(v) || 0)) }));
  const period = fmtPeriod(box.period, locale);
  return (
    <SheetForm wide open={open} onClose={onClose} title={fill(t.cash.countTitle, { period })} sub={t.cash.countText} action={countBoxAction} submit={t.cash.countSubmit}>
      <input type="hidden" name="boxId" value={box.id} />
      <div className="sticky top-0 z-10 grid grid-cols-3 gap-3 rounded-[20px] bg-raised px-5 py-4 shadow-[0_0_0_6px_var(--surface)] max-sm:grid-cols-2">
        <div><p className="field-label">{t.cash.expected}</p><Money value={expected} className="text-[21px] font-[680]" /></div>
        <div><p className="field-label">{t.cash.counted}</p><Money value={total} className="text-[21px] font-[680]" /></div>
        <div className="self-end pb-1 max-sm:col-span-2"><CountDifference difference={difference} /></div>
      </div>
      <div className="grid gap-x-8 gap-y-1.5 sm:grid-cols-2">
        {NOTES.map((n) => {
          const coin = n <= 2;
          return (
            <div key={n} className="flex items-center gap-2.5 py-0.5">
              <span className="num tnum grid h-9 w-[72px] shrink-0 place-items-center text-[16px] font-[720]" style={{ background: TINT[n][0], color: TINT[n][1], borderRadius: coin ? 99 : 7, width: coin ? 44 : 72, marginInline: coin ? 14 : 0 }}>{n}</span>
              <span className="text-ink-3">×</span>
              <button type="button" tabIndex={-1} aria-label={`${n} −`} onClick={() => set(n, (q[n] ?? 0) - 1)} className="btn btn-plain btn-icon btn-sm"><MinusIcon size={16} weight="bold" /></button>
              <input
                name={`n${n}`} inputMode="numeric" aria-label={`${n}`} value={q[n] ? String(q[n]) : ""} placeholder="0" onFocus={(e) => e.target.select()}
                onChange={(e) => set(n, Number(e.target.value.replace(/\D/g, "")))} className="input num tnum !min-h-10 !w-[68px] !px-2 text-center font-[640]"
              />
              <button type="button" tabIndex={-1} aria-label={`${n} +`} onClick={() => set(n, (q[n] ?? 0) + 1)} className="btn btn-plain btn-icon btn-sm"><PlusIcon size={16} weight="bold" /></button>
              <span className={`num tnum ms-auto text-[14px] ${q[n] ? "font-[600]" : "text-ink-3"}`}>{fmtShortMoney(n * (q[n] ?? 0))}</span>
            </div>
          );
        })}
      </div>
      {difference !== 0 ? <NoteField label={t.cash.explain} optional={false} name="comment" placeholder={t.cash.explainPlaceholder} /> : null}
      <Leftover box={box} amount={total} value={leftover} onChange={setLeftover} />
    </SheetForm>
  );
}

/** A manager looks at the count and closes the month. */
function CloseSheet({ box, open, onClose }: { box: BoxView; open: boolean; onClose: () => void }) {
  const { t, locale } = useI18n();
  const c = box.counted!;
  const [leftover, setLeftover] = useState<"KEEP" | "RETURN">(box.canReturn ? c.leftover : "KEEP");
  const period = fmtPeriod(box.period, locale);
  const notes = NOTES.filter((n) => c.notes[n]);
  return (
    <SheetForm open={open} onClose={onClose} title={fill(t.cash.closeTitle, { period })} sub={t.cash.closeText} action={closeBoxAction} submit={fill(t.cash.closeSubmit, { period })}>
      <input type="hidden" name="boxId" value={box.id} />
      <dl className="grid gap-2.5 rounded-[20px] bg-raised p-5">
        <div className="flex justify-between gap-4"><dt className="text-ink-2">{t.cash.expected}</dt><dd><Money value={c.amount - c.difference} className="font-[640]" /></dd></div>
        <div className="flex justify-between gap-4"><dt className="text-ink-2">{box.holder.name}</dt><dd><Money value={c.amount} className="font-[640]" /></dd></div>
        <div className="border-t border-line pt-2.5"><CountDifference difference={c.difference} />{c.comment ? <p className="mt-1 text-ink-2" dir="auto">{c.comment}</p> : null}</div>
      </dl>
      {notes.length ? (
        <div className="flex flex-wrap gap-2">
          {notes.map((n) => <span key={n} className="num tnum rounded-lg px-2.5 py-1 text-[14px] font-[640]" style={{ background: TINT[n][0], color: TINT[n][1] }}>{n} × {c.notes[n]}</span>)}
        </div>
      ) : null}
      <Leftover box={box} amount={c.amount} value={leftover} onChange={setLeftover} />
    </SheetForm>
  );
}

/** What to do about the end of the month: count it, close it, or see that it is closed. */
export function MonthEnd({ box, canGive, due }: { box: BoxView; canGive: boolean; due: boolean }) {
  const { t, locale } = useI18n();
  const [sheet, setSheet] = useState<"count" | "close" | null>(null);
  const [pending, start] = useTransition();
  const toast = useToast();
  const period = fmtPeriod(box.period, locale);
  const reopen = (
    <button type="button" disabled={pending} className="btn btn-plain" onClick={() => start(async () => {
      const r = await reopenBoxAction(box.id);
      toast(r.ok ? (r.message ?? t.common.saved) : r.error, !r.ok);
    })}><LockOpenIcon size={19} weight="duotone" />{t.cash.reopen}</button>
  );
  if (box.closed) {
    return (
      <div className="flex items-center gap-3 rounded-[18px] bg-good-soft px-4 py-3.5 text-good">
        <LockIcon size={24} weight="duotone" className="shrink-0" />
        <p className="font-[590]">{fill(t.cash.closedBy, { name: box.closed.by, date: fmtMoment(box.closed.at, locale) })}{box.counted && box.counted.difference ? <span className="block text-[14px] font-normal">{fill(box.counted.difference < 0 ? t.cash.short : t.cash.over, { amount: sar(Math.abs(box.counted.difference), locale) })}{box.counted.comment ? `: ${box.counted.comment}` : ""}</span> : null}</p>
      </div>
    );
  }
  if (box.counted) {
    return (
      <div className="grid gap-3 rounded-[18px] bg-warn-soft px-4 py-4">
        <p className="font-[600]">{box.mine && !canGive ? fill(t.cash.waitingClose, { amount: sar(box.counted.amount, locale), period }) : fill(t.cash.countedBy, { name: box.holder.name, amount: sar(box.counted.amount, locale), period })}</p>
        <CountDifference difference={box.counted.difference} />
        <div className="flex flex-wrap gap-2">
          {canGive ? <button type="button" className="btn btn-primary" onClick={() => setSheet("close")}><LockIcon size={19} weight="bold" />{t.cash.closeMonth}</button> : null}
          {canGive || box.mine ? reopen : null}
        </div>
        {canGive ? <CloseSheet box={box} open={sheet === "close"} onClose={() => setSheet(null)} /> : null}
      </div>
    );
  }
  if (!box.mine) return null;
  return (
    <>
      <button type="button" disabled={Boolean(box.earlierOpen)} className={`btn w-full ${due ? "btn-primary btn-lg" : "btn-plain"}`} onClick={() => setSheet("count")}>
        <CalculatorIcon size={21} weight="duotone" />{t.cash.count}
      </button>
      {box.earlierOpen ? <p className="mt-2 text-[14px] text-ink-2">{fill(t.errors.closeEarlierFirst, { period: fmtPeriod(box.earlierOpen, locale) })}</p> : null}
      <CountSheet box={box} open={sheet === "count"} onClose={() => setSheet(null)} />
    </>
  );
}
