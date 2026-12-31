"use client";

import { useOptimistic, useState, useTransition } from "react";
import { closeMoveAction, startMoveAction, tickTaskAction } from "@/actions/costs";
import type { MoveView } from "@/lib/costs/view";
import { dayInRiyadh } from "@/lib/dates";
import { fill, fmtDate, fmtMoment, fmtShortMoney, plural, sar } from "@/lib/format";
import { transferPrice } from "@/lib/costs/kinds";
import { Choice, NoteField, SheetForm, TextField } from "../form";
import { useI18n } from "../i18n";
import { ArrowsLeftRightIcon, CheckIcon, DoorOpenIcon, HandshakeIcon, IdentificationCardIcon, PrinterIcon, UserPlusIcon, WarningCircleIcon } from "../icons";
import { useOptions } from "../quick/options";
import { QuickButton } from "../quick/provider";
import { Money } from "../riyal";
import { useToast } from "../toast";
import { Chip } from "../ui";

type Kind = "JOIN" | "LEAVE";
const WAYS = { JOIN: ["TRANSFER", "VISA", "FREELANCE", "LOCAL"], LEAVE: ["TRANSFER", "FINAL_EXIT", "RESIGNED", "CONTRACT_END", "ENDED"] } as const;

/** Starts joining or leaving. For a driver who joins it checks at once whether enough iqama is left. */
export function StartMove({ driverId, name, kind, freelancer, iqamaEnds, className }: { driverId: string; name: string; kind: Kind; freelancer: boolean; iqamaEnds: string | null; className?: string }) {
  const { t, locale } = useI18n();
  const w = t.costs;
  const o = useOptions();
  const [open, setOpen] = useState({ on: false, n: 0 });
  const [way, setWay] = useState<string>(freelancer ? (kind === "JOIN" ? "FREELANCE" : "RESIGNED") : "TRANSFER");
  const [no, setNo] = useState("1");
  const [date, setDate] = useState(dayInRiyadh());
  const [ends, setEnds] = useState(iqamaEnds ?? "");
  const months = o?.iqamaMonths ?? 3;
  const left = /^\d{4}-\d{2}-\d{2}$/.test(ends) && date ? Math.round((Date.parse(ends) - Date.parse(date)) / 86_400_000) : null;
  const I = kind === "JOIN" ? UserPlusIcon : DoorOpenIcon;
  return (
    <>
      <button type="button" className={className ?? "btn btn-plain"} onClick={() => setOpen((x) => ({ on: true, n: x.n + 1 }))}><I size={20} weight="duotone" />{kind === "JOIN" ? w.joinStart : w.leaveStart}</button>
      {open.n ? (
        <SheetForm key={open.n} open={open.on} onClose={() => setOpen((x) => ({ ...x, on: false }))} title={fill(kind === "JOIN" ? w.joinTitle : w.leaveTitle, { name })} sub={kind === "JOIN" ? w.joinSub : w.leaveSub} action={startMoveAction} submit={w.start}>
          <input type="hidden" name="driverId" value={driverId} />
          <input type="hidden" name="kind" value={kind} />
          <Choice name="way" columns={2} value={way} onChange={setWay} options={WAYS[kind].map((x) => ({ value: x as string, label: w.ways[x] }))} />
          <TextField label={kind === "JOIN" ? w.dateJoin : w.dateLeave} name="date" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          {way === "TRANSFER" ? (
            <>
              <Choice name="transferNo" label={w.transferNo} value={no} onChange={setNo} options={[1, 2, 3].map((n) => ({ value: String(n), label: w.transferNos[n - 1], hint: <Money value={o?.prices[`TRANSFER_${n}`] ?? transferPrice(n)} /> }))} />
              <TextField label={kind === "JOIN" ? w.fromCompany : w.toCompany} name="otherCompany" optional autoComplete="off" />
              <TextField label={w.qiwa} name="reference" optional ltr autoComplete="off" />
            </>
          ) : null}
          {kind === "JOIN" && (way === "TRANSFER" || way === "VISA") ? (
            <div className="grid gap-3">
              <TextField label={w.iqamaEnds} name="iqamaExpiry" type="date" value={ends} onChange={(e) => setEnds(e.target.value)} />
              {left !== null ? (
                <p className={`flex items-start gap-2.5 rounded-2xl px-4 py-3 font-[560] ${left >= months * 30 ? "bg-good-soft text-good" : "bg-warn-soft text-warn"}`}>
                  {left >= months * 30 ? <CheckIcon size={20} weight="bold" className="mt-0.5 shrink-0" /> : <WarningCircleIcon size={21} weight="fill" className="mt-0.5 shrink-0" />}
                  {left < 0 ? w.iqamaOver : fill(left >= months * 30 ? w.iqamaGood : w.iqamaShort, { n: left, m: months })}
                </p>
              ) : null}
            </div>
          ) : null}
          <NoteField label={w.note} name="note" />
        </SheetForm>
      ) : null}
    </>
  );
}

