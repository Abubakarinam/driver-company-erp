import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { isoDay } from "@/lib/dates";
import { db } from "@/lib/db";
import { fmtDate, fmtMoney, ltr } from "@/lib/format";
import { AR, EN, Facts, PrintSheet, Signs } from "@/components/print/sheet";

export const metadata = { title: "Voucher" };

export default async function Voucher({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const e = await db.cashEntry.findFirst({
    where: { id: (await params).id, organizationId: user.organizationId, kind: { not: "REVERSAL" } },
    include: { box: { include: { holder: { select: { id: true, name: true } } } }, driver: { include: { company: true } }, vehicle: { include: { company: true } }, reversedBy: { select: { id: true } } },
  });
  if (!e || (e.box.holderId !== user.id && !user.can("money.view") && !user.can("cash.give"))) notFound();
  const amount = Number(e.amount);
  const lent = e.kind === "DRIVER_BORROWED";
  return (
    <PrintSheet user={user} company={e.driver?.company ?? e.vehicle?.company} title={(t) => (amount < 0 ? t.print.voucher : t.print.voucherIn)} sub={<><span className="num">{e.id.slice(-8).toUpperCase()}</span><br />{fmtDate(isoDay(e.date), "en", "long")}</>}>
      <p className={`my-6 rounded-2xl border-2 border-[#14161b] px-6 py-4 text-[30px] font-[720] ${e.reversedBy ? "line-through" : ""}`}><span className="text-[16px] font-[600]">SAR </span><span className="num tnum">{fmtMoney(Math.abs(amount))}</span></p>
      <Facts items={[
        [(t) => t.docs.kinds.drivers, e.driver ? `${e.driver.fullNameEn}${e.driver.fullNameAr ? ` · ${e.driver.fullNameAr}` : ""}` : null], [(t) => t.drivers.fields.iqamaNumber, e.driver?.iqamaNumber],
        [(t) => t.print.inWords, e.description ?? (lent ? EN.labels.group.drivers : null)], [(t) => t.docs.kinds.cars, e.vehicle ? ltr(e.vehicle.plateNumber) : null],
      ]} />
      {lent ? <div className="mt-6 grid gap-1"><p>{EN.print.borrowReceipt}</p><p dir="rtl" lang="ar">{AR.print.borrowReceipt}</p></div> : null}
      <Signs items={[{ of: (t) => t.print.givenBy, name: amount < 0 ? e.box.holder.name : e.driver?.fullNameEn }, { of: (t) => t.print.receivedBy, name: amount < 0 ? e.driver?.fullNameEn : e.box.holder.name }]} />
    </PrintSheet>
  );
}
