"use client";

import { useState } from "react";
import { MARK_KINDS, MARK_SIZES, type Mark } from "@/lib/cars/marks";
import { drawView, ZONES, type Zone } from "@/lib/draw/views";
import { fill, fmtDate, plural } from "@/lib/format";
import { useI18n } from "../i18n";
import { CheckIcon, TrashIcon, WrenchIcon } from "../icons";
import { FileField } from "../photos";

const SPAN: Record<Zone, string> = { LEFT: "col-span-3", RIGHT: "col-span-3", FRONT: "col-span-2 max-sm:col-span-3", TOP: "col-span-2 max-sm:order-last max-sm:col-span-6", BACK: "col-span-2 max-sm:col-span-3" };
const ORDER: Zone[] = ["LEFT", "RIGHT", "FRONT", "TOP", "BACK"];
const DOT = { S: 22, M: 27, L: 33 } as const;

/** One side of the car with the marks on it. Numbers on the drawing match the list beside it. */
function Side({ zone, body, color, id, marks, numbers, fresh, active, onAdd, onPick }: {
  zone: Zone; body: string; color: string | null; id: string; marks: Mark[]; numbers: Map<string, number>; fresh: Set<string>; active?: string | null; onAdd?: (zone: Zone, x: number, y: number) => void; onPick?: (id: string) => void;
}) {
  const { t } = useI18n();
  const v = drawView(zone, body, color, id);
  return (
    <figure className={`relative min-w-0 rounded-lg bg-raised px-3 pt-2 pb-3 ${SPAN[zone]}`}>
      <figcaption className="mb-1.5 text-sm font-medium text-ink-3">{t.hand.zones[zone]}</figcaption>
      <div
        dir="ltr"
        className={`relative mx-auto ${onAdd ? "cursor-crosshair" : ""}`}
        style={{ aspectRatio: `${v.w} / ${v.h}`, maxHeight: 150, maxWidth: `calc(150px * ${v.w / v.h})` }}
        onClick={onAdd ? (e) => { const r = e.currentTarget.getBoundingClientRect(); onAdd(zone, Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), Math.min(1, Math.max(0, (e.clientY - r.top) / r.height))); } : undefined}
      >
        <svg viewBox={`0 0 ${v.w} ${v.h}`} aria-hidden className="absolute inset-0 size-full" style={{ filter: "drop-shadow(0 0 0.7px rgb(0 0 0 / 0.6))" }} dangerouslySetInnerHTML={{ __html: v.svg }} />
        {marks.filter((m) => m.zone === zone).map((m) => {
          const isNew = fresh.has(m.id);
          const cls = `num absolute grid -translate-1/2 place-items-center rounded-full text-xs font-semibold text-white ring-2 ring-white ${isNew ? "bg-[#d3202f]" : "bg-[#3a4150]"} ${active === m.id ? "outline-3 outline-offset-2 outline-brand-text" : ""}`;
          const style = { left: `${m.x * 100}%`, top: `${m.y * 100}%`, width: DOT[m.size], height: DOT[m.size] };
          const label = `${numbers.get(m.id)}: ${t.hand.kinds[m.kind]}`;
          return onPick ? <button key={m.id} type="button" aria-label={label} className={cls} style={style} onClick={(e) => { e.stopPropagation(); onPick(m.id); }}>{numbers.get(m.id)}</button> : <span key={m.id} title={label} className={cls} style={style}>{numbers.get(m.id)}</span>;
        })}
      </div>
    </figure>
  );
}

const count = (marks: Mark[]) => new Map(marks.map((m, i) => [m.id, i + 1]));

