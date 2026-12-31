"use client";

import { useState } from "react";
import { spendAction } from "@/actions/cash";
import { dayInRiyadh } from "@/lib/dates";
import { fill, fmtPeriod, parseAmount, sar } from "@/lib/format";
import { wordOf } from "@/lib/lists";
import { AmountField, Check, Choice, Field, NoteField, SelectField, SheetForm, TextField } from "../form";
import { useI18n } from "../i18n";
import {
  BankIcon, CalendarBlankIcon, CarSimpleIcon, CaretDownIcon, DotsThreeIcon, DropIcon, GasPumpIcon, LightbulbIcon, LightningIcon, PackageIcon, ProhibitIcon, ScrollIcon,
  ShieldCheckIcon, ShowerIcon, StampIcon, StorefrontIcon, TireIcon, VaultIcon, WarningIcon, WrenchIcon, type Icon, TagIcon,
} from "../icons";
import { FileField } from "../photos";
import { Picker } from "../picker";
import { Money } from "../riyal";
import { carItem, driverItem } from "./items";
import { useOptions } from "./options";

export type MoneyKind = "borrow" | "salary" | "repaid" | "office" | "carCost";

const KIND = { borrow: "DRIVER_BORROWED", salary: "DRIVER_SALARY", repaid: "DRIVER_REPAID", office: "OFFICE", carCost: "VEHICLE" } as const;

const OFFICE: [string, Icon][] = [
  ["SUPPLIES", PackageIcon], ["FOOD", DropIcon], ["BILLS", LightbulbIcon], ["GOVERNMENT", StampIcon], ["TRANSPORT", CarSimpleIcon], ["REPAIRS", WrenchIcon], ["OTHER", DotsThreeIcon],
];
const CAR: [string, Icon][] = [
  ["FUEL", GasPumpIcon], ["MAINTENANCE", WrenchIcon], ["TYRES", TireIcon], ["CLEANING", ShowerIcon], ["TRAFFIC_FINE", ProhibitIcon], ["BREAKDOWN", LightningIcon],
  ["ACCIDENT", WarningIcon], ["REGISTRATION", ScrollIcon], ["INSURANCE", ShieldCheckIcon], ["OTHER", StorefrontIcon],
];

