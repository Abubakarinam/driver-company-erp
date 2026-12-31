import type { CurrentUser } from "@/lib/auth";
import type { loadSlip } from "@/lib/salary/view";
import { driverNumber } from "@/lib/driver-number";
import { fmtDate, fmtPeriod } from "@/lib/format";
import { AR, Both, EN, Facts, PrintSheet, Sar, Signs, Table } from "../print/sheet";

type SlipData = NonNullable<Awaited<ReturnType<typeof loadSlip>>>;
const number = /^-?\d+(\.\d+)?$/;

/** One salary slip: every figure of the Excel, what was taken here, what is paid and what is still owed. */
export function Slip({ l, user }: { l: SlipData; user: CurrentUser }) {
  const w = (t: typeof EN) => t.salary.print;
  const paidOn = l.paid.at(-1)?.transaction.date;
  return (
    <PrintSheet user={user} company={l.sheet.company} title={(t) => w(t).slip} sub={<p className="text-[17px] font-[680]">{fmtPeriod(l.sheet.period, "en")}<span dir="rtl" lang="ar" className="block text-[14px] font-[560]">{fmtPeriod(l.sheet.period, "ar")}</span></p>}>
      <Facts items={[
        [(t) => t.docs.kinds.drivers, `${l.driver.fullNameEn}${l.driver.fullNameAr ? ` · ${l.driver.fullNameAr}` : ""}`], [(t) => w(t).driverNumber, <span key="n" className="num">{driverNumber(l.driver.number)}</span>],
        [(t) => t.drivers.fields.iqamaNumber, l.driver.iqamaNumber], [(t) => t.drivers.fields.iban, l.driver.iban ? <span key="i" className="num">{l.driver.iban}</span> : null],
      ]} />
      {l.rows.map((r) => (
        <section key={r.id} className="mt-6">
          <h2 className="mb-2 text-[14.5px] font-[680]"><Both of={(t) => w(t).fromExcel} /></h2>
          <dl className="grid grid-cols-3 gap-x-6">{(r.cells as unknown as { h: string; v: string }[]).filter((c) => c.v !== "" && c.v !== "0").map((c, i) => <div key={i} className="flex justify-between gap-3 border-b border-[#d9dbdf] py-1 text-[12.5px]"><dt className="text-[#5b606b]" dir="auto">{c.h}</dt><dd dir="auto" className="text-end font-[620]">{number.test(c.v) && c.v.length < 14 ? <Sar v={Number(c.v)} /> : c.v}</dd></div>)}</dl>
        </section>
      ))}
      <div className="mt-7"><Table head={[{ of: (t) => t.salary.sumPay }, { of: (t) => t.common.amount, end: true }]} rows={[
        [<Both key="a" of={(t) => w(t).net} />, <Sar key="b" v={Number(l.net)} />],
        ...l.parts.filter(() => Number(l.take) > 0).map((p) => { const x = l.loans.find((y) => y.id === p.loanId); return [<span key="a"><Both of={(t) => w(t).takenFor} />: {x ? `${EN.labels.loan[x.type]} · ${AR.labels.loan[x.type]}${x.reason ? ` (${x.reason})` : ""}` : `${EN.money.borrowedOpen} · ${AR.money.borrowedOpen}`}</span>, <Sar key="b" v={-Number(p.amount)} />]; }),
        ...(Number(l.already ?? 0) ? [[<Both key="a" of={(t) => w(t).already} />, <Sar key="b" v={Number(l.already)} />]] : []),
      ]} foot={[<Both key="a" of={(t) => w(t).pay} />, <Sar key="b" v={Number(l.pay)} />]} /></div>
      <div className="mt-6"><Facts items={[[(t) => w(t).owedBefore, <Sar key="a" v={Number(l.owedBefore)} />], [(t) => w(t).owedAfter, <Sar key="b" v={Number(l.owedAfter)} />], [(t) => w(t).paidOn, paidOn ? fmtDate(paidOn, "en") : null], [(t) => t.salary.approveSubmit, l.sheet.postedByName]]} /></div>
      <div className="mt-6 grid gap-1"><p>{EN.salary.print.received}</p><p dir="rtl" lang="ar">{AR.salary.print.received}</p></div>
      <Signs items={[{ of: (t) => t.costs.company }, { of: (t) => t.costs.driver, name: l.driver.fullNameEn }]} />
    </PrintSheet>
  );
}
