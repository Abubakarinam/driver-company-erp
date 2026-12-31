"use client";

import { useState } from "react";
import { addCarCostAction, checkCarAction, giveCarAction, saveCarAction, takeCarAction } from "@/actions/cars";
import { dayInRiyadh } from "@/lib/dates";
import { BODY_TYPES, PAINTS } from "@/lib/draw/car";
import { fill } from "@/lib/format";
import { CarPicture } from "../car-picture";
import { AmountField, Check, Choice, Field, NoteField, SelectField, SheetForm, TextField } from "../form";
import { useI18n } from "../i18n";
import { SealCheckIcon, WarningIcon, WarningOctagonIcon } from "../icons";
import { FileField, PhotosField } from "../photos";
import { Picker } from "../picker";
import { Plate } from "../plate";
import { carItem, driverItem } from "./items";
import { useOptions } from "./options";

type Condition = "GOOD" | "MINOR" | "DAMAGED";

/** The same few questions each time: how does it look, a few photos, the kilometres. */
function ConditionFields() {
  const { t } = useI18n();
  const [c, setC] = useState<Condition>("GOOD");
  const today = dayInRiyadh();
  return (
    <>
      <Choice<Condition>
        name="condition" label={t.cars.condition} value={c} onChange={setC}
        options={[
          { value: "GOOD", label: t.labels.condition.GOOD, icon: SealCheckIcon, tone: "good" },
          { value: "MINOR", label: t.labels.condition.MINOR, icon: WarningIcon, tone: "warn" },
          { value: "DAMAGED", label: t.labels.condition.DAMAGED, icon: WarningOctagonIcon, tone: "bad" },
        ]}
      />
      <PhotosField name="photos" label={t.cars.photos} hint={t.cars.photosHint} />
      {c !== "GOOD" ? <NoteField label={t.common.note} name="note" optional={false} placeholder={t.cars.notePlaceholder} /> : null}
      <div className="grid grid-cols-2 gap-3">
        <TextField label={t.cars.km} name="km" inputMode="numeric" ltr optional />
        <Field label={t.cars.when}>
          <input type="date" name="date" defaultValue={today} max={today} className="input" />
        </Field>
      </div>
    </>
  );
}

export function GiveCarSheet({ open, onClose, vehicleId, driverId }: { open: boolean; onClose: () => void; vehicleId?: string; driverId?: string }) {
  const { t, locale } = useI18n();
  const o = useOptions();
  const [car, setCar] = useState(vehicleId ?? "");
  const [driver, setDriver] = useState(driverId ?? "");
  const v = o?.cars.find((x) => x.id === car);
  const d = o?.drivers.find((x) => x.id === driver);
  const name = d ? (locale === "ar" && d.nameAr ? d.nameAr : d.name) : "";
  return (
    <SheetForm
      open={open} onClose={onClose} action={giveCarAction}
      title={vehicleId && v ? fill(t.cars.giveTitle, { plate: v.plate }) : t.shell.actions.giveCar}
      submit={name ? fill(t.cars.giveSubmit, { name }) : t.cars.giveSubmitEmpty}
    >
      {vehicleId && v ? (
        <div className="row justify-between rounded-[20px] bg-raised px-5 py-4">
          <input type="hidden" name="vehicleId" value={car} />
          <CarPicture id={`give${v.id}`} body={v.body} color={v.color} width={148} />
          <Plate plate={v.plate} width={116} />
        </div>
      ) : (
        <Picker
          name="vehicleId" label={t.cars.whichCar} placeholder={t.cash.form.searchCar} value={car} onChange={setCar}
          items={o ? o.cars.map((x) => carItem(x, t, x.driver ? `${t.labels.carStatus.ASSIGNED}: ${x.driver.name}` : undefined)) : null}
        />
      )}
      <Picker
        name="driverId" label={t.cars.whichDriver} placeholder={t.cash.form.searchDriver} value={driver} onChange={setDriver}
        items={o ? o.drivers.map((x) => ({ ...driverItem(x, locale, t, x.car ? `${t.labels.carStatus.ASSIGNED}: ${x.car}` : undefined), end: undefined })) : null}
      />
      <ConditionFields />
      <TextField key={v?.rent ?? 0} label={t.cars.rent} name="rent" inputMode="decimal" ltr optional defaultValue={v?.rent ?? ""} />
    </SheetForm>
  );
}

