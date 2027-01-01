"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { checkCarAction, giveCarAction, takeCarAction } from "@/actions/cars";
import { CLEAN, newMarks, PART_STATES, PURPOSES, type ItemState, type LastState, type Mark } from "@/lib/cars/marks";
import { dayInRiyadh } from "@/lib/dates";
import { fill, fmtNumber, plural } from "@/lib/format";
import { mergeAll, wordOf } from "@/lib/lists";
import { CarPicture } from "../car-picture";
import { DamageBoard } from "../cars/board";
import { FuelGauge, SignPad } from "../cars/pads";
import { Shots } from "../cars/shots";
import { ActionForm, Check, Choice, Field, NoteField, Submit, TextField, type Action } from "../form";
import { useI18n } from "../i18n";
import { CameraIcon, CheckIcon, SealCheckIcon, WarningIcon, WarningOctagonIcon } from "../icons";
import { PhotosField } from "../photos";
import { Picker } from "../picker";
import { Plate } from "../plate";
import { Sheet } from "../sheet";
import { carItem, driverItem } from "./items";
import { useOptions } from "./options";

type Step = "who" | "photos" | "look" | "items" | "finish";
type Condition = "GOOD" | "MINOR" | "DAMAGED";
type State = LastState & { given: { items: ItemState[]; km: number | null; marks: Mark[] } | null };

/** How the car was the last time. */
function useCarState(id: string | undefined) {
  const [s, setS] = useState<{ id: string; state: State } | null>(null);
  useEffect(() => {
    if (!id) return;
    let alive = true;
    fetch(`/api/car/${id}`, { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).then((state) => { if (alive && state) setS({ id, state }); }).catch(() => {});
    return () => { alive = false; };
  }, [id]);
  return s && s.id === id ? s.state : null;
}

const whole = (s: string) => Number.parseInt(s.replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d))).replace(/\D/g, ""), 10) || 0;

