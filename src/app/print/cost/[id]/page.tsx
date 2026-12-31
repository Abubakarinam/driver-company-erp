import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { schedule, type Plan } from "@/lib/costs/kinds";
import { addMonths, isoDay } from "@/lib/dates";
import { db } from "@/lib/db";
import { driverNumber } from "@/lib/driver-number";
import { fmtDate, fmtPeriod } from "@/lib/format";
import { AR, Both, EN, Facts, PrintSheet, Sar, Signs, Table } from "@/components/print/sheet";

export const metadata = { title: "Cost agreement" };

/** What the driver signs when a part of a cost is taken from the salary. */
export default async function CostPrint({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser("money.view");
  const c = await db.driverCost.findFirst({ where: { id: (await params).id, company: { organizationId: user.organizationId } }, include: { company: true, driver: true, loan: { select: { firstDeductionPeriod: true } } } });
  if (!c) notFound();
  const parts = c.plan ? schedule(Math.round(Number(c.driverPart) * 100), c.plan as Plan, c.months ?? 1) : [];
  const first = c.loan?.firstDeductionPeriod ?? isoDay(c.date).slice(0, 7);
  return (
    <PrintSheet user={user} company={c.company} title={(t) => t.costs.paper.agreement} sub={<p className="font-[620]">{fmtDate(c.date, "en")}</p>}>
      <Facts items={[
        [(t) => t.docs.kinds.drivers, `${c.driver.fullNameEn}${c.driver.fullNameAr ? ` · ${c.driver.fullNameAr}` : ""}`], [(t) => t.drivers.fields.number, <span key="n" className="num">{driverNumber(c.driver.number)}</span>],
        [(t) => t.drivers.fields.iqamaNumber, c.driver.iqamaNumber], [(t) => t.costs.reference, c.reference],
        [(t) => t.costs.what, c.label], [(t) => t.costs.covers, c.coversFrom && c.coversTo ? `${fmtDate(c.coversFrom, "en")} – ${fmtDate(c.coversTo, "en")}` : null],
      ]} />
      <div className="mt-7"><Table head={[{ of: (t) => t.costs.split }, { of: (t) => t.common.amount, end: true }]} rows={[
        [<Both key="a" of={(t) => t.costs.company} />, <Sar key="b" v={Number(c.companyPart)} />], [<Both key="a" of={(t) => t.costs.driver} />, <Sar key="b" v={Number(c.driverPart)} />],
        ...(Number(c.otherPart) ? [[c.otherName ?? <Both key="a" of={(t) => t.costs.other} />, <Sar key="b" v={Number(c.otherPart)} />]] : []),
      ]} foot={[<Both key="a" of={(t) => t.costs.total} />, <Sar key="b" v={Number(c.total)} />]} /></div>
      {parts.length ? <div className="mt-7"><Table head={[{ of: (t) => t.costs.paper.plan }, { of: (t) => t.common.amount, end: true }]} rows={parts.map((p, i) => [`${fmtPeriod(addMonths(first, i), "en")} · ${fmtPeriod(addMonths(first, i), "ar")}`, <Sar key="b" v={p / 100} />])} /></div> : null}
      {c.note ? <p dir="auto" className="mt-5">{c.note}</p> : null}
      <div className="mt-7 grid gap-1"><p>{EN.costs.paper.text}</p><p dir="rtl" lang="ar">{AR.costs.paper.text}</p></div>
      <Signs items={[{ of: (t) => t.costs.company, name: user.name }, { of: (t) => t.costs.driver, name: c.driver.fullNameEn }]} />
    </PrintSheet>
  );
}
