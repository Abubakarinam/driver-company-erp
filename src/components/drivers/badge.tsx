import Link from "next/link";
import type { Dict } from "@/i18n";
import type { DriverRow } from "@/lib/drivers/view";
import type { Locale } from "@/lib/format";
import { plural } from "@/lib/format";
import { Avatar } from "../avatar";
import { NumberTag, PlateTag } from "../plate";
import { Money } from "../riyal";
import { Chip, stateColor, type Tone } from "../ui";

export const STATUS_TONE: Record<DriverRow["status"], Tone> = { ACTIVE: "good", ONBOARDING: "brand", ON_LEAVE: "warn", ABROAD: "warn", SUSPENDED: "bad", EXITED: "plain" };

/** One piece per paper in the file: green is in order, amber runs out soon or is missing, red has expired. */
export function PaperBar({ papers, t, className = "" }: { papers: DriverRow["papers"]; t: Dict; className?: string }) {
  return (
    <span aria-hidden className={`flex gap-[3px] ${className}`}>
      {papers.map((p) => <i key={p.key} title={`${t.docs.slots[p.key as keyof typeof t.docs.slots]}`} className={`h-1 flex-1 rounded-sm ${stateColor(p.state)}`} />)}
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

/** One driver as a card: photo, number, name, car, papers and money. The whole card opens the file. */
export function Badge({ d, t, locale }: { d: DriverRow; t: Dict; locale: Locale }) {
  const p = paperText(d, t, locale);
  return (
    <Link href={`/drivers/${d.id}`} className="card flex flex-col p-4 transition-colors hover:bg-raised">
      <span className="flex items-start gap-3">
        <Avatar name={d.name} photoId={d.photoId} size={56} square />
        <span className="grid min-w-0 flex-1 justify-items-start gap-1">
          <span className="line-clamp-2 leading-snug font-medium">{locale === "ar" && d.nameAr ? d.nameAr : d.name}</span>
          <NumberTag number={d.number} />
        </span>
      </span>
      <span className="flex-1" />
      <span className="mt-4 flex min-h-6 items-center justify-between gap-2 text-sm">
        {d.car ? <PlateTag plate={d.car.plate} /> : <span className="text-ink-3">{t.drivers.noCar}</span>}
        {d.net ? <span className={d.net < 0 ? "text-bad" : ""}>{d.net < 0 ? t.drivers.owes : t.drivers.getsPaid} <Money value={Math.abs(d.net)} whole className="font-medium" /></span> : null}
      </span>
      <PaperBar papers={d.papers} t={t} className="mt-3" />
      <span className="mt-2 flex items-center justify-between gap-2 text-sm"><span className={INK[p.tone === "good" ? "plain" : p.tone]}>{p.text}</span>{d.status !== "ACTIVE" ? <Chip tone={STATUS_TONE[d.status]}>{t.labels.status[d.status]}</Chip> : null}</span>
    </Link>
  );
}
