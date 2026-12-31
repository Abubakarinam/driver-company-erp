"use client";

import type { ConditionView } from "@/lib/drivers/view";
import { fill, fmtMoment, fmtNumber, plural } from "@/lib/format";
import { useI18n } from "../i18n";
import { CameraIcon } from "../icons";
import { Chip, type Tone } from "../ui";
import { useViewer } from "../viewer";

export const CONDITION_TONE: Record<ConditionView["condition"], Tone> = { GOOD: "good", MINOR: "warn", DAMAGED: "bad" };

/** How a car looked at one moment: the photos first, then the condition, kilometres and note. */
export function ConditionCard({ title, c, plate, empty }: { title: string; c: ConditionView | null; plate: string; empty?: string }) {
  const { t, locale } = useI18n();
  const viewer = useViewer();
  const items = (c?.photos ?? []).map((id) => ({ id, title: `${plate}: ${title}` }));
  return (
    <div className="min-w-0">
      <div className="mb-2.5 flex flex-wrap items-center gap-x-3 gap-y-1">
        <h3 className="head text-[16px]">{title}</h3>
        {c ? <Chip tone={CONDITION_TONE[c.condition]}>{t.labels.condition[c.condition]}</Chip> : null}
      </div>
      {items.length ? (
        <div className="grid grid-cols-4 gap-1.5">
          {items.slice(0, 5).map((x, i) => (
            <button key={`${x.id}${i}`} type="button" onClick={() => viewer.open(items, i)} aria-label={`${t.docs.view}: ${x.title} ${i + 1}`} className={`relative overflow-hidden rounded-xl bg-sunken ${i === 0 ? "col-span-4 aspect-[1.7]" : "aspect-[1.35]"}`}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={`/files/${x.id}?w=${i === 0 ? 900 : 240}`} alt="" loading="lazy" className="absolute inset-0 size-full object-cover transition-transform duration-300 hover:scale-[1.04]" />
              {i === 4 && items.length > 5 ? <span className="num absolute inset-0 grid place-items-center bg-black/55 text-[19px] font-[660] text-white">+{items.length - 5}</span> : null}
            </button>
          ))}
        </div>
      ) : (
        <div className="grid aspect-[1.7] place-items-center content-center gap-2 rounded-xl border-2 border-dashed border-line-strong px-6 text-center text-[14px] text-ink-3"><CameraIcon size={30} weight="duotone" />{c || !empty ? t.cars.noPhotos : empty}</div>
      )}
      {c ? (
        <p className="mt-2.5 text-[14px] text-ink-2">
          {fmtMoment(c.at, locale)}{c.km ? <> · <span className="num">{fill(t.cars.kmValue, { n: fmtNumber(c.km) })}</span></> : null}{c.fuel !== null ? ` · ${t.hand.fuel} ${fill(t.hand.fuelOf, { n: c.fuel })}` : ""}{c.marks.length ? ` · ${plural(t.hand.boardCount, c.marks.length, locale)}` : ""}{c.by ? ` · ${fill(t.cars.by, { name: c.by })}` : ""}
          {c.note ? <span className="mt-1 block text-ink" dir="auto">{c.note}</span> : null}
        </p>
      ) : null}
    </div>
  );
}

/** A small stack of photos that opens large. */
export function PhotoStack({ photos, title }: { photos: string[]; title: string }) {
  const viewer = useViewer();
  const { t } = useI18n();
  if (!photos.length) return null;
  return (
    <button type="button" aria-label={`${t.docs.view}: ${title}`} onClick={() => viewer.open(photos.map((id) => ({ id, title })))} className="flex shrink-0 items-center rounded-lg">
      {photos.slice(0, 3).map((id, i) => (
        // eslint-disable-next-line @next/next/no-img-element
        <img key={`${id}${i}`} src={`/files/${id}?w=120`} alt="" loading="lazy" className={`h-10 w-14 rounded-lg bg-sunken object-cover ring-2 ring-surface ${i ? "-ms-8" : ""}`} />
      ))}
      <span className="num ms-1.5 text-[13px] text-ink-2">{photos.length}</span>
    </button>
  );
}
