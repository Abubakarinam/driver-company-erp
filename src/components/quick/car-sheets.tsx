"use client";

import { useState } from "react";
import { addCarCostAction, saveCarAction } from "@/actions/cars";
import { dayInRiyadh } from "@/lib/dates";
import { BODY_TYPES, PAINTS } from "@/lib/draw/car";
import { fill } from "@/lib/format";
import { wordOf } from "@/lib/lists";
import { CarPicture } from "../car-picture";
import { AmountField, Check, Choice, Field, NoteField, SelectField, SheetForm, TextField } from "../form";
import { useI18n } from "../i18n";
import { FileField } from "../photos";
import { Picker } from "../picker";
import { Plate } from "../plate";
import { driverItem } from "./items";
import { useOptions } from "./options";

export function CarCostSheet({ open, onClose, vehicleId, driverId }: { open: boolean; onClose: () => void; vehicleId: string; driverId?: string }) {
  const { t, locale } = useI18n();
  const o = useOptions();
  const [text, setText] = useState("");
  const [pays, setPays] = useState(false);
  const [payer, setPayer] = useState(driverId ?? "");
  const today = dayInRiyadh();
  const kinds = ["MAINTENANCE", "FUEL", "TYRES", "BREAKDOWN", "ACCIDENT", "TRAFFIC_FINE", "REGISTRATION", "INSURANCE", "CLEANING", "OTHER"] as const;
  return (
    <SheetForm open={open} onClose={onClose} title={t.cars.costAdd} sub={t.cars.costSub} action={addCarCostAction} submit={t.common.save}>
      <input type="hidden" name="vehicleId" value={vehicleId} />
      <AmountField value={text} onChange={setText} quick={[]} />
      <SelectField label={t.cash.form.category} name="category" options={kinds.map((k) => ({ value: k, label: t.labels.carCost[k] }))} />
      <TextField label={t.cars.costVendor} name="vendor" optional />
      <NoteField label={t.common.note} name="description" />
      <Field label={t.common.date}>
        <input type="date" name="date" defaultValue={today} max={today} className="input" />
      </Field>
      <Check name="driverPays" label={t.cash.form.driverPays} checked={pays} onChange={setPays} />
      {pays ? (
        <div className="grid gap-4 rounded-[20px] bg-raised p-4">
          <TextField key={text} label={t.cash.form.driverPaysHow} name="chargeAmount" inputMode="decimal" ltr defaultValue={text} className="[&_.input]:bg-surface" />
          <Picker name="chargeDriverId" label={t.cash.form.driver} placeholder={t.cash.form.searchDriver} items={o ? o.drivers.map((x) => driverItem(x, locale, t)) : null} value={payer} onChange={setPayer} />
        </div>
      ) : null}
      <FileField name="receipt" label={t.cash.form.receipt} text={t.common.addPhoto} className="aspect-[2.4]" />
    </SheetForm>
  );
}

export interface CarValues {
  id: string; plate: string; companyId: string; make: string | null; model: string | null; year: number | null; color: string | null; body: string; registrationType: string | null;
  chassis: string | null; serial: string | null; registrationExpiry: string; insuranceCompany: string | null; insurancePolicy: string | null; insuranceExpiry: string; dailyRent: number | null; notes: string | null;
  fuelType: string | null; gearbox: string | null; ownership: "OWNED" | "RENTED" | "DRIVER"; rentedFrom: string | null; rentPerMonth: number | null; rentEnds: string; boughtOn: string; boughtFor: number | null;
  inspectionExpiry: string; permitExpiry: string; odometer: number | null; serviceEvery: number | null; serviceAt: number | null; serviceDate: string; tracker: string | null; keys: number | null; parked: string | null; photoId: string | null; extra: Record<string, string>;
}

const Group = ({ title, open, children }: { title: string; open?: boolean; children: React.ReactNode }) => (
  <details className="rounded-[18px] bg-raised" open={open}>
    <summary className="flex min-h-12 items-center px-4 font-[560] text-ink-2">{title}</summary>
    <div className="grid grid-cols-2 gap-x-3 gap-y-4 px-4 pt-1 pb-4 [&_.input]:bg-surface">{children}</div>
  </details>
);