export function CheckCarSheet({ open, onClose, assignmentId, plate }: { open: boolean; onClose: () => void; assignmentId: string; plate: string }) {
  const { t } = useI18n();
  return (
    <SheetForm open={open} onClose={onClose} title={fill(t.cars.checkTitle, { plate })} action={checkCarAction} submit={t.cars.checkSubmit}>
      <input type="hidden" name="assignmentId" value={assignmentId} />
      <input type="hidden" name="plate" value={plate} />
      <ConditionFields />
    </SheetForm>
  );
}

export function TakeCarSheet({ open, onClose, assignmentId, plate, driver, canCharge }: { open: boolean; onClose: () => void; assignmentId: string; plate: string; driver: string; canCharge: boolean }) {
  const { t } = useI18n();
  const [charge, setCharge] = useState(false);
  return (
    <SheetForm open={open} onClose={onClose} title={fill(t.cars.takeTitle, { plate, name: driver })} action={takeCarAction} submit={t.cars.takeSubmit}>
      <input type="hidden" name="assignmentId" value={assignmentId} />
      <input type="hidden" name="plate" value={plate} />
      <ConditionFields />
      <div className="grid gap-2 rounded-[20px] bg-raised px-4 py-3">
        <Check name="toWorkshop" label={t.cars.toWorkshop} />
        {canCharge ? <Check name="charge" label={t.cars.chargeAsk} checked={charge} onChange={setCharge} /> : null}
        {charge ? <TextField label={t.cars.chargeHow} name="chargeAmount" inputMode="decimal" ltr className="pb-1 [&_.input]:bg-surface" /> : null}
      </div>
    </SheetForm>
  );
}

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
}

export function CarSheet({ open, onClose, car, onDone }: { open: boolean; onClose: () => void; car?: CarValues; onDone?: (id: string) => void }) {
  const { t, locale } = useI18n();
  const o = useOptions();
  const f = t.cars.fields;
  const [body, setBody] = useState(car?.body ?? "SEDAN");
  const [color, setColor] = useState(car?.color ?? "White");
  const [plate, setPlate] = useState(car?.plate ?? "");
  const companies = o?.companies ?? [];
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
      <details className="rounded-[18px] bg-raised" open={Boolean(car)}>
        <summary className="flex min-h-12 items-center px-4 font-[560] text-ink-2">{t.cars.papers}</summary>
        <div className="grid grid-cols-2 gap-x-3 gap-y-4 px-4 pt-1 pb-4 [&_.input]:bg-surface">
          <TextField label={f.registrationExpiry} name="registrationExpiry" type="date" defaultValue={car?.registrationExpiry} />
          <TextField label={f.insuranceExpiry} name="insuranceExpiry" type="date" defaultValue={car?.insuranceExpiry} />
          <SelectField
            label={f.registrationType} name="registrationType" defaultValue={car?.registrationType ?? "Private"}
            options={[
              { value: "Private", label: f.private }, { value: "Transport", label: f.transport }, { value: "Public transport", label: f.public },
              ...(car?.registrationType && !["Private", "Transport", "Public transport"].includes(car.registrationType) ? [{ value: car.registrationType, label: car.registrationType }] : []),
            ]}
          />
          <TextField label={f.year} name="year" inputMode="numeric" ltr defaultValue={car?.year ?? ""} />
          <TextField label={f.insuranceCompany} name="insuranceCompany" defaultValue={car?.insuranceCompany ?? ""} />
          <TextField label={f.insurancePolicy} name="insurancePolicy" ltr defaultValue={car?.insurancePolicy ?? ""} />
          <TextField label={f.chassis} name="chassis" ltr defaultValue={car?.chassis ?? ""} />
          <TextField label={f.serial} name="serial" ltr defaultValue={car?.serial ?? ""} />
          <TextField label={f.dailyRent} name="dailyRent" inputMode="decimal" ltr defaultValue={car?.dailyRent ?? ""} />
          <div className="col-span-full"><NoteField label={f.notes} name="notes" defaultValue={car?.notes ?? ""} /></div>
        </div>
      </details>
    </SheetForm>
  );
}
