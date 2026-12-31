"use client";

import { useState, useTransition } from "react";
import { decideAction } from "@/actions/salary";
import type { SheetFile, SheetLineView } from "@/lib/salary/view";
import { fill, fmtDate, fmtShortMoney, parseAmount, plural, sar } from "@/lib/format";
import { Riyal } from "../riyal";
import { useI18n } from "../i18n";
import { CheckIcon, ScalesIcon } from "../icons";
import { Money } from "../riyal";
import { useToast } from "../toast";
import { Chip } from "../ui";
import { RowHead, Who } from "./bits";
import { Cells } from "./cells";

const c = (v: number) => Math.round(v * 100);
const text = (cents: number) => (cents / 100).toFixed(2);

/** Step 3. What each driver owes and why, and one amount that a person chooses. */
export function TakeStep({ s, canDecide }: { s: SheetFile; canDecide: boolean }) {
  const { t, locale } = useI18n();
  const w = t.salary;
  const toast = useToast();
  const [busy, start] = useTransition();
  const list = s.lines.filter((l) => l.needed || l.chosen);
  const open = list.filter((l) => l.needed && !l.decided);
  const simple = open.filter((l) => l.advance === 0);
  const free = s.lines.length - list.length;
  const agreed = simple.filter((l) => l.agreed > 0);
  const save = (rows: Parameters<typeof decideAction>[1]) => start(async () => { const r = await decideAction(s.id, rows); toast(r.ok ? (r.message ?? "") : r.error, !r.ok); });
  if (!list.length) return <p className="flex items-center gap-2.5 rounded-2xl bg-good-soft px-5 py-4 font-[620] text-good"><CheckIcon size={20} weight="bold" />{w.takeNone}</p>;
  return (
    <div className="grid gap-5">
      <div className="flex flex-wrap items-center gap-3">
        <p className="min-w-[260px] flex-1 text-ink-2">{canDecide ? w.takeText : w.takeReadOnly}</p>
        {canDecide && agreed.length ? <button type="button" disabled={busy} className="btn btn-plain" onClick={() => save(agreed.map((l) => ({ driverId: l.driver.id, already: null, take: text(Math.min(c(l.agreed), c(l.owed))) })))}>{w.restAgreed}</button> : null}
        {canDecide && simple.length > 1 ? <button type="button" disabled={busy} className="btn btn-plain" onClick={() => save(simple.map((l) => ({ driverId: l.driver.id, already: null, take: "0" })))}>{plural(w.restNothing, simple.length, locale)}</button> : null}
      </div>
      <ul className="grid gap-4">
        {[...open, ...list.filter((l) => !open.includes(l))].map((l) => <Line key={`${l.driver.id}:${l.net}:${l.owed}:${l.take}:${l.already}`} l={l} rows={s.rows.filter((r) => r.driver?.id === l.driver.id && !r.skip)} canDecide={canDecide} busy={busy} save={save} />)}
      </ul>
      {free > 0 ? <p className="text-ink-2">{plural(w.nobodyElse, free, locale)}</p> : null}
    </div>
  );
}

