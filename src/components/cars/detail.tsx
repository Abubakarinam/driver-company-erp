"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { setCarStatusAction } from "@/actions/cars";
import type { CarFile } from "@/lib/cars/view";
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
import { CONDITION_TONE, ConditionCard, PhotoStack } from "./condition";

const TONE: Record<CarFile["status"], Tone> = { AVAILABLE: "good", ASSIGNED: "brand", IN_WORKSHOP: "warn", OUT_OF_SERVICE: "bad", SOLD: "plain" };

type Open = { kind: "edit" | "cost" | "registration" | "insurance"; on: boolean; n: number };

/** One car: who has it, how it looked when it was given, how it looks now, and who had it before. */
export function CarDetail({ car }: { car: CarFile }) {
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
  const color = car.color ? (t.labels.paint[car.color as keyof typeof t.labels.paint] ?? car.color) : null;

  return (
    <div className={`grid min-w-0 grid-cols-1 content-start gap-5 ${busy ? "opacity-60" : ""}`}>
      <Link href="/cars" className="btn btn-quiet btn-sm -ms-2 w-fit lg:hidden"><CaretLeftIcon size={18} weight="bold" className="rtl:rotate-180" />{c.title}</Link>
      <section className="card overflow-hidden">
        <div className="relative flex flex-wrap items-end gap-x-8 gap-y-4 bg-brand-soft px-7 pt-6 pb-5 max-sm:px-5">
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
              <CarButtons plate={car.plate} driver={now.driver.name} assignmentId={now.id} />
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
                <PhotoStack photos={[...(x.given?.photos ?? []), ...(x.returned?.photos ?? [])]} title={`${car.plate}: ${nameOf(x.driver)}`} />
              </li>
            ))}
          </ul>
        ) : <p className="text-ink-2">{c.beforeNone}</p>}
      </section>

      <div className={`grid gap-5 ${car.costs ? "md:grid-cols-2" : ""}`}>
        <section className="card p-6 max-sm:p-5">
          <h2 className="head mb-1.5 text-[19px]">{c.papers}</h2>
          <ul className="divide-y divide-line">
            {(["registration", "insurance"] as const).map((k) => {
              const x = car[k];
              return (
                <li key={k} className="flex items-center gap-3 py-3">
                  <span className="min-w-0 flex-1 leading-snug"><span className="block font-[590]">{c[k]}</span><span className="block text-[14px] text-ink-2">{x.expires ? fmtDate(x.expires, locale) : t.docs.noExpiry}</span></span>
                  {x.expires ? <Chip tone={STATE_TONE[x.state]}>{x.daysLeft! < 0 ? t.docs.expired : x.state === "soon" ? plural(t.common.daysLeft, x.daysLeft!, locale) : t.docs.valid}</Chip> : null}
                  {edit ? <button type="button" aria-label={fill(t.docs.renewTitle, { name: c[k] })} title={t.docs.renew} className="btn btn-quiet btn-icon btn-sm" onClick={() => show(k)}><ArrowsClockwiseIcon size={18} weight="bold" /></button> : null}
                </li>
              );
            })}
          </ul>
        </section>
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
          {open.kind === "edit" ? <CarSheet {...p} car={car.values} /> : open.kind === "cost" ? <CarCostSheet {...p} vehicleId={car.id} driverId={now?.driver.id} /> : <CarPaperSheet {...p} vehicleId={car.id} plate={car.plate} paper={open.kind} />}
        </div>
      ) : null}
    </div>
  );
}
