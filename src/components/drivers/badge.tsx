import Link from "next/link";
import type { Dict } from "@/i18n";
import type { DriverRow } from "@/lib/drivers/view";
import type { Locale } from "@/lib/format";
import { plural } from "@/lib/format";
import { Avatar } from "../avatar";
import { CarPicture } from "../car-picture";
import { CheckCircleIcon, SteeringWheelIcon, WarningCircleIcon } from "../icons";
import { Money } from "../riyal";
import { Chip, stateColor, type Tone } from "../ui";

export const STATUS_TONE: Record<DriverRow["status"], Tone> = { ACTIVE: "good", ONBOARDING: "brand", ON_LEAVE: "warn", ABROAD: "warn", SUSPENDED: "bad", EXITED: "plain" };

/** One piece per paper in the file: green is in order, amber runs out soon or is missing, red has expired. */
export function PaperBar({ papers, t, className = "" }: { papers: DriverRow["papers"]; t: Dict; className?: string }) {
  return (
    <span aria-hidden className={`flex gap-[3px] ${className}`}>
      {papers.map((p) => <i key={p.key} title={`${t.docs.slots[p.key as keyof typeof t.docs.slots]}`} className={`h-[5px] flex-1 rounded-full ${stateColor(p.state)}`} />)}
    </span>
  );
}

export function paperText(d: Pick<DriverRow, "expired" | "soon" | "missing">, t: Dict, locale: Locale): { text: string; tone: Tone } {
  if (d.expired) return { text: plural(t.drivers.papersExpired, d.expired, locale), tone: "bad" };
  if (d.missing) return { text: plural(t.drivers.papersMissing, d.missing, locale), tone: "warn" };
  if (d.soon) return { text: plural(t.drivers.papersSoon, d.soon, locale), tone: "warn" };
  return { text: t.drivers.papersOk, tone: "good" };
}

const INK: Record<Tone, string> = { plain: "text-ink-2", good: "text-good", warn: "text-warn", bad: "text-bad", brand: "text-brand-text" };

/** The driver's company badge: photo, name, number, car, papers and money. The whole badge opens the file. */
export function Badge({ d, t, locale }: { d: DriverRow; t: Dict; locale: Locale }) {
  const p = paperText(d, t, locale);
  return (
    <Link href={`/drivers/${d.id}`} className="badge group card relative flex flex-col overflow-hidden px-4 pb-4 text-center">
      <span aria-hidden className="absolute inset-x-0 top-0 h-[92px] bg-brand-soft" />
      <span aria-hidden className="relative mx-auto mt-3 h-[9px] w-11 rounded-full bg-canvas shadow-[inset_0_1.5px_2px_rgb(0_0_0/0.22)]" />
      <span className="absolute start-4 top-3.5 text-[12.5px] font-[640] text-ink-2"><span className="num">{d.number}</span></span>
      <span className="relative mx-auto mt-3 mb-3.5 w-fit">
        <Avatar name={d.name} photoId={d.photoId} size={104} square className="ring-4 ring-surface" />
        {d.status !== "ACTIVE" ? <span className="absolute inset-x-[-20px] -bottom-3 flex justify-center"><Chip tone={STATUS_TONE[d.status]} className="ring-[3px] ring-surface">{t.labels.status[d.status]}</Chip></span> : null}
      </span>
      <span className="head line-clamp-2 text-[17px] leading-snug">{locale === "ar" && d.nameAr ? d.nameAr : d.name}</span>
      <span className="truncate text-[14px] text-ink-2">{locale === "ar" ? <span dir="ltr">{d.name}</span> : <span lang="ar" dir="rtl">{d.nameAr ?? "\u00a0"}</span>}</span>
      <span className="mt-1 text-[13.5px] text-ink-3">{d.iqama ? <span className="num tnum">{d.iqama}</span> : d.kind === "FREELANCER" ? t.drivers.kinds.FREELANCER : t.drivers.noIqama}</span>
      <span className="flex-1" />
      <span className="mt-3 flex min-h-[46px] items-center justify-between gap-2 border-t border-dashed border-line-strong pt-3 text-start text-[14px]">
        {d.car ? (
          <span className="flex min-w-0 items-center gap-2">
            <CarPicture id={`b${d.id}`} body={d.car.body} color={d.car.color} width={46} className="max-sm:hidden" />
            <span className="num truncate font-[620]">{d.car.plate}</span>
          </span>
        ) : <span className="flex items-center gap-1.5 text-ink-3"><SteeringWheelIcon size={18} />{t.drivers.noCar}</span>}
        {d.net ? (
          <span className="shrink-0 text-end leading-tight">
            <span className="block text-[12px] text-ink-3">{d.net < 0 ? t.drivers.owes : t.drivers.getsPaid}</span>
            <Money value={Math.abs(d.net)} whole className={`font-[670] ${d.net < 0 ? "text-bad" : ""}`} />
          </span>
        ) : null}
      </span>
      <PaperBar papers={d.papers} t={t} className="mt-3" />
      <span className={`mt-1.5 flex items-center gap-1.5 text-[13px] font-[560] ${INK[p.tone]}`}>
        {p.tone === "good" ? <CheckCircleIcon size={16} weight="fill" /> : <WarningCircleIcon size={16} weight="fill" />}
        {p.text}
      </span>
    </Link>
  );
}