function Handover({ kind, open, onClose, title, action, submit, vehicleId, who, finish, onNew }: {
  kind: "give" | "check" | "take"; open: boolean; onClose: () => void; title: string; action: Action; submit: string; vehicleId?: string; who?: React.ReactNode; finish?: (fresh: Mark[]) => React.ReactNode; onNew?: string;
}) {
  const { t, locale } = useI18n();
  const w = t.hand;
  const o = useOptions();
  const lists = useMemo(() => o?.lists ?? mergeAll([]), [o]);
  const car = o?.cars.find((x) => x.id === vehicleId);
  const state = useCarState(vehicleId);
  const steps: Step[] = kind === "give" ? ["who", "photos", "look", "items", "finish"] : ["photos", "look", "items", "finish"];
  const [step, setStep] = useState<Step>(steps[0]);
  const [marksNow, setMarks] = useState<Mark[] | null>(null);
  const [parts, setParts] = useState<Record<string, (typeof PART_STATES)[number]>>({});
  const [overall, setOverall] = useState<Condition | null>(null);
  const [km, setKm] = useState("");
  const [fuel, setFuel] = useState<number | null>(null);
  const [clean, setClean] = useState<string>("");
  const [photos, setPhotos] = useState(0);
  const [items, setItems] = useState<Record<string, boolean>>({});
  const i = steps.indexOf(step);
  const path = usePathname();
  const router = useRouter();
  const today = dayInRiyadh();

  const before = state?.marks ?? [];
  const marks = marksNow ?? before;
  const since = kind === "give" ? before : (state?.given?.marks ?? before);
  const fresh = newMarks(since, marks);
  // Only a first guess. A person can always say it differently.
  const guess: Condition = Object.values(parts).includes("DAMAGED") || fresh.some((m) => m.size === "L" || m.kind === "BROKEN" || m.kind === "MISSING") ? "DAMAGED" : marks.length || Object.values(parts).includes("MINOR") ? "MINOR" : "GOOD";
  const condition = overall ?? guess;
  const lower = Boolean(state?.km && whole(km) && whole(km) < state.km);
  const places = lists.PHOTO.filter((p) => p.on);
  const went = state?.given?.items.filter((x) => x.ok) ?? [];
  const allItems = kind === "give" || !went.length ? lists.ITEM.filter((x) => x.on) : lists.ITEM.filter((x) => went.some((g) => g.key === x.key));
  const has = (k: string) => items[k] ?? (kind === "give" ? ["KEY", "REG"].includes(k) : true);
  const missing = kind === "take" ? allItems.filter((x) => !has(x.key)) : [];
  const show = (s: Step) => (step === s ? "grid gap-6" : "hidden");

  return (
    <Sheet open={open} onClose={onClose} title={title} wide>
      <nav aria-label={title} className="mx-7 mb-4 flex shrink-0 gap-1.5 overflow-x-auto [scrollbar-width:none] max-sm:mx-5">
        {steps.map((s, k) => (
          <button key={s} type="button" aria-current={s === step ? "step" : undefined} onClick={() => setStep(s)} className="min-w-[92px] flex-1 pt-1 text-start">
            <span aria-hidden className={`block h-1.5 rounded-full ${k < i ? "bg-good-mark" : s === step ? "bg-brand" : "bg-sunken"}`} />
            <span className={`mt-1.5 block truncate text-sm ${s === step ? "font-medium" : "text-ink-2"}`}>{w.steps[s]}</span>
          </button>
        ))}
      </nav>
      <ActionForm
        action={action} onDone={() => { onClose(); if (path === "/cars" && vehicleId) router.replace(`/cars?car=${vehicleId}`, { scroll: false }); }} className="flex min-h-0 flex-1 flex-col"
        footer={
          <div className="flex shrink-0 items-center gap-3 border-t border-line px-7 pt-4 pb-6 max-sm:px-5 max-sm:pb-[max(20px,env(safe-area-inset-bottom))]">
            {i > 0 ? <button type="button" className="btn btn-plain btn-lg" onClick={() => setStep(steps[i - 1])}>{w.back}</button> : null}
            {i < steps.length - 1 ? <button key="next" type="button" className="btn btn-primary btn-lg min-w-0 flex-1" onClick={() => setStep(steps[i + 1])}><span className="truncate">{fill(w.next, { step: w.steps[steps[i + 1]] })}</span></button>
              : <Submit key="save" className="btn-primary btn-lg min-w-0 flex-1 whitespace-normal">{submit}</Submit>}
          </div>
        }
      >
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-7 pt-1 pb-7 max-sm:px-5">
          {who ? <div className={show("who")}>{who}</div> : null}

          <div className={show("photos")}>
            <p className="text-ink-2">{w.photosText}</p>
            <Shots places={places} body={car?.body ?? "SEDAN"} color={car?.color ?? null} before={new Map((state?.photos ?? []).flatMap((p) => (p.slot ? [[p.slot, p.id] as const] : [])))} onCount={setPhotos} />
            <PhotosField name="photos" label={w.more} max={12} />
          </div>

          <div className={show("look")}>
            <DamageBoard body={car?.body ?? "SEDAN"} color={car?.color ?? null} marks={marks} before={since} onChange={setMarks} />
            <fieldset>
              <legend className="mb-2 flex w-full items-center justify-between"><span className="head text-lg">{w.parts}</span></legend>
              <button type="button" className="btn btn-plain btn-sm mb-2" onClick={() => setParts(Object.fromEntries(lists.PART.filter((p) => p.on).map((p) => [p.key, "GOOD" as const])))}><CheckIcon size={16} weight="bold" />{w.allGood}</button>
              <ul className="grid gap-x-8 sm:grid-cols-2">
                {lists.PART.filter((p) => p.on).map((p) => (
                  <li key={p.key} className="flex items-center justify-between gap-3 border-b border-line py-2">
                    <span className="min-w-0 leading-tight font-medium">{wordOf(p, locale)}</span>
                    <input type="hidden" name={`part:${p.key}`} value={parts[p.key] ?? ""} />
                    <span role="group" aria-label={wordOf(p, locale)} className="flex shrink-0 rounded-md bg-raised p-1">
                      {PART_STATES.map((x) => <button key={x} type="button" aria-pressed={parts[p.key] === x} onClick={() => setParts((v) => ({ ...v, [p.key]: x }))} className={`min-h-8 rounded-md px-2.5 text-sm font-medium ${parts[p.key] === x ? (x === "GOOD" ? "bg-good-mark text-white" : x === "MINOR" ? "bg-warn-mark text-white" : "bg-bad-mark text-white") : "text-ink-2 hover:text-ink"}`}>{w.partStates[x]}</button>)}
                    </span>
                  </li>
                ))}
              </ul>
            </fieldset>
            <Choice<Condition>
              name="condition" label={w.overall} value={condition} onChange={setOverall}
              options={[{ value: "GOOD", label: t.labels.condition.GOOD, icon: SealCheckIcon, tone: "good" }, { value: "MINOR", label: t.labels.condition.MINOR, icon: WarningIcon, tone: "warn" }, { value: "DAMAGED", label: t.labels.condition.DAMAGED, icon: WarningOctagonIcon, tone: "bad" }]}
            />
            <NoteField label={w.note} name="note" placeholder={t.cars.notePlaceholder} />
          </div>

          <div className={show("items")}>
            <div className="grid gap-6 rounded-lg bg-raised p-5 sm:grid-cols-2 [&_.input]:bg-surface">
              <div className="grid content-start gap-3">
                <TextField label={w.km} name="km" inputMode="numeric" ltr value={km} onChange={(e) => setKm(e.target.value)} hint={state?.km ? fill(w.kmLast, { n: fmtNumber(state.km) }) : undefined} className="[&_.input]:min-h-[58px] [&_.input]:text-xl [&_.input]:font-semibold" />
                {lower ? <div className="rounded-lg bg-warn-soft px-4 py-2.5 text-warn"><p className="font-medium">{fill(w.kmLower, { n: fmtNumber(state!.km!) })}</p><Check name="kmOk" label={w.kmOk} /></div> : null}
              </div>
              <FuelGauge value={fuel} onChange={setFuel} />
              <input type="hidden" name="fuel" value={fuel ?? ""} />
            </div>
            <Choice name="clean" label={w.clean} value={clean} onChange={setClean} options={CLEAN.map((x) => ({ value: x as string, label: w.cleans[x] }))} />
            <fieldset>
              <legend className="mb-1 flex w-full items-center justify-between gap-3"><span className="head text-lg">{kind === "give" ? w.items : w.itemsBack}</span></legend>
              <button type="button" className="link mb-2 text-sm" onClick={() => setItems(Object.fromEntries(allItems.map((x) => [x.key, true])))}>{w.itemsAll}</button>
              <div className="grid gap-x-8 gap-y-1 sm:grid-cols-2">
                {allItems.map((x) => <div key={x.key}><input type="hidden" name="itemAsked" value={x.key} /><Check name="item" value={x.key} label={wordOf(x, locale)} checked={has(x.key)} onChange={(v) => setItems((y) => ({ ...y, [x.key]: v }))} /></div>)}
              </div>
              {missing.length ? <p className="mt-3 rounded-lg bg-bad-soft px-4 py-3 font-medium text-bad">{fill(w.missing, { what: missing.map((x) => wordOf(x, locale)).join(", ") })}</p> : null}
            </fieldset>
            {kind === "give" ? null : (
              <div className="grid grid-cols-2 gap-3">
                <Field label={t.cars.when}><input type="date" name="date" defaultValue={today} max={today} className="input" /></Field>
                <Place places={lists.PLACE.filter((p) => p.on).map((p) => wordOf(p, locale))} />
              </div>
            )}
          </div>

          <div className={show("finish")}>
            <dl className="flex flex-wrap items-center gap-2.5">
              <Tag icon={CameraIcon} on={photos > 0}>{plural(w.sumPhotos, photos, locale)}</Tag>
              <Tag icon={fresh.length ? WarningIcon : CheckIcon} on={!fresh.length} bad={fresh.length > 0}>{fresh.length ? plural(w.sumNew, fresh.length, locale) : w.sumNoNew}</Tag>
              {whole(km) ? <Tag on={!lower}>{fill(t.cars.kmValue, { n: fmtNumber(whole(km)) })}</Tag> : null}
              {fuel !== null ? <Tag on>{w.fuel}: {fill(w.fuelOf, { n: fuel })}</Tag> : null}
            </dl>
            {finish?.(fresh)}
            <div className="grid gap-4 sm:grid-cols-2"><SignPad name="driverSign" label={w.signDriver} /><SignPad name="staffSign" label={w.signStaff} /></div>
            <p className="text-sm text-ink-3">{w.signLater}{onNew ? ` ${onNew}` : ""}</p>
          </div>
        </div>
      </ActionForm>
    </Sheet>
  );
}

