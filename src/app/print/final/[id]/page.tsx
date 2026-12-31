import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { settlementOf, type Settlement } from "@/lib/costs/moves";
import { db } from "@/lib/db";
import { driverNumber } from "@/lib/driver-number";
import { fmtDate } from "@/lib/format";
import { owedNow } from "@/lib/salary/service";
import { AR, Both, EN, Facts, PrintSheet, Sar, Signs, Table } from "@/components/print/sheet";

const loanName = (r: { type: keyof typeof EN.labels.loan; reason: string | null }) => `${EN.labels.loan[r.type]} · ${AR.labels.loan[r.type]}${r.reason ? `: ${r.reason}` : ""}`;

export const metadata = { title: "Final account" };

/** The final account of a driver who leaves. After closing it shows the account exactly as it was on that day. */
export default async function FinalPrint({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser("money.view");
  const m = await db.driverMove.findFirst({ where: { id: (await params).id, kind: "LEAVE", driver: { company: { organizationId: user.organizationId } } }, include: { driver: { include: { company: true } } } });
  if (!m) notFound();
  const s = (m.closedAt ? (m.settlement as unknown as Settlement | null) : null) ?? (await settlementOf(m.driverId));
  const owed = m.closedAt ? null : await owedNow(db, m.driverId);
  const rows = owed ? await db.loan.findMany({ where: { id: { in: owed.loans.map((l) => l.loanId) } } }) : [];
  const d = m.driver;
  const result = Number(s.result);
  return (
    <PrintSheet user={user} company={d.company} title={(t) => t.costs.paper.final} sub={<p className="font-[620]">{fmtDate(m.date, "en")}</p>}>
      <Facts items={[
        [(t) => t.docs.kinds.drivers, `${d.fullNameEn}${d.fullNameAr ? ` · ${d.fullNameAr}` : ""}`], [(t) => t.drivers.fields.number, <span key="n" className="num">{driverNumber(d.number)}</span>], [(t) => t.drivers.fields.iqamaNumber, d.iqamaNumber],
        [(t) => t.drivers.fields.joinDate, d.joinDate ? fmtDate(d.joinDate, "en") : null], [(t) => t.costs.dateLeave, fmtDate(m.date, "en")], [(t) => t.costs.leave, `${EN.costs.ways[m.way as "TRANSFER"]} · ${AR.costs.ways[m.way as "TRANSFER"]}`],
      ]} />
      <div className="mt-7"><Table head={[{ of: (t) => t.costs.account }, { of: (t) => t.common.amount, end: true }]} rows={[
        [<Both key="a" of={(t) => t.costs.gets} />, <Sar key="b" v={Number(s.gets)} />],
        ...(owed && owed.current.gt(0) ? [[<Both key="a" of={(t) => t.money.borrowedOpen} />, <Sar key="b" v={-Number(owed.current)} />]] : []),
        ...(owed?.loans ?? []).map((l) => [loanName(rows.find((r) => r.id === l.loanId)!), <Sar key="b" v={-Number(l.left)} />]),
        ...(owed ? [] : [[<Both key="a" of={(t) => t.costs.owes} />, <Sar key="b" v={-Number(s.owes)} />]]),
      ]} foot={[<Both key="a" of={(t) => (result === 0 ? t.costs.even : result > 0 ? t.costs.companyPays : t.costs.driverPays)} />, <Sar key="b" v={Math.abs(result)} />]} /></div>
      {s.gear.length || s.car ? <div className="mt-7"><Table head={[{ of: (t) => t.costs.paper.gear }, { of: (t) => t.costs.gearValue, end: true }]} rows={[...(s.car ? [[s.car, ""]] : []), ...s.gear.map((g) => [`${g.quantity} × ${g.label}`, g.value ? <Sar key="v" v={Number(g.value)} /> : "–"])]} /></div> : null}
      <div className="mt-7 grid gap-1"><p>{EN.costs.paper.finalText}</p><p dir="rtl" lang="ar">{AR.costs.paper.finalText}</p></div>
      <Signs items={[{ of: (t) => t.costs.company, name: user.name }, { of: (t) => t.costs.driver, name: d.fullNameEn }]} />
    </PrintSheet>
  );
}
