import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { loadDriver } from "@/lib/drivers/view";
import { fmtDate } from "@/lib/format";
import { Both, EN, PrintSheet, Sar, Signs, Table } from "@/components/print/sheet";

export const metadata = { title: "Driver account" };

export default async function AccountPrint({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser("money.view");
  const d = await loadDriver(user, (await params).id);
  if (!d?.money) notFound();
  const rows = d.money.statement.filter((r) => r.undone === null).reverse();
  return (
    <PrintSheet user={user} company={{ nameEn: d.company.name, nameAr: d.company.nameAr, crNumber: d.company.cr }} title={(t) => t.print.driverAccount} sub={<><b className="text-[16px]">{d.name}</b><br /><span dir="rtl">{d.nameAr}</span><br /><span className="num">{d.iqamaShown}</span></>}>
      <Table
        head={[{ of: (t) => t.money.columns.date }, { of: (t) => t.money.columns.what }, { of: (t) => t.money.columns.change, end: true }, { of: (t) => t.money.columns.balance, end: true }]}
        rows={rows.map((r) => [fmtDate(r.date, "en"), <span key="t" dir="auto">{[EN.labels.tx[r.type], r.text].filter(Boolean).join(" · ")}</span>, <Sar key="c" v={r.change} />, <Sar key="b" v={r.balance} />])}
        foot={["", <Both key="f" of={(t) => t.print.closingBalance} />, "", <Sar key="n" v={d.money.net} />]}
      />
      <Signs items={[{ of: (t) => t.docs.kinds.drivers, name: d.name }, { of: (t) => t.print.manager }]} />
    </PrintSheet>
  );
}
