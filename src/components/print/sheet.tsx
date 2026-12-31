import { DICTS, type Dict } from "@/i18n";
import type { CurrentUser } from "@/lib/auth";
import { fmtDate, fmtMoney } from "@/lib/format";
import { todayUTC } from "@/lib/dates";
import { Mark } from "../mark";
import { PrintBar } from "./bar";

export const EN = DICTS.en;
export const AR = DICTS.ar;
type Text = (t: Dict) => string;

/** One label in both languages, because printed pages are signed and kept in Saudi offices. */
export const Both = ({ of, className = "" }: { of: Text; className?: string }) => <span className={className}>{of(EN)} <span lang="ar" dir="rtl" className="text-[#5b606b]">{of(AR)}</span></span>;
export const Sar = ({ v, className = "" }: { v: number; className?: string }) => <span className={`num tnum ${className}`}>{fmtMoney(v)}</span>;

/** An A4 page with the company at the top. */
export function PrintSheet({ user, company, title, sub, children }: { user: CurrentUser; company?: { nameEn: string; nameAr: string | null; crNumber?: string | null } | null; title: Text; sub?: React.ReactNode; children: React.ReactNode }) {
  const o = user.organization;
  return (
    <div dir="ltr" className="min-h-dvh bg-sunken pb-10 text-[13.5px] text-[#14161b] print:bg-white print:pb-0" style={{ colorScheme: "light" }}>
      <PrintBar />
      <main className="mx-auto w-[210mm] max-w-full bg-white p-[14mm] shadow-float print:w-auto print:p-0 print:shadow-none">
        <header className="flex items-center gap-4 border-b-2 border-[#14161b] pb-4">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {o.logoFileId ? <img src={`/files/${o.logoFileId}?w=240`} alt="" className="size-14 rounded-xl object-contain" /> : <Mark size={52} />}
          <div className="flex-1 leading-snug"><p className="text-[17px] font-[680]">{company?.nameEn ?? o.name}</p>{company?.crNumber ? <p className="text-[12.5px] text-[#5b606b]">CR {company.crNumber}</p> : null}</div>
          {company?.nameAr ? <p dir="rtl" lang="ar" className="text-[17px] font-[640]">{company.nameAr}</p> : null}
        </header>
        <div className="mt-5 mb-5 flex items-end justify-between gap-6">
          <h1 className="text-[24px] leading-tight font-[700]"><span className="block">{title(EN)}</span><span dir="rtl" lang="ar" className="block text-[19px] font-[600]">{title(AR)}</span></h1>
          <div className="text-end leading-relaxed">{sub}</div>
        </div>
        {children}
        <p className="mt-8 text-[11.5px] text-[#7a7f89]">{EN.print.printedOn.replace("{date}", fmtDate(todayUTC(), "en", "long"))} · {user.name}</p>
      </main>
    </div>
  );
}

export function Table({ head, rows, foot }: { head: { of: Text; end?: boolean }[]; rows: React.ReactNode[][]; foot?: React.ReactNode[] }) {
  const cell = "border-b border-[#d9dbdf] px-2 py-1.5 align-top first:ps-0 last:pe-0";
  return (
    <table className="w-full border-collapse">
      <thead><tr>{head.map((h, i) => <th key={i} className={`border-b-2 border-[#14161b] px-2 pb-1.5 align-bottom text-[12px] leading-tight font-[640] first:ps-0 last:pe-0 ${h.end ? "text-end" : "text-start"}`}><span className="block">{h.of(EN)}</span><span dir="rtl" lang="ar" className="font-[520] text-[#5b606b]">{h.of(AR)}</span></th>)}</tr></thead>
      <tbody>{rows.map((r, k) => <tr key={k} className="break-inside-avoid">{r.map((x, i) => <td key={i} className={`${cell} ${head[i].end ? "text-end whitespace-nowrap" : ""}`}>{x}</td>)}</tr>)}</tbody>
      {foot ? <tfoot><tr>{foot.map((x, i) => <td key={i} className={`px-2 pt-2.5 text-[15px] font-[700] first:ps-0 last:pe-0 ${head[i].end ? "text-end whitespace-nowrap" : ""}`}>{x}</td>)}</tr></tfoot> : null}
    </table>
  );
}

export function Facts({ items }: { items: [Text, React.ReactNode][] }) {
  return <dl className="grid grid-cols-2 gap-x-8">{items.map(([l, v], i) => <div key={i} className="flex justify-between gap-4 border-b border-[#d9dbdf] py-1.5"><dt className="text-[12.5px]"><Both of={l} /></dt><dd dir="auto" className="text-end font-[620]">{v || "–"}</dd></div>)}</dl>;
}

export function Signs({ items }: { items: { of: Text; name?: string | null }[] }) {
  return <div className="mt-14 grid break-inside-avoid gap-12" style={{ gridTemplateColumns: `repeat(${items.length}, 1fr)` }}>{items.map((x, i) => <div key={i} className="border-t border-[#14161b] pt-2 leading-snug"><Both of={x.of} className="text-[12.5px]" /><p className="font-[620]">{x.name}</p></div>)}</div>;
}