/** The steps of joining or leaving, and for a driver who leaves the final account beside them. */
export function MoveCard({ m, driverId, name, car, canEdit, canMoney, minMonths }: { m: MoveView; driverId: string; name: string; car: string | null; canEdit: boolean; canMoney: boolean; minMonths: number }) {
  const { t, locale } = useI18n();
  const w = t.costs;
  const toast = useToast();
  const [, start] = useTransition();
  const [tasks, setOne] = useOptimistic(m.tasks, (list, x: { key: string; on: boolean }) => list.map((y) => (y.key === x.key ? { ...y, at: x.on ? new Date().toISOString() : null, by: null } : y)));
  const [close, setClose] = useState({ on: false, n: 0 });
  const done = tasks.filter((x) => x.at).length;
  const open = tasks.length - done;
  const join = m.kind === "JOIN";
  const I = join ? HandshakeIcon : DoorOpenIcon;
  const tick = (key: string, on: boolean) => start(async () => {
    setOne({ key, on });
    const r = await tickTaskAction(m.id, key, on);
    if (!r.ok) toast(r.error, true);
  });
  const s = m.settlement;
  const result = s ? Number(s.result) : 0;

  return (
    <section className="card p-6 max-md:p-5">
      <div className="mb-5 flex flex-wrap items-center gap-x-4 gap-y-3">
        <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-brand-soft text-brand-text"><I size={27} weight="duotone" /></span>
        <div className="min-w-[200px] flex-1 leading-snug">
          <h2 className="head text-[19px]">{join ? w.join : w.leave}: {w.ways[m.way as keyof typeof w.ways] ?? m.way}</h2>
          <p className="text-[14.5px] text-ink-2">{[fill(join ? w.joinedOn : m.closedAt ? w.leftOn : w.leavesOn, { date: fmtDate(m.date, locale) }), m.otherCompany, m.reference].filter(Boolean).join(" · ")}</p>
        </div>
        {m.closedAt ? <Chip tone="good" icon={CheckIcon}>{fill(w.doneBy, { name: m.closedBy ?? "", at: fmtMoment(m.closedAt, locale, true) })}</Chip> : <span className="font-[640]">{fill(w.steps, { done, all: tasks.length })}</span>}
      </div>
      <span aria-hidden className="mb-5 flex gap-1">{tasks.map((x) => <i key={x.key} className={`h-1.5 flex-1 rounded-full ${x.at ? "bg-good-mark" : "bg-sunken"}`} />)}</span>

      <div className={s ? "grid gap-7 lg:grid-cols-[minmax(0,1fr)_minmax(0,380px)]" : ""}>
        <ul className={`grid content-start gap-x-8 ${s ? "" : "md:grid-cols-2"}`}>
          {tasks.map((x) => (
            <li key={x.key} className="border-b border-line last:border-b-0">
              <label className={`flex min-h-[54px] items-center gap-3.5 py-2 ${canEdit && !m.closedAt ? "cursor-pointer" : ""}`}>
                <input type="checkbox" className="peer sr-only" checked={Boolean(x.at)} disabled={!canEdit || Boolean(m.closedAt)} onChange={(e) => tick(x.key, e.target.checked)} />
                <span className={`grid size-7 shrink-0 place-items-center rounded-full peer-focus-visible:outline-[2.5px] peer-focus-visible:outline-offset-2 peer-focus-visible:outline-brand-text ${x.at ? "bg-good-mark text-white" : "shadow-[inset_0_0_0_2px_var(--line-strong)]"}`}>{x.at ? <CheckIcon size={16} weight="bold" /> : null}</span>
                <span className="min-w-0 leading-snug"><span className={x.at ? "" : "font-[600]"}>{locale === "ar" ? x.labelAr : x.label}</span>{x.at && x.by ? <span className="block text-[13px] text-ink-3">{fill(w.doneBy, { name: x.by, at: fmtMoment(x.at, locale) })}</span> : null}</span>
              </label>
            </li>
          ))}
        </ul>

        {s ? (
          <aside className="grid content-start gap-4 rounded-[22px] bg-raised p-5">
            <h3 className="head text-[17px]">{w.account}</h3>
            <dl className="grid gap-2.5">
              <div className="flex justify-between gap-4"><dt className="text-ink-2">{w.gets}</dt><dd><Money value={Number(s.gets)} className="font-[620]" /></dd></div>
              <div className="flex justify-between gap-4"><dt className="text-ink-2">{w.owes}</dt><dd><Money value={-Number(s.owes)} className="font-[620]" /></dd></div>
              <div className="border-t-2 border-ink pt-3"><dt className="font-[600]">{result === 0 ? w.even : result > 0 ? w.companyPays : w.driverPays}</dt><dd><Money value={Math.abs(result)} className={`display text-[32px] ${result < 0 ? "text-bad" : ""}`} /></dd></div>
            </dl>
            {s.car || s.gear.length ? (
              <div className="rounded-2xl bg-warn-soft px-4 py-3 text-[14.5px] text-warn">
                <p className="font-[640]">{w.notBack}</p>
                <ul>{s.car ? <li>{fill(w.carStill, { plate: s.car })}</li> : null}{s.gear.map((g, i) => <li key={i}>{g.quantity > 1 ? `${g.quantity} × ` : ""}{g.label}{g.value ? ` (${sar(Number(g.value), locale)})` : ""}</li>)}</ul>
              </div>
            ) : null}
            {s.carried.length ? (
              <details className="group text-[14px]"><summary className="link">{w.carried}</summary><ul className="mt-2 grid gap-1.5">{s.carried.map((c, i) => <li key={i} className="flex justify-between gap-3"><span className="min-w-0 truncate">{c.label}, {fmtDate(c.date, locale)}{c.until ? <span className="text-ink-3"> {fill(w.until, { date: fmtDate(c.until, locale) })}</span> : null}</span><span className="num tnum font-[580]">{fmtShortMoney(Number(c.amount))}</span></li>)}</ul></details>
            ) : null}
            <a href={`/print/final/${m.id}`} target="_blank" rel="noreferrer" className="btn btn-sm bg-surface shadow-[inset_0_0_0_1px_var(--line-strong)]"><PrinterIcon size={18} weight="duotone" />{w.accountPrint}</a>
          </aside>
        ) : null}
      </div>

      {m.closedAt ? null : (
        <div className="mt-5 flex flex-wrap gap-2.5 border-t border-line pt-5">
          {canMoney && m.way === "TRANSFER" ? <QuickButton q={{ kind: "cost", driverId, type: join ? "TRANSFER_IN" : "TRANSFER_OUT", moveId: m.id, transferNo: m.transferNo ?? 1 }} className="btn btn-ink"><ArrowsLeftRightIcon size={20} weight="bold" />{w.addFee}</QuickButton> : null}
          {canMoney && join && m.iqamaLeft !== null && m.iqamaLeft < minMonths * 30 ? <QuickButton q={{ kind: "cost", driverId, type: "IQAMA", moveId: m.id }} className="btn btn-ink"><IdentificationCardIcon size={20} weight="fill" />{w.addIqama}</QuickButton> : null}
          {canEdit ? <button type="button" className="btn btn-primary ms-auto" onClick={() => setClose((x) => ({ on: true, n: x.n + 1 }))}><CheckIcon size={18} weight="bold" />{join ? w.finish : w.finishLeave}</button> : null}
        </div>
      )}
      {m.note ? <p dir="auto" className="mt-4 text-ink-2">{m.note}</p> : null}
      {close.n ? (
        <SheetForm key={close.n} box open={close.on} onClose={() => setClose((x) => ({ ...x, on: false }))} title={w.finishTitle} sub={join ? w.finishJoinText : w.finishLeaveText} action={closeMoveAction} submit={join ? w.finish : w.finishLeave}>
          <input type="hidden" name="id" value={m.id} />
          {open > 0 || (!join && car) ? <p className="rounded-2xl bg-warn-soft px-4 py-3 font-[560] text-warn">{open > 0 ? plural(w.openSteps, open, locale) : null} {!join && car ? fill(w.carStill, { plate: car }) : null}</p> : <p className="text-ink-2">{name}</p>}
        </SheetForm>
      ) : null}
    </section>
  );
}
