"use client";

import { useState } from "react";
import { addCostAction } from "@/actions/costs";
import { COST_GROUPS, COST_KINDS, costKind, PLANS, schedule, transferPrice, type Plan } from "@/lib/costs/kinds";
import { addMonths, dayInRiyadh } from "@/lib/dates";
import { fill, fmtPeriod, plural, sar } from "@/lib/format";
import { parseAmount } from "@/lib/format";
import { AmountField, Check, Choice, Field, NoteField, SelectField, SheetForm, TextField } from "../form";
import { useI18n } from "../i18n";
import {
  AirplaneTiltIcon, ArrowsLeftRightIcon, BankIcon, BuildingsIcon, CalendarBlankIcon, CaretDownIcon, CheckIcon, ClockIcon, HandshakeIcon, IdentificationCardIcon, LightningIcon, MoneyIcon, ScalesIcon,
  ScissorsIcon, StampIcon, SteeringWheelIcon, StethoscopeIcon, UserIcon, UsersThreeIcon, VaultIcon, type Icon,
} from "../icons";
import { FileField } from "../photos";
import { Picker } from "../picker";
import { Money } from "../riyal";
import { driverItem } from "./items";
import { useOptions } from "./options";

const TILES: [string, Icon][] = [
  ["TRANSFER_IN", HandshakeIcon], ["TRANSFER_OUT", ArrowsLeftRightIcon], ["IQAMA", IdentificationCardIcon], ["LICENSE", SteeringWheelIcon], ["MEDICAL", StethoscopeIcon], ["EXIT_REENTRY", AirplaneTiltIcon],
];
type Split = "company" | "half" | "driver" | "three";
const PLAN_ICON: Record<Plan, Icon> = { ONCE: LightningIcon, MONTHS: CalendarBlankIcon, LATER: ClockIcon, PAID: CheckIcon };
const cents = (v: string) => Math.round((parseAmount(v) ?? 0) * 100);
const money = (c: number) => (c % 100 ? (c / 100).toFixed(2) : String(c / 100));

