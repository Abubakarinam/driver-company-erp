"use client";

import { useRef, useState } from "react";
import type { Entry } from "@/lib/lists";
import { wordOf } from "@/lib/lists";
import { drawView, type Zone } from "@/lib/draw/views";
import { useI18n } from "../i18n";
import { ArrowClockwiseIcon, CameraIcon, CarProfileIcon, CheckIcon, EngineIcon, FilesIcon, GaugeIcon, SeatIcon, SuitcaseRollingIcon, TireIcon, UserIcon, type Icon } from "../icons";
import { setFiles, shrink, usePreviews } from "../photos";

const ZONE: Record<string, Zone> = { FRONT: "FRONT", BACK: "BACK", LEFT: "LEFT", RIGHT: "RIGHT", ROOF: "TOP" };
const ICONS: Record<string, Icon> = { DASH: GaugeIcon, SEATS: SeatIcon, REAR_SEATS: SeatIcon, BOOT: SuitcaseRollingIcon, TYRES: TireIcon, ENGINE: EngineIcon, GLASS: CarProfileIcon, PAPERS: FilesIcon, DRIVER: UserIcon };

/** Shows what to photograph: the car from that side in its own colour, or a sign for the place. */
export function Guide({ slot, body, color, className = "" }: { slot: string | null; body: string; color: string | null; className?: string }) {
  const zone = slot ? ZONE[slot] : undefined;
  if (zone) {
    const v = drawView(zone, body, color, `g${slot}`);
    return <svg viewBox={`0 0 ${v.w} ${v.h}`} aria-hidden className={className} style={{ filter: "drop-shadow(0 0 0.7px rgb(0 0 0 / 0.5))" }} dangerouslySetInnerHTML={{ __html: v.svg }} />;
  }
  const I = (slot && ICONS[slot]) || CameraIcon;
  return <I aria-hidden weight="duotone" size={44} className={`shrink-0 text-ink-3 ${className} !size-11`} />;
}

/** One tile for each photo place. The tile shows the side to photograph, and afterwards the photo itself. */
export function Shots({ places, body, color, before, onCount }: { places: Entry[]; body: string; color: string | null; before: Map<string, string>; onCount: (n: number) => void }) {
  const taken = useRef(new Set<string>());
  return (
    <div className="grid grid-cols-4 gap-2.5 max-sm:grid-cols-2">
      {places.map((p) => <Shot key={p.key} place={p} body={body} color={color} last={before.get(p.key)} onTake={() => onCount(taken.current.add(p.key).size)} />)}
    </div>
  );
}

function Shot({ place, body, color, last, onTake }: { place: Entry; body: string; color: string | null; last?: string; onTake: () => void }) {
  const { t, locale } = useI18n();
  const [file, setFile] = useState<File[]>([]);
  const input = useRef<HTMLInputElement>(null);
  const [url] = usePreviews(file);
  const name = wordOf(place, locale);
  return (
    <button type="button" onClick={() => input.current?.click()} className={`relative aspect-[1.18] overflow-hidden rounded-2xl text-start ${url ? "" : "bg-raised shadow-[inset_0_0_0_1px_var(--line)] hover:shadow-[inset_0_0_0_2px_var(--brand-text)]"}`}>
      {url ? (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={url} alt="" className="absolute inset-0 size-full object-cover" />
          <span className="absolute inset-x-0 bottom-0 flex items-center gap-1.5 bg-gradient-to-t from-black/75 to-transparent px-3 pt-7 pb-2 text-[13.5px] font-[600] text-white"><CheckIcon size={15} weight="bold" className="shrink-0" /><span className="truncate">{name}</span><ArrowClockwiseIcon size={16} weight="bold" className="ms-auto shrink-0" aria-label={t.hand.retake} /></span>
        </>
      ) : (
        <>
          <span className="absolute inset-x-3 top-3 bottom-11 grid place-items-center"><Guide slot={place.key} body={body} color={color} className="max-h-full w-full max-w-[128px] opacity-80 [&:not([viewBox])]:size-11" /></span>
          {last ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={`/files/${last}?w=120`} alt="" title={t.hand.then} className="absolute end-2 top-2 h-8 w-11 rounded-md object-cover opacity-90 ring-2 ring-surface" />
          ) : null}
          <span className="absolute inset-x-3 bottom-2 leading-tight"><span className="flex items-center gap-1.5 text-[13.5px] font-[600]"><CameraIcon size={16} weight="fill" className="shrink-0 text-brand-text" /><span className="line-clamp-2">{name}</span></span>{place.must ? <span className="text-[12px] font-[600] text-warn">{t.hand.must}</span> : null}</span>
        </>
      )}
      <input
        ref={input} type="file" name={`slot:${place.key}`} accept="image/jpeg,image/png,image/webp" hidden tabIndex={-1} onClick={(e) => e.stopPropagation()}
        onChange={async (e) => {
          const f = e.target.files?.[0];
          if (!f) return;
          const small = await shrink(f);
          setFiles(input.current, [small]);
          setFile([small]);
          onTake();
        }}
      />
    </button>
  );
}