const Tag = ({ icon: I, on, bad, children }: { icon?: typeof CheckIcon; on?: boolean; bad?: boolean; children: React.ReactNode }) => <span className={`chip min-h-9 px-3.5 text-sm ${bad ? "chip-bad" : on ? "chip-good" : "chip-warn"}`}>{I ? <I size={16} weight="bold" /> : null}{children}</span>;

function Place({ places }: { places: string[] }) {
  const { t } = useI18n();
  return <><TextField label={t.hand.place} name="place" list="places" autoComplete="off" /><datalist id="places">{places.map((p) => <option key={p} value={p} />)}</datalist></>;
}

export function GiveCarSheet({ open, onClose, vehicleId, driverId }: { open: boolean; onClose: () => void; vehicleId?: string; driverId?: string }) {
  const { t, locale } = useI18n();
  const w = t.hand;
  const o = useOptions();
  const [car, setCar] = useState(vehicleId ?? "");
  const [driver, setDriver] = useState(driverId ?? "");
  const [purpose, setPurpose] = useState("WORK");
  const v = o?.cars.find((x) => x.id === car);
  const d = o?.drivers.find((x) => x.id === driver);
  const name = d ? (locale === "ar" && d.nameAr ? d.nameAr : d.name) : "";
  const today = dayInRiyadh();
  return (
    <Handover
      kind="give" open={open} onClose={onClose} action={giveCarAction} vehicleId={car || undefined}
      title={v ? fill(t.cars.giveTitle, { plate: v.plate }) : t.shell.actions.giveCar} submit={name ? fill(t.cars.giveSubmit, { name }) : t.cars.giveSubmitEmpty}
      who={
        <>
          {vehicleId && v ? (
            <div className="row justify-between rounded-lg bg-raised px-5 py-4"><input type="hidden" name="vehicleId" value={car} /><CarPicture id={`give${v.id}`} body={v.body} color={v.color} width={168} /><Plate plate={v.plate} width={124} /></div>
          ) : (
            <Picker name="vehicleId" label={t.cars.whichCar} placeholder={t.cash.form.searchCar} value={car} onChange={setCar} items={o ? [...o.cars].sort((a, b) => Number(b.status === "AVAILABLE") - Number(a.status === "AVAILABLE")).map((x) => carItem(x, t, x.driver ? `${t.labels.carStatus.ASSIGNED}: ${x.driver.name}` : undefined)) : null} />
          )}
          <Picker name="driverId" label={t.cars.whichDriver} placeholder={t.cash.form.searchDriver} value={driver} onChange={setDriver} items={o ? o.drivers.map((x) => ({ ...driverItem(x, locale, t, x.car ? `${t.labels.carStatus.ASSIGNED}: ${x.car}` : undefined), end: undefined })) : null} />
          <Choice name="purpose" label={w.purpose} value={purpose} onChange={setPurpose} columns={4} options={PURPOSES.map((x) => ({ value: x as string, label: w.purposes[x] }))} />
          <div className="grid grid-cols-2 gap-x-3 gap-y-4 sm:grid-cols-3">
            <Field label={t.cars.when}><input type="date" name="date" defaultValue={today} max={today} className="input" /></Field>
            <Place places={(o?.lists.PLACE ?? []).filter((p) => p.on).map((p) => wordOf(p, locale))} />
            <TextField label={w.returnBy} name="returnBy" type="date" optional />
            <TextField key={v?.rent ?? 0} label={t.cars.rent} name="rent" inputMode="decimal" ltr optional defaultValue={v?.rent ?? ""} />
            <TextField label={w.kmPerDay} name="kmPerDay" inputMode="numeric" ltr optional />
          </div>
        </>
      }
    />
  );
}