/** What was paid for a driver, who carries which part, and how the driver's part comes back. */
export function CostSheet({ open, onClose, driverId, type: presetType, moveId, transferNo, canHold }: { open: boolean; onClose: () => void; driverId?: string; type?: string; moveId?: string; transferNo?: number; canHold: boolean }) {
  const { t, locale } = useI18n();
  const w = t.costs;
  const o = useOptions();
  const today = dayInRiyadh();
  const [driver, setDriver] = useState(driverId ?? "");
  const [type, setType] = useState(presetType ?? "TRANSFER_IN");
  const [typed, setTyped] = useState<string | null>(null);
  const [no, setNo] = useState(Math.min(3, Math.max(1, transferNo ?? 1)));
  const [forMonths, setForMonths] = useState(type === "LEVY" ? 3 : 12);
  const [split, setSplit] = useState<Split>("company");
  const [mine, setMine] = useState<string | null>(null);
  const [other, setOther] = useState("");
  const [plan, setPlan] = useState<Plan>("MONTHS");
  const [months, setMonths] = useState(3);
  const [first, setFirst] = useState(today.slice(0, 7));
  const [from, setFrom] = useState<"BANK_TRANSFER" | "CASH" | "BOX">("BANK_TRANSFER");
  const [start, setStart] = useState<string | null>(null);

  const kind = costKind(type);
  const own = o?.lists.COST.filter((x) => x.on && x.own) ?? [];
  const transfer = type === "TRANSFER_IN" || type === "TRANSFER_OUT";
  const base = transfer ? (o?.prices[`TRANSFER_${no}`] ?? transferPrice(no)) : (o?.prices[type] ?? kind?.price ?? null);
  const usual = base === null ? null : kind?.per === "year" ? Math.ceil((base * forMonths) / 12) : kind?.per === "month" ? base * forMonths : base;
  const text = typed ?? (usual ? String(usual) : "");
  const total = cents(text);

  // The parts always add up to the total: whatever is typed, the company carries the rest.
  const otherPart = split === "three" ? Math.min(total, cents(other)) : 0;
  const rest = total - otherPart;
  const driverPart = split === "company" ? 0 : Math.min(rest, mine !== null ? cents(mine) : split === "driver" ? total : split === "half" ? Math.ceil(total / 200) * 100 > rest ? rest : Math.ceil(total / 200) * 100 : 0);
  const companyPart = rest - driverPart;
  const parts = schedule(driverPart, plan, months);

  const d = o?.drivers.find((x) => x.id === driver);
  const freelancer = d?.kind === "FREELANCER";
  const name = d ? (locale === "ar" && d.nameAr ? d.nameAr : d.name) : "";
  const covers = Boolean(kind?.covers || kind?.per);
  // A renewal starts where the iqama ends, or today when it has already ended.
  const begins = start ?? (type === "IQAMA" && d?.iqamaEnds && d.iqamaEnds > today ? d.iqamaEnds : today);
  const ends = covers ? endOf(begins, forMonths) : "";
  const pick = (k: string) => { setType(k); setTyped(null); setForMonths(k === "LEVY" || k === "HOUSING" ? 3 : 12); };
  const chooseSplit = (x: Split) => { setSplit(x); setMine(null); };
  const each = parts.length ? sar(parts[0] / 100, locale) : "";
  const last = parts.at(-1);
  const line = !parts.length ? "" : parts.length === 1
    ? fill(w.planOne, { amount: each, from: fmtPeriod(first, locale) })
    : fill(last === parts[0] ? w.planLine : w.planLineLast, { amount: each, last: sar((last ?? 0) / 100, locale), from: fmtPeriod(first, locale), to: fmtPeriod(addMonths(first, parts.length - 1), locale) });

  return (
    <SheetForm
      open={open} onClose={onClose} wide title={d && driverId ? fill(w.addFor, { name }) : w.addTitle} action={addCostAction}
      submit={total ? fill(w.submit, { amount: sar(total / 100, locale) }) : w.submitEmpty}
    >
      <input type="hidden" name="type" value={type} />
      <input type="hidden" name="driverPart" value={driverPart ? money(driverPart) : ""} />
      <input type="hidden" name="otherPart" value={otherPart ? money(otherPart) : ""} />
      {moveId ? <input type="hidden" name="moveId" value={moveId} /> : null}
      <Picker name="driverId" label={w.driver} placeholder={t.cash.form.searchDriver} items={o ? o.drivers.map((x) => driverItem(x, locale, t)) : null} value={driver} onChange={setDriver} />

      <fieldset className="grid gap-2.5">
        <legend className="field-label mb-1.5">{w.what}</legend>
        <div className="grid grid-cols-6 gap-2 max-sm:grid-cols-3">
          {TILES.map(([k, I]) => (
            <button key={k} type="button" aria-pressed={type === k} onClick={() => pick(k)} className="grid min-h-[92px] content-between justify-items-start rounded-2xl bg-raised p-3 text-start text-[13.5px] leading-tight font-[600] shadow-[inset_0_0_0_1px_var(--line)] transition-colors aria-pressed:bg-ink aria-pressed:text-surface aria-pressed:shadow-none">
              <I size={25} weight="duotone" />{costKind(k)![locale === "ar" ? "ar" : "en"]}
            </button>
          ))}
        </div>
        <select aria-label={w.which} value={type} onChange={(e) => pick(e.target.value)} className="input">
          {COST_GROUPS.map((g) => (
            <optgroup key={g} label={w.groups[g]}>{COST_KINDS.filter((k) => k.group === g).map((k) => <option key={k.key} value={k.key}>{locale === "ar" ? k.ar : k.en}</option>)}</optgroup>
          ))}
          {own.length ? <optgroup label={w.groups.own}>{own.map((k) => <option key={k.key} value={k.key}>{locale === "ar" ? k.ar : k.en}</option>)}</optgroup> : null}
        </select>
        {type === "OTHER" ? <TextField label={w.which} name="what" autoComplete="off" /> : null}
      </fieldset>

      {transfer ? (
        <Choice name="transferNo" label={w.transferNo} value={String(no)} onChange={(x) => { setNo(Number(x)); setTyped(null); }} options={[1, 2, 3].map((n) => ({ value: String(n), label: w.transferNos[n - 1], hint: <Money value={o?.prices[`TRANSFER_${n}`] ?? transferPrice(n)} /> }))} />
      ) : null}
      {covers ? (
        <Choice name="forMonths" label={w.howLong} value={String(forMonths)} onChange={(x) => { setForMonths(Number(x)); setTyped(null); }} columns={4} options={(kind?.per === "month" ? [1, 3, 6, 12] : [3, 6, 9, 12]).map((n) => ({ value: String(n), label: plural(w.monthsN, n, locale) }))} />
      ) : null}

      <AmountField value={text} onChange={setTyped} label={w.total} quick={[]} autoFocus={false} />
      {usual && total !== usual * 100 ? <button type="button" onClick={() => setTyped(null)} className="link -mt-3 justify-self-start text-[14px]">{fill(w.usual, { amount: sar(usual, locale) })}</button> : null}

      <Choice
        name="split" label={w.split} value={split} onChange={chooseSplit} columns={4}
        options={[{ value: "company", label: w.splits.company }, { value: "half", label: w.splits.half }, { value: "driver", label: w.splits.driver }, { value: "three", label: w.splits.three }]}
      />
      {total > 0 ? (
        <div className="grid gap-3.5">
          <Note company={companyPart} driver={driverPart} other={otherPart} onCut={split === "three" ? undefined : (c) => { setMine(money(total - c)); if (split === "company") setSplit("half"); }} />
          {split === "company" ? null : (
            <div className={`grid gap-3 ${split === "three" ? "grid-cols-3 max-sm:grid-cols-1" : "grid-cols-2"}`}>
              <TextField label={w.driver} inputMode="decimal" ltr value={mine ?? (driverPart ? money(driverPart) : "")} onChange={(e) => setMine(e.target.value)} />
              {split === "three" ? <TextField label={type === "TRANSFER_OUT" ? w.newCompany : w.other} inputMode="decimal" ltr value={other} onChange={(e) => setOther(e.target.value)} placeholder="0" /> : null}
              <Field label={w.company}><output className="input flex items-center bg-transparent"><Money value={companyPart / 100} className="font-[640]" /></output></Field>
              {split === "three" ? <TextField label={w.otherWho} name="otherName" className="col-span-full" autoComplete="off" /> : null}
            </div>
          )}
        </div>
      ) : null}

      {driverPart > 0 && kind?.law && !freelancer ? (
        <p className="flex items-start gap-3 rounded-2xl bg-warn-soft px-4 py-3.5 text-[14.5px] leading-relaxed text-warn"><ScalesIcon size={23} weight="duotone" className="mt-0.5 shrink-0" />{type === "TRANSFER_OUT" ? w.lawOut : w.law}</p>
      ) : null}

      {driverPart > 0 ? (
        <div className="grid gap-4 rounded-[22px] bg-raised p-5 [&_.input]:bg-surface">
          <Choice name="plan" label={fill(w.planAsk, { amount: sar(driverPart / 100, locale) })} columns={2} value={plan} onChange={setPlan} options={PLANS.map((p) => ({ value: p, label: w.plans[p], hint: w.planHints[p], icon: PLAN_ICON[p] }))} />
          {parts.length ? (
            <>
              <div className="grid grid-cols-2 gap-3">
                {plan === "MONTHS" ? <SelectField label={w.howMany} name="months" value={String(months)} onChange={(e) => setMonths(Number(e.target.value))} options={[2, 3, 4, 5, 6, 8, 10, 12, 18, 24].map((n) => ({ value: String(n), label: plural(w.monthsN, n, locale) }))} /> : null}
                <SelectField label={w.firstMonth} name="firstPeriod" value={first} onChange={(e) => setFirst(e.target.value)} options={[-1, 0, 1, 2, 3, 4, 5, 6].map((n) => addMonths(today.slice(0, 7), n)).map((p) => ({ value: p, label: fmtPeriod(p, locale) }))} />
              </div>
              {parts.length > 1 ? (
                <ol aria-hidden className="flex items-end gap-1">
                  {parts.map((c, i) => (
                    <li key={i} className="min-w-0 flex-1">
                      <span className="block rounded-md bg-c-salaries" style={{ height: 10 + 26 * (c / parts[0]) }} />
                      {parts.length <= 12 ? <span className="mt-1 block truncate text-center text-[11.5px] text-ink-3">{fmtPeriod(addMonths(first, i), locale, false).slice(0, locale === "ar" ? 12 : 3)}</span> : null}
                    </li>
                  ))}
                </ol>
              ) : null}
              <p className="font-[600]">{line}<span className="block text-[13.5px] font-normal text-ink-2">{w.planNote}</span></p>
            </>
          ) : null}
        </div>
      ) : null}

      <Choice
        name="from" label={w.paidFrom} value={from} onChange={setFrom}
        options={[{ value: "BANK_TRANSFER", label: w.paidFroms.BANK_TRANSFER, icon: BankIcon }, { value: "CASH", label: w.paidFroms.CASH, icon: MoneyIcon }, ...(canHold ? [{ value: "BOX" as const, label: w.paidFroms.BOX, icon: VaultIcon, hint: o?.left !== null && o?.left !== undefined ? fill(w.boxLeft, { amount: sar(o.left, locale) }) : undefined }] : [])]}
      />

      <div className="grid grid-cols-3 gap-3 max-sm:grid-cols-1">
        <Field label={t.common.date}><input type="date" name="date" defaultValue={today} max={today} className="input" /></Field>
        {covers ? (
          <>
            <TextField label={`${w.covers}: ${w.from}`} name="coversFrom" type="date" value={begins} onChange={(e) => setStart(e.target.value)} />
            <TextField key={ends} label={`${w.covers}: ${w.to}`} name="coversTo" type="date" defaultValue={ends} />
          </>
        ) : null}
      </div>
      {type === "IQAMA" ? <Check name="updateIqama" label={w.updateIqama} defaultChecked /> : null}

      <details className="group rounded-[18px] bg-raised">
        <summary className="flex min-h-12 items-center justify-between rounded-[18px] px-4 font-[560] text-ink-2">{w.more}<CaretDownIcon size={16} weight="bold" className="transition-transform group-open:rotate-180" /></summary>
        <div className="grid gap-4 px-4 pt-1 pb-4 [&_.input]:bg-surface">
          <TextField label={w.reference} name="reference" hint={w.referenceHint} ltr autoComplete="off" />
          <div className="grid grid-cols-2 gap-3">
            <FileField name="receipt" label={w.receipt} text={t.common.addPhoto} />
            <FileField name="agreement" label={w.agreement} text={t.common.addPhoto} />
          </div>
          <NoteField label={w.note} name="note" />
        </div>
      </details>
    </SheetForm>
  );
}

