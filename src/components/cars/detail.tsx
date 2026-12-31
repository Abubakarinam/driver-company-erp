"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { setCarStatusAction } from "@/actions/cars";
import type { CarFile } from "@/lib/cars/view";
import type { CarTime } from "@/lib/drivers/view";
import type { CarPaperKey } from "@/lib/papers";
import { paperName } from "@/lib/paper-words";
import { wordOf, type Entry } from "@/lib/lists";
import { dayInRiyadh } from "@/lib/dates";
import { fill, fmtDate, fmtNumber, plural, sar } from "@/lib/format";
import { Avatar } from "../avatar";
import { CarPicture } from "../car-picture";
import { useI18n } from "../i18n";
import { ArrowsClockwiseIcon, CaretLeftIcon, CheckCircleIcon, DotsThreeIcon, HandshakeIcon, PaperclipIcon, PencilSimpleIcon, PlusIcon, PrinterIcon, StorefrontIcon, WhatsappLogoIcon, WrenchIcon } from "../icons";
import { Menu, MenuItem, MenuLine } from "../menu";
import { Plate } from "../plate";
import { CarCostSheet, CarSheet } from "../quick/car-sheets";
import { CarPaperSheet } from "../quick/doc-sheets";
import { useQuick } from "../quick/provider";
import { Money } from "../riyal";
import { useToast } from "../toast";
import { Chip, STATE_TONE, type Tone } from "../ui";
import { useViewer } from "../viewer";
import { CarButtons } from "./buttons";
import { CompareButton } from "./compare";
import { Incidents, IncidentSheet, ServiceSheet } from "./incidents";
import { CONDITION_TONE, ConditionCard, PhotoStack } from "./condition";

const TONE: Record<CarFile["status"], Tone> = { AVAILABLE: "good", ASSIGNED: "brand", IN_WORKSHOP: "warn", OUT_OF_SERVICE: "bad", SOLD: "plain" };

type Open = { kind: "edit" | "cost" | "incident" | "service" | CarPaperKey; on: boolean; n: number };

/** How far away the next service is. */
function Service({ s, km }: { s: CarFile["service"]; km: number | null }) {
  const { t, locale } = useI18n();
  const m = t.carMore;
  const left = s.at && km ? s.at - km : null;
  const part = left !== null && s.every ? Math.min(1, Math.max(0, 1 - left / s.every)) : null;
  return (
    <div className="mt-4">
      {part !== null ? <div className="h-3 overflow-hidden rounded-full bg-sunken" role="img" aria-label={m.service}><div className={`h-full rounded-full ${part >= 1 ? "bg-bad-mark" : part > 0.85 ? "bg-warn-mark" : "bg-brand"}`} style={{ width: `${Math.max(4, part * 100)}%` }} /></div> : null}
      <p className={`mt-2 ${s.late ? "font-[620] text-bad" : "text-ink-2"}`}>{left !== null ? fill(left > 0 ? m.serviceLeft : m.serviceLate, { n: fmtNumber(Math.abs(left)) }) : s.date ? null : m.serviceNone}{s.date ? <span className="block">{fill(m.serviceOn, { date: fmtDate(s.date, locale) })}</span> : null}</p>
    </div>
  );
}

/** What was agreed when the car was given: what for, until when and how many kilometres. */
export function Terms({ c }: { c: Pick<CarTime, "purpose" | "returnBy" | "kmPerDay"> }) {
  const { t, locale } = useI18n();
  const w = t.hand;
  const late = c.returnBy ? Math.round((Date.parse(dayInRiyadh()) - Date.parse(c.returnBy)) / 86_400_000) : 0;
  return (
    <>
      {c.purpose && c.purpose !== "WORK" ? <Chip tone="brand">{w.purposes[c.purpose as "TRIAL"]}</Chip> : null}
      {c.returnBy ? <Chip tone={late > 0 ? "bad" : "plain"}>{late > 0 ? plural(w.overdue, late, locale) : fill(w.backOn, { date: fmtDate(c.returnBy, locale) })}</Chip> : null}
      {c.kmPerDay ? <Chip>{w.kmPerDay}: <span className="num">{fmtNumber(c.kmPerDay)}</span></Chip> : null}
    </>
  );
}

