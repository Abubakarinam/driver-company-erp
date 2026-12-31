"use client";

import Link from "next/link";
import { useState } from "react";
import { addIncidentAction, closeIncidentAction, serviceDoneAction } from "@/actions/cars";
import type { IncidentView } from "@/lib/cars/incidents";
import { dayInRiyadh } from "@/lib/dates";
import { fill, fmtDate, fmtNumber, sar } from "@/lib/format";
import { AmountField, Check, Choice, Field, NoteField, SheetForm, TextField } from "../form";
import { useI18n } from "../i18n";
import { CarProfileIcon, ReceiptIcon, WarningOctagonIcon, WrenchIcon, type Icon } from "../icons";
import { PhotosField } from "../photos";
import { Picker } from "../picker";
import { driverItem } from "../quick/items";
import { useOptions } from "../quick/options";
import { useQuick } from "../quick/provider";
import { Chip } from "../ui";
import { useViewer } from "../viewer";

export const KIND_ICON: Record<IncidentView["kind"], Icon> = { ACCIDENT: WarningOctagonIcon, FINE: ReceiptIcon, BREAKDOWN: WrenchIcon, DAMAGE: CarProfileIcon, THEFT: WarningOctagonIcon };
const KINDS = ["ACCIDENT", "FINE", "BREAKDOWN", "DAMAGE", "THEFT"] as const;

export function IncidentSheet({ open, onClose, vehicleId, plate, driverId }: { open: boolean; onClose: () => void; vehicleId: string; plate: string; driverId?: string }) {
  const { t, locale } = useI18n();
  const { can } = useQuick();
  const o = useOptions();
  const w = t.carMore;
  const [kind, setKind] = useState<(typeof KINDS)[number]>("ACCIDENT");
  const [who, setWho] = useState(driverId ?? "");
  const [fault, setFault] = useState("100");
  const [charge, setCharge] = useState(false);
  const [cost, setCost] = useState("");
  const today = dayInRiyadh();
  return (
    <SheetForm open={open} onClose={onClose} title={`${w.incidentAdd}: ${plate}`} sub={w.incidentSub} action={addIncidentAction} submit={w.save}>
      <input type="hidden" name="vehicleId" value={vehicleId} />
      <Choice name="kind" label={w.whatHappened} columns={3} value={kind} onChange={setKind} options={KINDS.map((k) => ({ value: k, label: w.kinds[k], icon: KIND_ICON[k] }))} />
      <Picker name="driverId" label={w.who} placeholder={t.cash.form.searchDriver} items={o ? o.drivers.map((x) => driverItem(x, locale, t)) : null} value={who} onChange={setWho} />
      <div className="grid grid-cols-2 gap-3">
        <Field label={t.common.date}><input type="date" name="date" defaultValue={today} max={today} className="input" /></Field>
        <TextField label={w.time} name="time" type="time" optional />
        <TextField label={w.where} name="place" optional />
        <TextField label={w.report[kind]} name="report" ltr optional />
      </div>
      <NoteField label={w.whatHappened} name="text" />
      {kind === "ACCIDENT" ? (
        <>
          <Choice name="fault" label={w.fault} columns={5} value={fault} onChange={setFault} options={["0", "25", "50", "75", "100"].map((v) => ({ value: v, label: `${v}%` }))} />
          <TextField label={w.claim} name="claim" ltr optional />
          <Check name="injured" label={w.injured} />
        </>
      ) : null}
      <AmountField autoFocus={false} name="cost" label={w.cost[kind]} value={cost} onChange={setCost} quick={[]} />
      <p className="-mt-3 text-[14px] text-ink-2">{w.costHint}</p>
      {can("money.edit") ? (
        <div className="grid gap-3">
          <Check name="charge" label={w.charge} checked={charge} onChange={setCharge} />
          {charge ? <TextField key={cost} label={w.chargeHow} name="chargeAmount" inputMode="decimal" ltr defaultValue={cost} className="max-w-[260px]" /> : null}
        </div>
      ) : null}
      {kind === "FINE" ? null : driverId ? <p className="text-[14px] text-ink-2">{w.notReturned}</p> : <Check name="toWorkshop" label={w.toWorkshop} />}
      <PhotosField name="photos" label={w.photos} max={12} />
    </SheetForm>
  );
}