function Line({ l, rows, canDecide, busy, save }: { l: SheetLineView; rows: SheetFile["rows"]; canDecide: boolean; busy: boolean; save: (rows: Parameters<typeof decideAction>[1]) => void }) {
  const { t, locale } = useI18n();
  const w = t.salary;
  const [edit, setEdit] = useState(!l.decided);
  const [take, setTake] = useState(l.chosen ? String(l.take) : "");
  const [counts, setCounts] = useState<"yes" | "no" | null>(l.already === null ? null : l.already > 0 ? "yes" : "no");
  const [byItem, setByItem] = useState(false);
  const [items, setItems] = useState<Record<string, string>>({});

  const net = c(l.net);
  const owed = c(l.owed);
  const already = l.advance > 0 && counts === "yes" ? Math.min(c(l.advance), owed) : 0;
  const max = Math.max(0, Math.min(net, owed - already));
  const debts = [...(l.owedCurrent > 0 ? [{ key: "", label: t.money.borrowedOpen, left: c(l.owedCurrent) }] : []), ...l.owes.filter((x) => x.kind === "loan").map((x) => ({ key: x.key, label: [t.labels.loan[x.type as "LOAN"], x.text].filter(Boolean).join(": "), left: c(x.amount) }))];
  const typed = byItem ? debts.reduce((a, d) => a + c(parseAmount(items[d.key] ?? "") ?? 0), 0) : take.trim() === "" ? null : /^0+(\.0+)?$/.test(take.trim()) ? 0 : parseAmount(take) === null ? NaN : c(parseAmount(take)!);
  const value = typed === null || Number.isNaN(typed) ? 0 : typed;
  const tooMuch = value > max || (byItem && debts.some((d) => c(parseAmount(items[d.key] ?? "") ?? 0) > d.left));
  const ready = typed !== null && !Number.isNaN(typed) && !tooMuch && (l.advance === 0 || counts !== null);
  const share = net > 0 ? (value / net) * 100 : 0;
  const pay = Math.max(net, 0) - value;
  const after = owed - already - value + (net < 0 ? -net : 0);
  const quick: [string, number][] = [[w.takeNothing, 0], ...(l.agreed > 0 ? [[w.takeAgreed, Math.min(c(l.agreed), max)] as [string, number]] : []), [w.takeHalf, Math.ceil(max / 200) * 100 > max ? max : Math.ceil(max / 200) * 100], [w.takeAll, max]];
  const submit = () => save([{ driverId: l.driver.id, already: l.advance > 0 ? text(already) : null, take: text(value), ...(byItem && already === 0 ? { parts: debts.flatMap((d) => { const v = c(parseAmount(items[d.key] ?? "") ?? 0); return v ? [{ loanId: d.key || null, amount: text(v) }] : []; }) } : {}) }]);

  if (!edit) {
    return (
      <li className="card flex overflow-hidden">
        <RowHead n={l.rows.join(", ")} />
        <div className="grid flex-1 grid-cols-[minmax(0,1.4fr)_repeat(3,minmax(0,1fr))_auto] items-center gap-x-5 gap-y-2 px-5 py-3.5 max-lg:grid-cols-3">
          <span className="min-w-0 max-lg:col-span-3"><Who p={l.driver} locale={locale} sub={l.decidedBy ? fill(w.takeSaved, { name: l.decidedBy }) : undefined} /></span>
          <Fact label={w.salaryNet} v={l.net} /><Fact label={w.take} v={l.take} strong /><Fact label={w.getsPaid} v={l.pay} strong />
          {canDecide ? <button type="button" className="btn btn-quiet btn-sm max-lg:justify-self-start" onClick={() => setEdit(true)}>{w.change}</button> : <span />}
        </div>
      </li>
    );
  }
  return (
    <li className="card flex overflow-hidden">
      <RowHead n={l.rows.join(", ")} />
      <div className="grid min-w-0 flex-1 gap-x-8 gap-y-5 p-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]">
        <div className="min-w-0">
          <Who p={l.driver} locale={locale} size={52} sub={t.drivers.kinds[l.driver.kind]} />
          <div className="mt-4 flex gap-8"><Fact label={w.salaryNet} v={l.net} strong /><Fact label={w.owesNow} v={l.owed} strong tone="text-bad" /></div>
          {l.owes.length ? (
            <ul className="mt-4 divide-y divide-line border-t border-line text-[14.5px]">
              {l.owes.map((x) => (
                <li key={x.key} className="flex items-baseline justify-between gap-4 py-2">
                  <span className="min-w-0"><span className="font-[590]">{x.kind === "loan" ? t.labels.loan[x.type as "LOAN"] : t.labels.tx[x.type as "ADVANCE"]}</span>{x.text ? <span dir="auto">: {x.text}</span> : null}<span className="block text-[13px] text-ink-3">{fmtDate(x.date, locale)}{x.monthly ? ` · ${fill(w.agreedMonthly, { amount: sar(x.monthly, locale) })}` : ""}</span></span>
                  <span className="shrink-0 text-end"><Money value={x.amount} className="font-[600]" />{x.total && x.total !== x.amount ? <span className="block text-[13px] text-ink-3">{fill(w.ofTotal, { amount: sar(x.total, locale) })}</span> : null}</span>
                </li>
              ))}
            </ul>
          ) : null}
          {l.cuts.length ? <p className="mt-3 text-[13.5px] text-ink-3">{w.cuts}: {l.cuts.map((x) => `${x.h} ${fmtShortMoney(x.v)}`).join(", ")}</p> : null}
          {rows.map((r) => <Cells key={r.id} cells={r.cells} className="mt-2" />)}
        </div>

        <div className="grid content-start gap-4 rounded-[20px] bg-raised p-5">
          {l.advance > 0 ? (
            <fieldset className="grid gap-2 border-b border-line pb-4">
              <legend className="mb-2 font-[600]">{fill(w.already, { amount: sar(l.advance, locale) })}</legend>
              {(["yes", "no"] as const).map((x) => (
                <label key={x} className={`flex min-h-11 cursor-pointer items-center gap-3 rounded-xl bg-surface px-3.5 py-2 ${counts === x ? "shadow-[inset_0_0_0_2px_var(--brand-text)]" : "shadow-[inset_0_0_0_1px_var(--line)]"}`}><input type="radio" name={`c${l.driver.id}`} checked={counts === x} disabled={!canDecide} onChange={() => setCounts(x)} className="size-4 accent-[var(--brand)]" />{x === "yes" ? w.alreadyYes : w.alreadyNo}</label>
              ))}
              {counts === "yes" && c(l.advance) > owed ? <p className="text-[13.5px] text-warn">{fill(w.alreadyMax, { amount: sar(l.owed, locale) })}</p> : null}
            </fieldset>
          ) : null}
          {net <= 0 || owed === 0 ? <p className="text-ink-2">{net <= 0 ? w.belowNote : w.takeNothing}</p> : (
            <>
              <div className="flex items-center justify-between gap-3"><p className="head text-[17px]">{w.take}</p>{debts.length > 1 && already === 0 ? <button type="button" className="link text-[14px]" onClick={() => setByItem((x) => !x)}>{byItem ? t.common.back : w.takeByItem}</button> : null}</div>
              {byItem ? (
                <ul className="grid gap-2">{debts.map((d) => <li key={d.key} className="grid grid-cols-[minmax(0,1fr)_130px] items-center gap-3"><span className="min-w-0 truncate text-[14.5px]" dir="auto">{d.label}<span className="block text-[13px] text-ink-3">{sar(d.left / 100, locale)}</span></span><input inputMode="decimal" dir="ltr" aria-label={d.label} placeholder="0" value={items[d.key] ?? ""} onChange={(e) => setItems((x) => ({ ...x, [d.key]: e.target.value }))} className="input tnum bg-surface" /></li>)}</ul>
              ) : (
                <>
                  <label className="flex items-center gap-2.5 rounded-[18px] bg-surface px-4 py-2.5 shadow-[inset_0_0_0_1px_var(--line)] focus-within:shadow-[inset_0_0_0_2px_var(--brand-text)]" dir="ltr">
                    <Riyal className="!size-6 text-ink-3" /><input aria-label={w.take} value={take} onChange={(e) => setTake(e.target.value)} disabled={!canDecide} inputMode="decimal" autoComplete="off" placeholder="?" className="display w-full min-w-0 bg-transparent text-[34px] outline-none placeholder:text-line-strong" />
                  </label>
                  <div className="flex flex-wrap gap-2">{quick.filter(([, v], i) => i === 0 || v > 0).map(([label, v]) => <button key={label} type="button" disabled={!canDecide} aria-pressed={typed === v} onClick={() => setTake(v % 100 ? text(v) : String(v / 100))} className="btn btn-sm bg-surface shadow-[inset_0_0_0_1px_var(--line-strong)] aria-pressed:bg-ink aria-pressed:text-surface aria-pressed:shadow-none">{label}{v ? <span className="num tnum opacity-75">{fmtShortMoney(v / 100)}</span> : null}</button>)}</div>
                </>
              )}
              {l.driver.kind === "KAFALA" && share > 10 && !tooMuch ? <p className="flex items-start gap-2 text-[13.5px] leading-snug text-warn"><ScalesIcon size={18} weight="duotone" className="mt-px shrink-0" />{share > 50 ? w.law50 : fill(w.law10, { n: Math.round(share) })}</p> : null}
              {tooMuch ? <Chip tone="bad" className="!whitespace-normal">{fill(w.maxIs, { amount: sar(max / 100, locale) })}</Chip> : null}
            </>
          )}
          <div className="flex gap-8 border-t border-line pt-4"><Fact label={w.getsPaid} v={pay / 100} strong /><Fact label={w.left} v={after / 100} /></div>
          {canDecide ? <button type="button" disabled={busy || !(ready || ((net <= 0 || owed === 0) && (l.advance === 0 || counts !== null)))} onClick={submit} className="btn btn-primary">{value ? fill(w.takeN, { take: sar(value / 100, locale), pay: sar(pay / 100, locale) }) : fill(w.take0, { pay: sar(pay / 100, locale) })}</button> : null}
        </div>
      </div>
    </li>
  );
}

const Fact = ({ label, v, strong, tone = "" }: { label: string; v: number; strong?: boolean; tone?: string }) => <span className="leading-tight"><span className="block text-[13px] text-ink-3">{label}</span><Money value={v} className={`${strong ? "text-[19px] font-[690]" : "text-[16px] font-[580]"} ${tone || (v < 0 ? "text-bad" : "")}`} /></span>;