type Has = { open: boolean; onClose: () => void; assignmentId: string; vehicleId: string; plate: string };

export function CheckCarSheet({ open, onClose, assignmentId, vehicleId, plate }: Has) {
  const { t } = useI18n();
  return <Handover kind="check" open={open} onClose={onClose} title={fill(t.cars.checkTitle, { plate })} action={checkCarAction} submit={t.cars.checkSubmit} vehicleId={vehicleId} finish={() => <><input type="hidden" name="assignmentId" value={assignmentId} /><input type="hidden" name="plate" value={plate} /></>} />;
}

export function TakeCarSheet({ open, onClose, assignmentId, vehicleId, plate, driver, canCharge }: Has & { driver: string; canCharge: boolean }) {
  const { t, locale } = useI18n();
  const [charge, setCharge] = useState(false);
  return (
    <Handover
      kind="take" open={open} onClose={onClose} title={fill(t.cars.takeTitle, { plate, name: driver })} action={takeCarAction} submit={t.cars.takeSubmit} vehicleId={vehicleId}
      finish={(fresh) => (
        <div className="grid gap-2 rounded-lg bg-raised px-5 py-4">
          <input type="hidden" name="assignmentId" value={assignmentId} /><input type="hidden" name="plate" value={plate} />
          {fresh.length ? <p className="font-medium text-bad">{plural(t.hand.damageNew, fresh.length, locale)}</p> : null}
          <Check name="toWorkshop" label={t.cars.toWorkshop} />
          {canCharge ? <Check name="charge" label={t.cars.chargeAsk} checked={charge} onChange={setCharge} /> : null}
          {charge ? <TextField label={t.cars.chargeHow} name="chargeAmount" inputMode="decimal" ltr className="max-w-[260px] pb-1 [&_.input]:bg-surface" /> : null}
        </div>
      )}
    />
  );
}
