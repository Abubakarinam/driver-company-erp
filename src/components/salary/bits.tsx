import type { Person } from "@/lib/salary/view";
import { Avatar } from "../avatar";

/** The grey cell at the start of an Excel row, so every line can be found again in the file. */
export const RowHead = ({ n, className = "" }: { n: React.ReactNode; className?: string }) => <span className={`num tnum grid min-w-11 place-items-center self-stretch border-e border-line bg-raised px-2 text-[13.5px] font-[600] text-ink-3 ${className}`}>{n}</span>;

export function Who({ p, locale, size = 44, sub }: { p: Person; locale: string; size?: number; sub?: React.ReactNode }) {
  return (
    <span className="row min-w-0">
      <Avatar name={p.name} photoId={p.photoId} size={size} />
      <span className="min-w-0 leading-snug"><span className="block truncate font-[620]">{locale === "ar" && p.nameAr ? p.nameAr : p.name}</span><span className="block truncate text-[13.5px] text-ink-2"><span className="num tnum font-[600]">{p.number}</span>{sub ? <> · {sub}</> : null}</span></span>
    </span>
  );
}