/** One form for everything the petty cash is used for. The amount comes first, then who or what it was for. */
export function MoneySheet({ kind, open, onClose, driverId: presetDriver, vehicleId: presetCar, amount, canBank, canHold }: {
  kind: MoneyKind; open: boolean; onClose: () => void; driverId?: string; vehicleId?: string; amount?: string; canBank: boolean; canHold: boolean;
}) {
  const { t, locale } = useI18n();
  const f = t.cash.form;
  const o = useOptions();
  const [text, setText] = useState(amount ?? "");
  const [driver, setDriver] = useState(presetDriver ?? "");
  const [car, setCar] = useState(presetCar ?? "");
  const [payback, setPayback] = useState<"next" | "monthly">("next");
  const [category, setCategory] = useState(kind === "office" ? "SUPPLIES" : "FUEL");
  const [loan, setLoan] = useState<string | null>(null);
  const [driverPays, setDriverPays] = useState(false);
  const [payer, setPayer] = useState("");
  const [picked, setSource] = useState<"box" | "bank" | null>(null);

  const forDriver = kind === "borrow" || kind === "salary" || kind === "repaid";
  const left = o?.left ?? null;
  const bankOk = canBank && forDriver;
  const source = picked ?? (canHold && ((left ?? 1) > 0 || !bankOk || kind === "repaid") ? "box" : "bank");
  const value = parseAmount(text);
  const d = o?.drivers.find((x) => x.id === driver);
  const v = o?.cars.find((x) => x.id === car);
  const loans = o?.loans.filter((l) => l.driverId === driver && l.left > 0) ?? [];
  const chosenLoan = loan ?? (d && (d.pay ?? 0) >= 0 && loans[0] ? loans[0].id : "");
  const payerId = payer || v?.driver?.id || "";
  const name = d ? (locale === "ar" && d.nameAr ? d.nameAr : d.name) : "";
  const today = dayInRiyadh();

  const [title, sub] =
    kind === "borrow" ? [f.borrowTitle, f.borrowSub] : kind === "salary" ? [f.salaryTitle, f.salarySub] : kind === "repaid" ? [f.repaidTitle, f.repaidSub]
    : kind === "office" ? [f.officeTitle, f.officeSub] : [f.carTitle, f.carSub];
  const amountText = value ? sar(value, locale) : "";
  const submit =
    !value ? f.submitEmpty
    : !forDriver ? fill(f.submitSpend, { amount: amountText })
    : !name ? f.submitEmpty
    : fill(kind === "borrow" ? f.submitBorrow : kind === "salary" ? f.submitSalary : f.submitRepaid, { amount: amountText, name });

  // The exact amount that is open now is offered as one press.
  const open1 = kind === "salary" ? Math.max(0, d?.pay ?? 0) : kind === "repaid" ? (chosenLoan ? loans.find((l) => l.id === chosenLoan)?.left ?? 0 : Math.max(0, -(d?.pay ?? 0))) : 0;
  const quick = open1 > 0 ? [open1, ...(kind === "salary" ? [] : [50, 100, 200].filter((q) => q < open1))].slice(0, 4) : kind === "salary" ? [500, 1000, 1500, 2000] : undefined;

  return (
    <SheetForm open={open} onClose={onClose} title={title} sub={sub} action={spendAction} submit={submit}>
      <input type="hidden" name="kind" value={KIND[kind]} />
      <AmountField value={text} onChange={setText} quick={quick} />

      {forDriver ? (
        <Picker name="driverId" label={f.driver} placeholder={f.searchDriver} items={o ? o.drivers.map((x) => driverItem(x, locale, t)) : null} value={driver} onChange={(x) => { setDriver(x); setLoan(null); }} />
      ) : null}

      {kind === "carCost" ? (
        <Picker name="vehicleId" label={f.car} placeholder={f.searchCar} items={o ? o.cars.map((x) => carItem(x, t)) : null} value={car} onChange={(x) => { setCar(x); setPayer(""); }} />
      ) : null}

      {kind === "office" ? (
        <>
          <TextField label={f.what} name="description" placeholder={f.whatPlaceholder} autoComplete="off" />
          <Choice name="category" label={f.category} columns={3} value={category} onChange={setCategory} options={(o?.lists.OFFICE.filter((x) => x.on) ?? OFFICE.map(([key]) => ({ key, own: false, en: "", ar: "" }))).map((x) => ({ value: x.key, icon: OFFICE.find(([k]) => k === x.key)?.[1] ?? TagIcon, label: x.own ? wordOf(x, locale) : t.labels.office[x.key as keyof typeof t.labels.office] }))} />
        </>
      ) : null}

      {kind === "carCost" ? (
        <>
          <Choice name="category" label={f.category} columns={3} value={category} onChange={setCategory} options={CAR.map(([k, icon]) => ({ value: k, icon, label: t.labels.carCost[k as keyof typeof t.labels.carCost] }))} />
          <Check name="driverPays" label={f.driverPays} checked={driverPays} onChange={setDriverPays} />
          {driverPays ? (
            <div className="grid gap-4 rounded-[20px] bg-raised p-4">
              <TextField key={text} label={f.driverPaysHow} name="chargeAmount" inputMode="decimal" ltr defaultValue={text} className="[&_.input]:bg-surface" />
              <Picker name="chargeDriverId" label={f.driver} placeholder={f.searchDriver} items={o ? o.drivers.map((x) => driverItem(x, locale, t)) : null} value={payerId} onChange={(x) => setPayer(x)} />
            </div>
          ) : null}
        </>
      ) : null}

      {kind === "borrow" ? (
        <>
          <Choice
            name="payback" label={f.payback} value={payback} onChange={setPayback}
            options={[{ value: "next", label: f.paybackNext, icon: LightningIcon }, { value: "monthly", label: f.paybackMonthly, icon: CalendarBlankIcon }]}
          />
          {payback === "monthly" ? (
            <div className="grid grid-cols-2 gap-3">
              <TextField label={f.instalment} name="instalment" inputMode="decimal" ltr placeholder="100" />
              <TextField label={f.firstMonth} name="firstMonth" type="month" defaultValue={today.slice(0, 7)} ltr />
            </div>
          ) : null}
        </>
      ) : null}

      {kind === "repaid" && loans.length ? (
        <Choice
          name="loanId" label={f.loan} columns={1} value={chosenLoan} onChange={(x) => setLoan(x)}
          options={[
            { value: "", label: f.loanPay, hint: d && (d.pay ?? 0) < 0 ? <Money value={-(d.pay ?? 0)} /> : undefined },
            ...loans.map((l) => ({ value: l.id, label: fill(f.loanLeft, { type: t.labels.loan[l.type], amount: sar(l.left, locale) }) })),
          ]}
        />
      ) : null}

      {kind === "salary" ? (
        <SelectField
          label={f.month} name="period" defaultValue={o?.period ?? today.slice(0, 7)}
          options={[0, 1, 2].map((back) => {
            const [y, m] = today.slice(0, 7).split("-").map(Number);
            const p = new Date(Date.UTC(y, m - 1 - back, 1)).toISOString().slice(0, 7);
            return { value: p, label: fmtPeriod(p, locale) };
          })}
        />
      ) : null}

      {bankOk && canHold ? (
        <Choice
          name="source" label={kind === "repaid" ? f.sourceInto : f.source} value={source} onChange={setSource}
          options={[
            { value: "box", icon: VaultIcon, label: f.fromBox, hint: left !== null ? fill(f.boxLeft, { amount: sar(left, locale) }) : undefined },
            { value: "bank", icon: BankIcon, label: f.fromBank },
          ]}
        />
      ) : (
        <input type="hidden" name="source" value={source} />
      )}

      <details className="group rounded-[18px] bg-raised">
        <summary className="flex min-h-12 items-center justify-between rounded-[18px] px-4 font-[560] text-ink-2">
          {f.moreOptions}
          <CaretDownIcon size={16} weight="bold" className="transition-transform group-open:rotate-180" />
        </summary>
        <div className="grid gap-4 px-4 pt-1 pb-4 [&_.input]:bg-surface">
          <Field label={t.common.date}>
            <input type="date" name="date" defaultValue={today} max={today} className="input" />
          </Field>
          {kind === "office" ? null : <NoteField label={f.forWhat} name="description" />}
          <FileField name="receipt" label={f.receipt} text={t.common.addPhoto} className="aspect-[2.4]" />
        </div>
      </details>
    </SheetForm>
  );
}
