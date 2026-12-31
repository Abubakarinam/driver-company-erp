"use client";

import { useState } from "react";
import { giveGearAction, returnGearAction } from "@/actions/costs";
import type { DriverFile } from "@/lib/drivers/view";
import { dayInRiyadh } from "@/lib/dates";
import { fill, fmtDate, sar } from "@/lib/format";
import { wordOf } from "@/lib/lists";
import { Check, Choice, NoteField, SheetForm, TextField } from "../form";
import { useI18n } from "../i18n";
import { CheckIcon, PlusIcon, ProhibitIcon, TShirtIcon, WarningIcon } from "../icons";
import { useOptions } from "../quick/options";
import { Chip } from "../ui";

/** Uniform, phone, SIM card and whatever else the driver has from the company, with its number and value. */
export function Gear({ driverId, name, gear, canEdit, canMoney }: { driverId: string; name: string; gear: DriverFile["gear"]; canEdit: boolean; canMoney: boolean }) {
  const { t, locale } = useI18n();
  const w = t.costs;
  const o = useOptions();
  const [give, setGive] = useState({ on: false, n: 0 });
  const [picked, setPicked] = useState<string[]>([]);
  const [back, setBack] = useState<{ g: DriverFile["gear"][number]; on: boolean } | null>(null);
  const [state, setState] = useState<"GOOD" | "DAMAGED" | "LOST">("GOOD");
  const [charge, setCharge] = useState(false);
  const items = o?.lists.GEAR.filter((x) => x.on) ?? [];
  const today = dayInRiyadh();
  return (
    <section className="card p-6 max-md:p-5">
      <div className="mb-3 flex min-h-9 items-center justify-between gap-3">
        <h2 className="head text-[19px]">{w.gear}</h2>
        {canEdit ? <button type="button" className="btn btn-plain btn-sm" onClick={() => { setPicked([]); setGive((x) => ({ on: true, n: x.n + 1 })); }}><PlusIcon size={16} weight="bold" />{w.gearGive}</button> : null}
      </div>
      {gear.length ? (
        <ul className="grid gap-x-8 md:grid-cols-2">
          {gear.map((g) => (
            <li key={g.id} className={`flex items-center gap-4 border-b border-line py-3 ${g.back ? "opacity-60" : ""}`}>
              <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-raised text-ink-2"><TShirtIcon size={23} weight="duotone" /></span>
              <span className="min-w-0 flex-1 leading-snug">
                <span className="block font-[620]">{g.quantity > 1 ? `${g.quantity} × ` : ""}{g.label}</span>
                <span className="block text-[13.5px] text-ink-2">{[g.serial, g.value ? sar(g.value, locale) : null, g.back ? fill(w.gearReturned, { date: fmtDate(g.back, locale) }) : fill(w.gearSince, { date: fmtDate(g.since, locale) })].filter(Boolean).join(" · ")}</span>
              </span>
              {g.back ? <Chip tone={g.state === "GOOD" ? "good" : "bad"}>{w.gearStates[(g.state ?? "GOOD") as "GOOD"]}</Chip> : canEdit ? <button type="button" className="btn btn-quiet btn-sm" onClick={() => { setState("GOOD"); setCharge(false); setBack({ g, on: true }); }}>{w.gearBack}</button> : null}
            </li>
          ))}
        </ul>
      ) : <p className="text-ink-2">{w.gearEmpty}</p>}

      {give.n ? (
        <SheetForm key={give.n} open={give.on} onClose={() => setGive((x) => ({ ...x, on: false }))} title={fill(w.gearTitle, { name })} action={giveGearAction} submit={w.gearSubmit}>
          <input type="hidden" name="driverId" value={driverId} />
          <div className="grid gap-2">
            {items.map((x) => {
              const on = picked.includes(x.key);
              return (
                <div key={x.key} className={`rounded-2xl px-4 py-2.5 ${on ? "bg-brand-soft" : "bg-raised"}`}>
                  <Check name="item" value={x.key} label={wordOf(x, locale)} checked={on} onChange={(v) => setPicked((l) => (v ? [...l, x.key] : l.filter((k) => k !== x.key)))} />
                  {on ? (
                    <div className="mt-2 mb-1.5 grid grid-cols-[84px_1fr_1fr] gap-2.5 [&_.input]:bg-surface">
                      <TextField label={w.gearCount} name={`n:${x.key}`} type="number" min={1} max={99} defaultValue={1} ltr />
                      <TextField label={w.gearNumber} name={`s:${x.key}`} ltr autoComplete="off" />
                      <TextField label={w.gearValue} name={`v:${x.key}`} inputMode="decimal" ltr />
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
          <TextField label={t.common.date} name="date" type="date" defaultValue={today} max={today} />
          <NoteField label={w.note} name="note" />
        </SheetForm>
      ) : null}
      {back ? (
        <SheetForm key={back.g.id} box open={back.on} onClose={() => setBack({ ...back, on: false })} title={fill(w.gearBackTitle, { what: back.g.label })} action={returnGearAction} submit={w.gearBack}>
          <input type="hidden" name="id" value={back.g.id} />
          <Choice name="state" value={state} onChange={(x) => { setState(x); setCharge(x !== "GOOD"); }} options={[{ value: "GOOD", label: w.gearStates.GOOD, icon: CheckIcon, tone: "good" }, { value: "DAMAGED", label: w.gearStates.DAMAGED, icon: WarningIcon, tone: "warn" }, { value: "LOST", label: w.gearStates.LOST, icon: ProhibitIcon, tone: "bad" }]} />
          {canMoney && state !== "GOOD" ? (
            <>
              <Check name="charge" label={w.gearCharge} checked={charge} onChange={setCharge} />
              {charge ? <TextField label={t.common.amount} name="chargeAmount" inputMode="decimal" ltr defaultValue={back.g.value ?? ""} /> : null}
            </>
          ) : null}
          <TextField label={t.common.date} name="date" type="date" defaultValue={today} max={today} />
        </SheetForm>
      ) : null}
    </section>
  );
}
