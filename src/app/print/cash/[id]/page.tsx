import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { loadBox } from "@/lib/cash/view";
import { addMonths } from "@/lib/dates";
import { fill, fmtDate, fmtPeriod } from "@/lib/format";
import { AR, Both, EN, PrintSheet, Sar, Signs, Table } from "@/components/print/sheet";

export const metadata = { title: "Petty cash" };

export default async function CashSlip({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const b = await loadBox(user, (await params).id);
  if (!b) notFound();
  const s = b.totals;
  const lang = (t: typeof EN) => (t === AR ? "ar" : "en") as "ar" | "en";
  const sum: [(t: typeof EN) => string, number][] = [
    [(t) => fill(t.cash.opening, { period: fmtPeriod(addMonths(b.period, -1), lang(t)) }), s.opening], [(t) => t.cash.given, s.given], [(t) => t.cash.paidBack, s.paidBack],
    ...(["drivers", "salaries", "office", "cars"] as const).map((g) => [(t: typeof EN) => t.labels.group[g], -s.groups[g]] as [(t: typeof EN) => string, number]), [(t) => t.cash.difference, s.difference], [(t) => t.cash.returned, -s.returned],
  ];
  const rows = b.entries.filter((e) => e.undone === null).reverse();
  return (
    <PrintSheet user={user} title={(t) => fill(t.print.cashMonth, { period: fmtPeriod(b.period, lang(t)) })} sub={<><Both of={(t) => t.print.keeper} />: <b>{b.holder.name}</b></>}>
      <div className="ms-auto mb-7 w-[58%]">
        {sum.filter(([, v]) => v).map(([l, v], i) => <p key={i} className="flex justify-between gap-4 border-b border-[#d9dbdf] py-1.5"><Both of={l} /><Sar v={v} className="font-[620]" /></p>)}
        <p className="flex justify-between gap-4 pt-2 text-[16px] font-[700]"><Both of={(t) => t.cash.remaining} /><span><span className="text-[12px] font-[560]">SAR </span><Sar v={s.left} /></span></p>
      </div>
      <Table
        head={[{ of: (t) => t.common.date }, { of: (t) => t.print.inWords }, { of: (t) => t.docs.kinds.drivers }, { of: (t) => t.common.amount, end: true }]}
        rows={rows.map((e) => [fmtDate(e.date, "en"), <span key="d" dir="auto">{[e.group ? EN.labels.group[e.group] : null, e.description, e.car?.plate].filter(Boolean).join(" · ")}</span>, e.driver?.name ?? "", <Sar key="a" v={e.amount} />])}
      />
      <Signs items={[{ of: (t) => t.print.keeper, name: b.holder.name }, { of: (t) => t.print.manager, name: b.closed?.by }]} />
    </PrintSheet>
  );
}