/** The unfolded car. A press adds a mark; marks from earlier stay where they were until somebody says they were repaired. */
export function DamageBoard({ body, color, marks, before, onChange }: { body: string; color: string | null; marks: Mark[]; before: Mark[]; onChange: (m: Mark[]) => void }) {
  const { t, locale } = useI18n();
  const w = t.hand;
  const [active, setActive] = useState<string | null>(null);
  const numbers = count(marks);
  const fresh = new Set(marks.filter((m) => !before.some((b) => b.id === m.id)).map((m) => m.id));
  const now = marks.find((m) => m.id === active);
  const set = (patch: Partial<Mark>) => onChange(marks.map((m) => (m.id === active ? { ...m, ...patch } : m)));
  const chip = (on: boolean) => `min-h-10 rounded-md px-3 text-sm font-medium ${on ? "bg-brand-soft text-brand-text shadow-[inset_0_0_0_1.5px_var(--brand-text)]" : "bg-surface shadow-[inset_0_0_0_1px_var(--line-strong)] hover:bg-raised"}`;
  return (
    <div className="grid gap-3">
      <p className="text-ink-2">{w.boardText}</p>
      <div className="grid grid-cols-6 gap-2">
        {ORDER.map((z) => (
          <Side
            key={z} zone={z} body={body} color={color} id="board" marks={marks} numbers={numbers} fresh={fresh} active={active} onPick={setActive}
            onAdd={(zone, x, y) => {
              const id = `m${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
              onChange([...marks, { id, zone, x: Math.round(x * 1000) / 1000, y: Math.round(y * 1000) / 1000, kind: "SCRATCH", size: "M", note: null, since: null }]);
              setActive(id);
            }}
          />
        ))}
      </div>
      {/* Every close photo stays in the form, also while another mark is open. */}
      {marks.map((m) => (
        <div key={m.id} hidden={m.id !== active} className="grid gap-4 rounded-lg bg-raised p-4 shadow-[inset_0_0_0_2px_var(--brand-text)]">
          <div className="flex items-center justify-between gap-3"><p className="head text-lg"><span className="num">{numbers.get(m.id)}</span> · {w.zones[m.zone]}{m.since ? <span className="ms-2 text-sm font-normal text-ink-3">{fill(w.oldTag, { date: fmtDate(m.since, locale) })}</span> : null}</p><button type="button" className="btn btn-ink btn-sm" onClick={() => setActive(null)}><CheckIcon size={16} weight="bold" />{w.markDone}</button></div>
          <div role="group" aria-label={w.markWhat} className="flex flex-wrap gap-2">{MARK_KINDS.map((k) => <button key={k} type="button" aria-pressed={m.kind === k} className={chip(m.kind === k)} onClick={() => set({ kind: k })}>{w.kinds[k]}</button>)}</div>
          <div className="grid grid-cols-[minmax(0,1fr)_150px] gap-4 max-sm:grid-cols-1">
            <div className="grid content-start gap-4">
              <div role="group" aria-label={w.markSize} className="flex flex-wrap gap-2">{MARK_SIZES.map((k) => <button key={k} type="button" aria-pressed={m.size === k} className={chip(m.size === k)} onClick={() => set({ size: k })}>{w.sizes[k]}</button>)}</div>
              <input aria-label={w.markNote} placeholder={w.markNote} value={m.note ?? ""} onChange={(e) => set({ note: e.target.value })} className="input bg-surface" />
              <button type="button" className="btn btn-quiet btn-sm justify-self-start" onClick={() => { onChange(marks.filter((x) => x.id !== m.id)); setActive(null); }}>{fresh.has(m.id) ? <><TrashIcon size={16} />{w.markRemove}</> : <><WrenchIcon size={16} />{w.markFixed}</>}</button>
            </div>
            <FileField name={`mark:${m.id}`} label={w.markPhoto} text={t.common.addPhoto} pdf={false} className="aspect-[1.5]" />
          </div>
        </div>
      ))}
      {now ? null : <MarkList marks={marks} fresh={fresh} onPick={setActive} />}
      <input type="hidden" name="marks" value={JSON.stringify(marks)} />
    </div>
  );
}

export function MarkList({ marks, fresh, onPick, photos, onPhoto }: { marks: Mark[]; fresh: Set<string>; onPick?: (id: string) => void; photos?: Map<string, string>; onPhoto?: (fileId: string) => void }) {
  const { t, locale } = useI18n();
  const w = t.hand;
  if (!marks.length) return <p className="flex items-center gap-2 font-medium text-good"><CheckIcon size={18} weight="bold" />{w.boardNone}</p>;
  return (
    <ul className="grid gap-1.5" aria-label={plural(w.boardCount, marks.length, locale)}>
      {marks.map((m, i) => {
        const photo = photos?.get(m.id);
        const inner = (
          <>
            <span className={`num grid size-7 shrink-0 place-items-center rounded-full text-sm font-semibold text-white ${fresh.has(m.id) ? "bg-[#d3202f]" : "bg-[#3a4150]"}`}>{i + 1}</span>
            <span className="min-w-0 flex-1 text-start leading-snug"><span className="font-medium">{w.kinds[m.kind]}</span>, {w.zones[m.zone]}, {w.sizes[m.size]}{m.note ? <span dir="auto">: {m.note}</span> : null}<span className={`block text-sm ${fresh.has(m.id) ? "font-medium text-bad" : "text-ink-3"}`}>{fresh.has(m.id) ? w.newTag : m.since ? fill(w.oldTag, { date: fmtDate(m.since, locale) }) : null}</span></span>
          </>
        );
        return <li key={m.id} className="flex items-center gap-2">{onPick ? <button type="button" onClick={() => onPick(m.id)} className="flex min-h-11 flex-1 items-center gap-3 rounded-md px-2 py-1 hover:bg-raised">{inner}</button> : <span className="flex min-h-11 flex-1 items-center gap-3 px-1 py-1">{inner}</span>}{photo && onPhoto ? <button type="button" aria-label={w.markPhoto} onClick={() => onPhoto(photo)}>{/* eslint-disable-next-line @next/next/no-img-element */}<img src={`/files/${photo}?w=120`} alt="" className="h-11 w-16 rounded-md object-cover" /></button> : null}</li>;
      })}
    </ul>
  );
}

/** The same drawing only to look at. */
export function DamageView({ body, color, marks, before, id }: { body: string; color: string | null; marks: Mark[]; before: Mark[]; id: string }) {
  const numbers = count(marks);
  const fresh = new Set(marks.filter((m) => !before.some((b) => b.id === m.id)).map((m) => m.id));
  return <div className="grid grid-cols-6 gap-2">{ORDER.filter((z) => ZONES.includes(z)).map((z) => <Side key={z} zone={z} body={body} color={color} id={id} marks={marks} numbers={numbers} fresh={fresh} />)}</div>;
}
