"use client";

import { useState } from "react";
import type { CarTime, ConditionView } from "@/lib/drivers/view";
import { newMarks } from "@/lib/cars/marks";
import { fill, fmtMoment, fmtNumber, plural } from "@/lib/format";
import { BUILT_IN } from "@/lib/lists";
import { useI18n } from "../i18n";
import { ArrowsLeftRightIcon, PrinterIcon, SignatureIcon } from "../icons";
import { Sheet } from "../sheet";
import { Chip } from "../ui";
import { useViewer } from "../viewer";
import { DamageView, MarkList } from "./board";
import { FuelGauge } from "./pads";
import { Guide } from "./shots";

/** Then and now, place by place: photos side by side, the damage drawing, kilometres, fuel and what went along. */
export function CompareButton({ c, className = "btn btn-plain" }: { c: CarTime; className?: string }) {
  const { t } = useI18n();
  const [open, setOpen] = useState({ on: false, n: 0 });
  if (!c.given) return null;
  return (
    <>
      <button type="button" className={className} onClick={() => setOpen((x) => ({ on: true, n: x.n + 1 }))}><ArrowsLeftRightIcon size={19} weight="bold" />{t.hand.compare}</button>
      {open.n ? <Compare key={open.n} c={c} open={open.on} onClose={() => setOpen((x) => ({ ...x, on: false }))} /> : null}
    </>
  );
}