export function CarSheet({ open, onClose, car, onDone }: { open: boolean; onClose: () => void; car?: CarValues; onDone?: (id: string) => void }) {
  const { t, locale } = useI18n();
  const o = useOptions();
  const f = t.cars.fields;
  const [body, setBody] = useState(car?.body ?? "SEDAN");
  const [color, setColor] = useState(car?.color ?? "White");
  const [plate, setPlate] = useState(car?.plate ?? "");
  const [owner, setOwner] = useState(car?.ownership ?? "OWNED");
  const companies = o?.companies ?? [];
  const w = t.carMore;
  const own = o?.lists.CAR_FIELD.filter((x) => x.on) ?? [];
  return (
    <SheetForm
      open={open} onClose={onClose} title={car ? fill(t.cars.editTitle, { plate: car.plate }) : t.cars.createTitle} sub={car ? undefined : t.cars.createSub}
      action={saveCarAction} submit={car ? t.common.save : t.cars.createSubmit} onDone={(r) => onDone?.((r.data as { id: string }).id)}
    >
      {car ? <input type="hidden" name="id" value={car.id} /> : null}
      <div className="flex min-h-[126px] items-center justify-between gap-4 rounded-[20px] bg-raised px-5 py-4">
        <CarPicture id="new" body={body} color={color} width={196} className="min-w-0 shrink" />
        <Plate plate={plate || "0000 AAA"} width={124} className={plate ? "" : "opacity-35"} />
      </div>
      <div className="grid grid-cols-2 gap-x-3 gap-y-5">
        <TextField label={f.plate} name="plate" value={plate} onChange={(e) => setPlate(e.target.value.toUpperCase())} placeholder="2612 BTA" ltr autoComplete="off" className="col-span-full" hint={f.plateHint} />
        {companies.length === 1 ? <input type="hidden" name="companyId" value={companies[0].id} /> : (
          <SelectField key={companies.length} label={f.company} name="companyId" defaultValue={car?.companyId} options={companies.map((c) => ({ value: c.id, label: `${c.code} · ${locale === "ar" && c.nameAr ? c.nameAr : c.name}` }))} className="col-span-full" />
        )}
        <TextField label={f.make} name="make" defaultValue={car?.make ?? ""} placeholder="Toyota" />
        <TextField label={f.model} name="model" defaultValue={car?.model ?? ""} placeholder="Yaris" />
      </div>
      <Choice name="body" label={f.body} columns={3} value={body} onChange={setBody} options={BODY_TYPES.map((b) => ({ value: b as string, label: t.labels.body[b] }))} />
      <fieldset className="grid gap-2">
        <legend className="field-label mb-2">{f.color}</legend>
        <div className="flex flex-wrap gap-2">
          {PAINTS.map((p) => {
            const label = t.labels.paint[p.name as keyof typeof t.labels.paint];
            return (
              <label key={p.name} title={label} className={`grid size-11 place-items-center rounded-full has-focus-visible:outline-[2.5px] has-focus-visible:outline-brand-text ${color === p.name ? "shadow-[inset_0_0_0_2.5px_var(--brand-text)]" : ""}`}>
                <input type="radio" name="color" value={p.name} checked={color === p.name} onChange={() => setColor(p.name)} className="sr-only" aria-label={label} />
                <span className="size-8 rounded-full shadow-[inset_0_0_0_1px_rgb(0_0_0/0.18)]" style={{ background: p.hex }} />
              </label>
            );
          })}
        </div>
      </fieldset>
      <Group title={w.groups.papers} open={Boolean(car)}>
        <TextField label={f.registrationExpiry} name="registrationExpiry" type="date" defaultValue={car?.registrationExpiry} />
        <TextField label={f.insuranceExpiry} name="insuranceExpiry" type="date" defaultValue={car?.insuranceExpiry} />
        <TextField label={w.inspection} name="inspectionExpiry" type="date" defaultValue={car?.inspectionExpiry} optional />
        <TextField label={w.permit} name="permitExpiry" type="date" defaultValue={car?.permitExpiry} optional />
        <SelectField
          label={f.registrationType} name="registrationType" defaultValue={car?.registrationType ?? "Private"}
          options={[
            { value: "Private", label: f.private }, { value: "Transport", label: f.transport }, { value: "Public transport", label: f.public },
            ...(car?.registrationType && !["Private", "Transport", "Public transport"].includes(car.registrationType) ? [{ value: car.registrationType, label: car.registrationType }] : []),
          ]}
        />
        <TextField label={f.serial} name="serial" ltr defaultValue={car?.serial ?? ""} />
        <TextField label={f.insuranceCompany} name="insuranceCompany" defaultValue={car?.insuranceCompany ?? ""} />
        <TextField label={f.insurancePolicy} name="insurancePolicy" ltr defaultValue={car?.insurancePolicy ?? ""} />
      </Group>
      <Group title={w.groups.car}>
        <TextField label={f.year} name="year" inputMode="numeric" ltr defaultValue={car?.year ?? ""} />
        <TextField label={f.chassis} name="chassis" ltr defaultValue={car?.chassis ?? ""} />
        <SelectField label={w.fuel} name="fuelType" defaultValue={car?.fuelType ?? "PETROL91"} options={Object.entries(w.fuels).map(([value, label]) => ({ value, label }))} />
        <SelectField label={w.gearbox} name="gearbox" defaultValue={car?.gearbox ?? "AUTO"} options={Object.entries(w.gears).map(([value, label]) => ({ value, label }))} />
        <div className="col-span-full"><FileField name="photo" label={w.photo} text={t.common.addPhoto} pdf={false} currentId={car?.photoId ?? null} className="aspect-[2.4]" /></div>
      </Group>
      <Group title={w.groups.service}>
        <TextField label={w.odometer} name="odometer" inputMode="numeric" ltr defaultValue={car?.odometer ?? ""} />
        <TextField label={w.serviceEvery} name="serviceEvery" inputMode="numeric" ltr defaultValue={car?.serviceEvery ?? ""} placeholder="10000" />
        <TextField label={w.serviceAt} name="serviceAt" inputMode="numeric" ltr defaultValue={car?.serviceAt ?? ""} optional />
        <TextField label={w.serviceDate} name="serviceDate" type="date" defaultValue={car?.serviceDate} optional />
      </Group>
      <Group title={w.groups.owner}>
        <div className="col-span-full"><Choice name="ownership" label={w.ownership} columns={3} value={owner} onChange={setOwner} options={(["OWNED", "RENTED", "DRIVER"] as const).map((v) => ({ value: v, label: w.owners[v] }))} /></div>
        {owner === "RENTED" ? (
          <>
            <TextField label={w.rentedFrom} name="rentedFrom" defaultValue={car?.rentedFrom ?? ""} />
            <TextField label={w.rentPerMonth} name="rentPerMonth" inputMode="decimal" ltr defaultValue={car?.rentPerMonth ?? ""} />
            <TextField label={w.rentEnds} name="rentEnds" type="date" defaultValue={car?.rentEnds} />
          </>
        ) : owner === "OWNED" ? (
          <>
            <TextField label={w.boughtOn} name="boughtOn" type="date" defaultValue={car?.boughtOn} optional />
            <TextField label={w.boughtFor} name="boughtFor" inputMode="decimal" ltr defaultValue={car?.boughtFor ?? ""} optional />
          </>
        ) : null}
        <TextField label={f.dailyRent} name="dailyRent" inputMode="decimal" ltr defaultValue={car?.dailyRent ?? ""} optional />
      </Group>
      <Group title={w.groups.more}>
        <TextField label={w.tracker} name="tracker" ltr defaultValue={car?.tracker ?? ""} />
        <TextField label={w.keys} name="keys" inputMode="numeric" ltr defaultValue={car?.keys ?? ""} />
        <TextField label={w.parked} name="parked" list="car-places" defaultValue={car?.parked ?? ""} className="col-span-full" />
        <datalist id="car-places">{(o?.lists.PLACE ?? []).filter((p) => p.on).map((p) => <option key={p.key} value={wordOf(p, locale)} />)}</datalist>
        <div className="col-span-full"><NoteField label={f.notes} name="notes" defaultValue={car?.notes ?? ""} /></div>
      </Group>
      {own.length ? <Group title={w.groups.own} open>{own.map((x) => <TextField key={x.key} label={wordOf(x, locale)} name={`x:${x.key}`} defaultValue={car?.extra[x.key] ?? ""} />)}</Group> : null}
    </SheetForm>
  );
}