/** One car: who has it, how it looked when it was given, how it looks now, and who had it before. */
export function CarDetail({ car, own = [] }: { car: CarFile; own?: Entry[] }) {
  const { t, locale } = useI18n();
  const { can } = useQuick();
  const viewer = useViewer();
  const toast = useToast();
  const [busy, start] = useTransition();
  const [open, setOpen] = useState<Open | null>(null);
  const [all, setAll] = useState(false);
  const c = t.cars;
  const edit = can("cars.edit");
  const show = (kind: Open["kind"]) => setOpen((x) => ({ kind, on: true, n: (x?.n ?? 0) + 1 }));
  const p = { open: Boolean(open?.on), onClose: () => setOpen((x) => (x ? { ...x, on: false } : x)) };
  const set = (status: CarFile["status"]) => start(async () => {
    const r = await setCarStatusAction(car.id, status);
    toast(r.ok ? (r.message ?? "") : r.error, !r.ok);
  });
  const nameOf = (d: { name: string; nameAr: string | null }) => (locale === "ar" && d.nameAr ? d.nameAr : d.name);
  const now = car.now;
  const last = car.before[0] ?? null;
  const latest = now?.checks.at(-1) ?? null;
  const drove = now?.given?.km && latest?.km && latest.km > now.given.km ? latest.km - now.given.km : null;
  const m = t.carMore;
  const v = car.values;
  const facts = ([
    [m.ownership, [m.owners[v.ownership], v.rentedFrom].filter(Boolean).join(": ")], [m.rentPerMonth, v.rentPerMonth ? sar(v.rentPerMonth, locale) : null], [m.rentEnds, v.rentEnds ? fmtDate(v.rentEnds, locale) : null],
    [m.boughtOn, v.boughtOn ? fmtDate(v.boughtOn, locale) : null], [m.boughtFor, v.boughtFor ? sar(v.boughtFor, locale) : null], [c.fields.dailyRent, v.dailyRent ? sar(v.dailyRent, locale) : null],
    [c.fields.year, v.year], [m.fuel, v.fuelType ? m.fuels[v.fuelType as "DIESEL"] : null], [m.gearbox, v.gearbox ? m.gears[v.gearbox as "AUTO"] : null], [c.fields.chassis, v.chassis], [c.fields.serial, v.serial],
    [c.fields.insuranceCompany, v.insuranceCompany], [c.fields.insurancePolicy, v.insurancePolicy], [m.tracker, v.tracker], [m.keys, v.keys], [m.parked, v.parked], ...own.map((x) => [wordOf(x, locale), v.extra[x.key]]),
  ] as [string, React.ReactNode][]).filter(([, x]) => x !== null && x !== undefined && x !== "");
  const color = car.color ? (t.labels.paint[car.color as keyof typeof t.labels.paint] ?? car.color) : null;

  return (
    <div className={`grid min-w-0 grid-cols-1 content-start gap-5 ${busy ? "opacity-60" : ""}`}>
      <Link href="/cars" className="btn btn-quiet btn-sm -ms-2 w-fit lg:hidden"><CaretLeftIcon size={18} weight="bold" className="rtl:rotate-180" />{c.title}</Link>
      <section className="card overflow-hidden">
        <div className="relative flex flex-wrap items-end gap-x-8 gap-y-4 bg-brand-soft px-7 pt-6 pb-5 max-sm:px-5">
          {car.photoId ? (
            <button type="button" aria-label={t.carMore.photo} onClick={() => viewer.open([{ id: car.photoId!, title: car.plate }])} className="absolute end-5 bottom-4 h-[68px] w-[92px] overflow-hidden rounded-2xl shadow-[0_0_0_3px_var(--surface)] max-sm:hidden">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={`/files/${car.photoId}?w=240`} alt="" className="size-full object-cover" />
            </button>
          ) : null}
          <CarPicture id="detail" body={car.body} color={car.color} width={car.body === "MOTORCYCLE" ? 170 : 268} className="max-sm:w-[210px]" />
          <div className="min-w-[180px] flex-1 pb-1">
            <Plate plate={car.plate} registrationType={car.registrationType} width={140} />
            <p className="mt-2.5 font-[600]">{[car.title, color].filter(Boolean).join(" · ") || c.fields.plate}</p>
            <p className="text-[14px] text-ink-2">{locale === "ar" && car.company.nameAr ? car.company.nameAr : car.company.nameEn}</p>
          </div>
          <div className="absolute end-5 top-5 flex items-center gap-2">
            <Chip tone={TONE[car.status]} className="bg-surface">{t.labels.carStatus[car.status]}</Chip>
            {edit ? (
              <Menu label={t.common.more} className="btn btn-icon btn-sm bg-surface" button={<DotsThreeIcon size={22} weight="bold" />}>
                <MenuItem icon={PencilSimpleIcon} onClick={() => show("edit")}>{t.common.edit}</MenuItem>
                {now ? <MenuItem icon={PrinterIcon} href={`/print/handover/${now.id}`} newTab>{t.common.print}</MenuItem> : null}
                {now ? null : (
                  <>
                    <MenuLine />
                    {car.status !== "AVAILABLE" ? <MenuItem icon={CheckCircleIcon} onClick={() => set("AVAILABLE")}>{c.makeFree}</MenuItem> : null}
                    {car.status === "AVAILABLE" ? <MenuItem icon={WrenchIcon} onClick={() => set("IN_WORKSHOP")}>{c.markWorkshop}</MenuItem> : null}
                    {car.status !== "SOLD" ? <MenuItem icon={HandshakeIcon} onClick={() => set("SOLD")}>{c.markSold}</MenuItem> : null}
                  </>
                )}
              </Menu>
            ) : null}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-4 px-7 py-5 max-sm:px-5">
          {now ? (
            <>
              <Avatar name={now.driver.name} photoId={now.driver.photoId} size={58} />
              <div className="min-w-[190px] flex-1 leading-snug">
                <p className="text-[13.5px] text-ink-3">{c.nowWith}</p>
                <Link href={`/drivers/${now.driver.id}`} className="head text-[20px] hover:underline">{nameOf(now.driver)}</Link>
                <p className="text-ink-2">{fill(c.since, { date: fmtDate(now.from, locale) })}, {plural(c.forDays, now.days, locale)}</p>
              </div>
              {now.phone ? <a className="btn btn-plain btn-icon" aria-label={t.drivers.whatsapp} href={`https://wa.me/${now.phone.replace(/\D/g, "")}`} target="_blank" rel="noreferrer"><WhatsappLogoIcon size={22} weight="fill" /></a> : null}
              <CarButtons vehicleId={car.id} plate={car.plate} driver={now.driver.name} assignmentId={now.id} />
            </>
          ) : (
            <>
              <p className="min-w-[190px] flex-1"><span className="head block text-[19px]">{t.labels.carStatus[car.status]}</span><span className="text-ink-2">{last?.to ? fill(c.freeSince, { date: fmtDate(last.to, locale) }) : c.neverGiven}</span></p>
              {car.status === "AVAILABLE" || car.status === "IN_WORKSHOP" ? <CarButtons vehicleId={car.id} /> : null}
            </>
          )}
        </div>
        {now || last ? (
          <div className="grid gap-x-7 gap-y-8 border-t border-line px-7 pt-6 pb-7 md:grid-cols-2 max-sm:px-5">
            <div className="flex flex-wrap items-center gap-2.5 md:col-span-2 empty:hidden">
              {now ? <><CompareButton c={now} className="btn btn-ink" /><Terms c={now} /></> : <CompareButton c={last!} className="btn btn-ink" />}
            </div>
            {now ? (
              <>
                <ConditionCard title={c.whenGiven} c={now.given} plate={car.plate} />
                <div><ConditionCard title={c.nowCondition} c={latest} plate={car.plate} empty={c.noNewPhotos} />{drove ? <p className="text-[14px] text-ink-2">{fill(c.drivenKm, { n: fmtNumber(drove) })}</p> : null}</div>
              </>
            ) : (
              <>
                <ConditionCard title={`${c.whenGiven}: ${nameOf(last!.driver)}`} c={last!.given} plate={car.plate} />
                <ConditionCard title={c.whenReturned} c={last!.returned} plate={car.plate} />
              </>
            )}
          </div>
        ) : null}
      </section>

      <div className="grid items-start gap-5 md:grid-cols-2">
        <div className="grid gap-5">
        <section className="card p-6 max-sm:p-5">
          <div className="mb-3 flex items-center justify-between gap-3"><h2 className="head text-[19px]">{m.service}</h2>{edit ? <button type="button" className="btn btn-plain btn-sm" onClick={() => show("service")}><WrenchIcon size={17} weight="duotone" />{m.serviceDone}</button> : null}</div>
          <p className="text-[30px] leading-none font-[700]">{car.km ? <span className="num">{fill(c.kmValue, { n: fmtNumber(car.km) })}</span> : "–"}</p>
          {car.kmAt ? <p className="mt-1 text-[14px] text-ink-2">{fill(m.odometerAt, { date: fmtDate(car.kmAt, locale) })}</p> : null}
          <Service s={car.service} km={car.km} />
        </section>
        <section className="card p-6 max-sm:p-5">
          <h2 className="head mb-1.5 text-[19px]">{c.papers}</h2>
          <ul className="divide-y divide-line">
            {(["registration", "insurance", "inspection", "permit"] as const).map((k) => {
              const x = car[k];
              const name = paperName(k, t);
              if (!x.expires && (k === "inspection" || k === "permit") && !edit) return null;
              return (
                <li key={k} className="flex items-center gap-3 py-3">
                  <span className="min-w-0 flex-1 leading-snug"><span className="block font-[590]">{name}</span><span className="block text-[14px] text-ink-2">{x.expires ? fmtDate(x.expires, locale) : t.docs.noExpiry}</span></span>
                  {x.expires ? <Chip tone={STATE_TONE[x.state]}>{x.daysLeft! < 0 ? t.docs.expired : x.state === "soon" ? plural(t.common.daysLeft, x.daysLeft!, locale) : t.docs.valid}</Chip> : null}
                  {edit ? <button type="button" aria-label={fill(t.docs.renewTitle, { name })} title={t.docs.renew} className="btn btn-quiet btn-icon btn-sm" onClick={() => show(k)}><ArrowsClockwiseIcon size={18} weight="bold" /></button> : null}
                </li>
              );
            })}
          </ul>
        </section>
        </div>
        <section className="card p-6 max-sm:p-5">
          <h2 className="head mb-1.5 text-[19px]">{m.details}</h2>
          <dl className="divide-y divide-line">
            {facts.map(([label, value]) => <div key={label} className="flex justify-between gap-4 py-2.5 leading-snug"><dt className="text-ink-2">{label}</dt><dd dir="auto" className="min-w-0 text-end font-[590] break-words">{value}</dd></div>)}
          </dl>
        </section>
      </div>

      <section className="card p-6 max-sm:p-5">
        <div className="mb-1.5 flex flex-wrap items-center justify-between gap-3"><h2 className="head text-[19px]">{m.incidents}</h2>{edit ? <button type="button" className="btn btn-plain btn-sm" onClick={() => show("incident")}><PlusIcon size={16} weight="bold" />{m.incidentAdd}</button> : null}</div>
        <Incidents list={car.incidents} by="car" />
      </section>

      <section className="card p-6 max-sm:p-5">
        <h2 className="head mb-1.5 text-[19px]">{c.before}</h2>
        {car.before.length ? (
          <ul className="divide-y divide-line">
            {car.before.map((x) => (
              <li key={x.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3">
                <Avatar name={x.driver.name} photoId={x.driver.photoId} size={44} />
                <span className="min-w-[180px] flex-1 leading-snug">
                  <Link href={`/drivers/${x.driver.id}?tab=car`} className="font-[610] hover:underline">{nameOf(x.driver)}</Link>
                  <span className="block text-[14px] text-ink-2">{fmtDate(x.from, locale)} – {fmtDate(x.to, locale)} · {plural(t.common.days, x.days, locale)}</span>
                </span>
                {x.returned ? <Chip tone={CONDITION_TONE[x.returned.condition]}>{t.labels.condition[x.returned.condition]}</Chip> : null}
                <CompareButton c={x} className="btn btn-quiet btn-sm" />
                <PhotoStack photos={[...(x.given?.photos ?? []), ...(x.returned?.photos ?? [])]} title={`${car.plate}: ${nameOf(x.driver)}`} />
              </li>
            ))}
          </ul>
        ) : <p className="text-ink-2">{c.beforeNone}</p>}
      </section>

      <div className="grid gap-5 empty:hidden">
        {car.costs ? (
          <section className="card p-6 max-sm:p-5">
            <div className="mb-1.5 flex items-center justify-between gap-3">
              <h2 className="head text-[19px]">{c.costs}{car.total ? <span className="ms-2 text-[14px] font-normal text-ink-2">{fill(c.costsTotal, { amount: sar(car.total / 100, locale) })}</span> : null}</h2>
              {can("money.edit") ? <button type="button" aria-label={c.costAdd} title={c.costAdd} className="btn btn-plain btn-icon btn-sm" onClick={() => show("cost")}><PlusIcon size={17} weight="bold" /></button> : null}
            </div>
            {car.costs.length ? (
              <ul className="divide-y divide-line">
                {car.costs.slice(0, all ? undefined : 4).map((e) => (
                  <li key={e.id} className="flex items-center gap-3 py-2.5">
                    <span className="min-w-0 flex-1 leading-snug"><span className="block font-[580]">{t.labels.carCost[e.category as keyof typeof t.labels.carCost]}</span><span className="block truncate text-[14px] text-ink-2">{[fmtDate(e.date, locale, "short"), e.text ?? e.vendor, e.charged && e.driver ? fill(c.costPaidByDriver, { amount: sar(e.charged, locale), name: nameOf(e.driver) }) : null].filter(Boolean).join(" · ")}</span></span>
                    {e.file ? <button type="button" aria-label={t.cash.receipt} className="btn btn-quiet btn-icon btn-sm" onClick={() => viewer.open([{ id: e.file!.id, pdf: e.file!.pdf, title: `${t.cash.receipt}: ${car.plate}` }])}><PaperclipIcon size={18} /></button> : null}
                    <Money value={e.amount} className="font-[620]" />
                  </li>
                ))}
              </ul>
            ) : <p className="text-ink-2">{c.costsEmpty}</p>}
            {car.costs.length > 4 && !all ? <button type="button" className="link mt-2" onClick={() => setAll(true)}>{t.common.seeAll} ({car.costs.length})</button> : null}
          </section>
        ) : null}
      </div>
      {car.notes ? <section className="card flex items-start gap-3 p-6"><StorefrontIcon size={22} weight="duotone" className="shrink-0 text-ink-3" /><p dir="auto" className="whitespace-pre-line">{car.notes}</p></section> : null}

      {open ? (
        <div key={open.n} className="contents">
          {open.kind === "edit" ? <CarSheet {...p} car={car.values} /> : open.kind === "cost" ? <CarCostSheet {...p} vehicleId={car.id} driverId={now?.driver.id} />
            : open.kind === "incident" ? <IncidentSheet {...p} vehicleId={car.id} plate={car.plate} driverId={now?.driver.id} />
            : open.kind === "service" ? <ServiceSheet {...p} vehicleId={car.id} plate={car.plate} km={car.km} every={car.service.every} workshop={car.status === "IN_WORKSHOP"} /> : <CarPaperSheet {...p} vehicleId={car.id} plate={car.plate} paper={open.kind} />}
        </div>
      ) : null}
    </div>
  );
}