export function ServiceSheet({ open, onClose, vehicleId, plate, km, every, workshop }: { open: boolean; onClose: () => void; vehicleId: string; plate: string; km: number | null; every: number | null; workshop: boolean }) {
  const { t } = useI18n();
  const w = t.carMore;
  return (
    <SheetForm box open={open} onClose={onClose} title={`${w.serviceDone}: ${plate}`} sub={w.serviceDoneSub} action={serviceDoneAction} submit={t.common.save}>
      <input type="hidden" name="vehicleId" value={vehicleId} />
      <TextField label={w.serviceKm} name="km" inputMode="numeric" ltr hint={km ? fill(t.hand.kmLast, { n: fmtNumber(km) }) : undefined} />
      <TextField label={w.serviceEvery} name="every" inputMode="numeric" ltr defaultValue={every ?? 10000} />
      <TextField label={w.serviceDate} name="nextDate" type="date" optional />
      <Check name="kmOk" label={t.hand.kmOk} />
      {workshop ? <Check name="ready" label={t.cars.makeFree} defaultChecked /> : null}
    </SheetForm>
  );
}

/** Accidents, fines and breakdowns, newest first. The same list on a car and on a driver. */
export function Incidents({ list, by }: { list: IncidentView[]; by: "car" | "driver" }) {
  const { t, locale } = useI18n();
  const w = t.carMore;
  const { can } = useQuick();
  const viewer = useViewer();
  const [close, setClose] = useState<{ x: IncidentView; on: boolean; n: number } | null>(null);
  if (!list.length) return <p className="text-ink-2">{w.incidentsEmpty}</p>;
  return (
    <>
      <ul className="divide-y divide-line">
        {list.map((x) => {
          const I = KIND_ICON[x.kind];
          return (
            <li key={x.id} className="flex items-start gap-3.5 py-3.5">
              <span className={`grid size-11 shrink-0 place-items-center rounded-2xl ${x.closed ? "bg-raised text-ink-2" : "bg-bad-soft text-bad"}`}><I size={23} weight="duotone" /></span>
              <div className="min-w-0 flex-1 leading-snug">
                <p className="flex flex-wrap items-center gap-x-2 gap-y-1"><span className="font-[640]">{w.kinds[x.kind]}</span>{x.closed ? <Chip>{w.closed}</Chip> : <Chip tone="warn">{w.open}</Chip>}{x.injured ? <Chip tone="bad">{w.hurt}</Chip> : null}</p>
                <p className="text-[14px] text-ink-2">{[fmtDate(x.at, locale), x.place].filter(Boolean).join(" · ")}{by === "car" && x.driver ? <> · <Link href={`/drivers/${x.driver.id}?tab=car`} className="hover:underline">{locale === "ar" && x.driver.nameAr ? x.driver.nameAr : x.driver.name}</Link></> : by === "driver" ? <> · <Link href={`/cars?car=${x.car.id}`} className="num hover:underline">{x.car.plate}</Link></> : null}</p>
                {x.text ? <p dir="auto" className="mt-1 whitespace-pre-line">{x.text}</p> : null}
                <p className="mt-1 text-[14px] text-ink-2">{[x.report ? `${w.report[x.kind]}: ${x.report}` : null, x.claim ? `${w.claim}: ${x.claim}` : null, x.fault !== null ? fill(w.faultOf, { n: x.fault }) : null, x.cost ? sar(x.cost, locale) : null].filter(Boolean).join(" · ")}</p>
                {x.charged ? <p className="mt-0.5 text-[14px] font-[600]">{fill(w.charged, { amount: sar(x.charged, locale) })}</p> : null}
                {x.closed ? <p dir="auto" className="mt-1 text-[14px] text-good">{fmtDate(x.closed, locale)}{x.closedNote ? `: ${x.closedNote}` : ""}</p> : null}
                <div className="mt-2 flex flex-wrap items-center gap-2 empty:hidden">
                  {x.files.length ? x.files.map((f, i) => (
                    <button key={f.id} type="button" aria-label={w.photos} onClick={() => viewer.open(x.files.map((y) => ({ id: y.id, pdf: y.pdf, title: w.kinds[x.kind] })), i)} className="relative grid h-12 w-16 place-items-center overflow-hidden rounded-xl bg-sunken text-[12px] font-[600]">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      {f.pdf ? "PDF" : <img src={`/files/${f.id}?w=240`} alt="" loading="lazy" className="absolute inset-0 size-full object-cover" />}
                    </button>
                  )) : null}
                  {!x.closed && can("cars.edit") ? <button type="button" className="btn btn-plain btn-sm" onClick={() => setClose((y) => ({ x, on: true, n: (y?.n ?? 0) + 1 }))}>{w.close}</button> : null}
                </div>
              </div>
            </li>
          );
        })}
      </ul>
      {close ? (
        <SheetForm key={close.n} box open={close.on} onClose={() => setClose({ ...close, on: false })} title={`${w.close}: ${w.kinds[close.x.kind]}`} sub={w.closeSub} action={closeIncidentAction} submit={w.close}>
          <input type="hidden" name="id" value={close.x.id} />
          <NoteField label={w.closeNote} name="note" />
        </SheetForm>
      ) : null}
    </>
  );
}