function Compare({ c, open, onClose }: { c: CarTime; open: boolean; onClose: () => void }) {
  const { t, locale } = useI18n();
  const w = t.hand;
  const viewer = useViewer();
  const a = c.given!;
  const b = c.returned ?? c.checks.at(-1) ?? null;
  const last = b ?? a;
  const order = BUILT_IN.PHOTO.map(([k]) => k as string);
  const slots = [...new Set([...a.shots, ...(b?.shots ?? [])].flatMap((s) => (s.slot && !s.slot.startsWith("mark:") ? [s.slot] : [])))].sort((x, y) => (order.indexOf(x) + 99) % 99 - (order.indexOf(y) + 99) % 99);
  const nameOf = (slot: string) => { const s = [...a.shots, ...(b?.shots ?? [])].find((x) => x.slot === slot); return (locale === "ar" ? s?.labelAr : s?.label) ?? slot; };
  const at = (h: ConditionView | null, slot: string) => h?.shots.find((s) => s.slot === slot)?.id ?? null;
  const free = [...a.shots, ...(b?.shots ?? [])].filter((s) => !s.slot);
  const fresh = newMarks(a.marks, last.marks);
  const close = new Map([...a.shots, ...c.checks.flatMap((h) => h.shots), ...(b?.shots ?? [])].flatMap((s) => (s.slot?.startsWith("mark:") ? [[s.slot.slice(5), s.id] as const] : [])));
  const when = b === c.returned && b ? w.returned : w.now;
  const photo = (id: string | null, title: string, slot: string, other: string | null) => id ? (
    <button type="button" onClick={() => viewer.open([{ id, title }, ...(other ? [{ id: other, title: `${nameOf(slot)}` }] : [])])} className="relative aspect-[1.45] overflow-hidden rounded-2xl bg-sunken">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={`/files/${id}?w=480`} alt={title} loading="lazy" className="absolute inset-0 size-full object-cover" />
    </button>
  ) : <div className="grid aspect-[1.45] place-items-center content-center gap-1 rounded-2xl border-2 border-dashed border-line-strong text-[13px] text-ink-3"><Guide slot={slot} body={c.car.body} color={c.car.color} className="h-10 w-20 opacity-50" />{w.noPhoto}</div>;
  const parts = a.parts.filter((p) => { const x = b?.parts.find((y) => y.key === p.key); return p.state !== "GOOD" || (x && x.state !== p.state); });
  const lost = (c.returned?.items ?? []).filter((x) => !x.ok);
  const drove = b?.km && a.km && b.km > a.km ? b.km - a.km : null;
  const perDay = drove ? Math.round(drove / c.days) : null;
  const word = (x: { label: string; labelAr: string }) => (locale === "ar" ? x.labelAr : x.label);
  return (
    <Sheet open={open} onClose={onClose} title={fill(w.compareTitle, { plate: c.car.plate })} wide>
      <div className="grid min-h-0 flex-1 content-start gap-7 overflow-y-auto overscroll-contain px-7 pt-1 pb-8 max-sm:px-5">
        <div className="sticky -top-1 z-10 grid grid-cols-2 gap-3 bg-surface py-2 leading-tight">
          {([[w.then, a], [when, b]] as const).map(([label, h]) => <div key={label}><p className="head text-[17px]">{label}</p><p className="text-[13.5px] text-ink-2">{h ? `${fmtMoment(h.at, locale)}${h.by ? ` · ${h.by}` : ""}` : "–"}</p></div>)}
        </div>
        {slots.length ? (
          <ul className="grid gap-5">
            {slots.map((slot) => <li key={slot}><p className="mb-1.5 font-[600]">{nameOf(slot)}</p><div className="grid grid-cols-2 gap-3">{photo(at(a, slot), `${nameOf(slot)}: ${w.then}`, slot, at(b, slot))}{photo(at(b, slot), `${nameOf(slot)}: ${when}`, slot, at(a, slot))}</div></li>)}
          </ul>
        ) : null}
        {free.length ? <div><p className="mb-1.5 font-[600]">{w.more}</p><div className="grid grid-cols-4 gap-2">{free.map((s, i) => <button key={`${s.id}${i}`} type="button" onClick={() => viewer.open(free.map((x) => ({ id: x.id, title: w.more })), i)} className="relative aspect-[1.3] overflow-hidden rounded-xl bg-sunken">{/* eslint-disable-next-line @next/next/no-img-element */}<img src={`/files/${s.id}?w=240`} alt="" className="absolute inset-0 size-full object-cover" /></button>)}</div></div> : null}
        <section>
          <h3 className="head mb-3 text-[17px]">{w.steps.look} {fresh.length ? <Chip tone="bad" className="ms-1.5">{plural(w.sumNew, fresh.length, locale)}</Chip> : <Chip tone="good" className="ms-1.5">{w.sumNoNew}</Chip>}</h3>
          <DamageView body={c.car.body} color={c.car.color} marks={last.marks} before={a.marks} id={`cmp${c.id}`} />
          <div className="mt-3"><MarkList marks={last.marks} fresh={new Set(fresh.map((m) => m.id))} photos={close} onPhoto={(id) => viewer.open([{ id, title: w.markPhoto }])} /></div>
        </section>
        <section className="grid grid-cols-2 gap-3">
          {([a, b] as const).map((h, i) => h ? (
            <div key={i} className="grid content-start justify-items-start gap-2 rounded-[20px] bg-raised p-4">
              <span className="text-[22px] font-[690]">{h.km ? fill(t.cars.kmValue, { n: fmtNumber(h.km) }) : "–"}</span>
              {h.fuel !== null ? <FuelGauge value={h.fuel} still /> : null}
              <span className="text-[14.5px] text-ink-2">{[h.clean ? w.cleans[h.clean as "CLEAN"] : null, h.place].filter(Boolean).join(" · ")}</span>
              {h.items.length ? <span className="text-[14px]">{h.items.filter((x) => x.ok).map(word).join(", ")}</span> : null}
              {h.note ? <span dir="auto" className="text-[14.5px]">{h.note}</span> : null}
              {h.signs.driver || h.signs.staff ? <span className="flex items-center gap-1.5 text-[13.5px] text-good"><SignatureIcon size={17} weight="bold" />{w.signed}</span> : null}
            </div>
          ) : <div key={i} />)}
        </section>
        {perDay ? <p className="font-[580]">{fill(t.cars.drivenKm, { n: fmtNumber(drove!) })}. <span className={c.kmPerDay && perDay > c.kmPerDay ? "text-bad" : "text-ink-2"}>{c.kmPerDay && perDay > c.kmPerDay ? fill(w.kmOver, { n: fmtNumber(perDay), max: fmtNumber(c.kmPerDay) }) : fill(w.kmUsed, { n: fmtNumber(perDay) })}</span></p> : null}
        {lost.length ? <p className="rounded-2xl bg-bad-soft px-4 py-3 font-[600] text-bad">{fill(w.missing, { what: lost.map(word).join(", ") })}</p> : null}
        {parts.length ? <ul className="divide-y divide-line">{parts.map((p) => { const x = b?.parts.find((y) => y.key === p.key); return <li key={p.key} className="grid grid-cols-3 gap-3 py-2"><span className="font-[560]">{word(p)}</span><span>{w.partStates[p.state]}</span><span className={x && x.state !== p.state ? "font-[640] text-bad" : "text-ink-2"}>{x ? w.partStates[x.state] : "–"}</span></li>; })}</ul> : null}
        <a href={`/print/handover/${c.id}`} target="_blank" rel="noreferrer" className="btn btn-plain justify-self-start"><PrinterIcon size={19} weight="duotone" />{w.print}</a>
      </div>
    </Sheet>
  );
}