function endOf(from: string, months: number) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(from)) return "";
  const [y, m, d] = from.split("-").map(Number);
  const last = new Date(Date.UTC(y, m - 1 + months + 1, 0)).getUTCDate();
  return new Date(Date.UTC(y, m - 1 + months, Math.min(d, last)) - (d > last ? 0 : 86_400_000)).toISOString().slice(0, 10);
}

/** A banknote with a cut line: one side is the company's part, the other the driver's. The scissors can be moved. */
export function Note({ company, driver, other, onCut, still }: { company: number; driver: number; other: number; onCut?: (companyCents: number) => void; still?: boolean }) {
  const { t } = useI18n();
  const w = t.costs;
  const total = company + driver + other || 1;
  const step = total >= 100_000 ? 5_000 : total >= 20_000 ? 1_000 : 100;
  const side = (c: number, label: string, I: Icon, background: string) => c > 0 ? (
    <div className="relative grid min-w-0 content-center overflow-hidden px-4 text-white transition-[width] duration-200" style={{ width: `${(c / total) * 100}%`, background }}>
      <span className="flex items-center gap-1.5 text-[13px] font-[580] whitespace-nowrap opacity-90"><I size={17} weight="fill" className="shrink-0" />{label}</span>
      <Money value={c / 100} className="text-[19px] font-[700] whitespace-nowrap" />
    </div>
  ) : null;
  return (
    <div className="relative">
      <div className={`flex overflow-hidden rounded-[18px] shadow-[inset_0_0_0_1px_rgb(0_0_0/0.08)] ${still ? "h-[66px]" : "h-[84px]"}`}>
        {side(company, w.company, BuildingsIcon, "var(--brand)")}
        {side(driver, w.driver, UserIcon, "light-dark(#c9500f, #b9480c)")}
        {side(other, w.other, UsersThreeIcon, "light-dark(#007a63, #00705b)")}
      </div>
      {onCut ? (
        <>
          <span aria-hidden className="pointer-events-none absolute inset-y-[-7px] w-0 border-s-[2.5px] border-dashed border-surface" style={{ insetInlineStart: `calc(${(company / total) * 100}% - 1px)` }}>
            <span className="absolute -top-2.5 -start-[17px] grid size-8 place-items-center rounded-full bg-ink text-surface shadow-float"><ScissorsIcon size={17} weight="fill" className="rotate-90" /></span>
          </span>
          <input type="range" aria-label={w.split} min={0} max={total} step={step} value={company} onChange={(e) => onCut(Math.min(total, Number(e.target.value)))} className="absolute inset-0 size-full cursor-ew-resize opacity-0" />
        </>
      ) : null}
    </div>
  );
}
