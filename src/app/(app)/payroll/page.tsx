import Link from "next/link";
import { db } from "@/lib/db";
import { MONEY_ROLES, requireUser } from "@/lib/auth";
import { getI18n } from "@/lib/i18n";
import { D, formatSAR, sum } from "@/lib/money";
import { Badge, Button, Card, Field, Select, Table, statusTone } from "@/components/ui";
import { Flash } from "@/components/flash";
import { importReportAction } from "./actions";

export default async function PayrollPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const user = await requireUser();
  const { t, label, locale } = await getI18n();
  const sp = await searchParams;
  const [runs, companies] = await Promise.all([
    db.payrollRun.findMany({
      where: { company: { organizationId: user.organizationId } },
      include: { company: { select: { code: true } }, platform: { select: { name: true } }, lines: { select: { net: true, grossEarnings: true, driverId: true } } },
      orderBy: [{ period: "desc" }, { createdAt: "desc" }],
    }),
    db.company.findMany({ where: { organizationId: user.organizationId }, orderBy: { code: "asc" } }),
  ]);

  return (
    <div className="space-y-6">
      <Flash ok={sp.ok} error={sp.error} />
      <h1 className="text-2xl font-semibold">{t.payroll}</h1>

      {MONEY_ROLES.includes(user.role) && (
        <form action={importReportAction}>
          <Card title={`${t.importReport}: HungerStation`} actions={<Button>{t.uploadFile}</Button>}>
            <div className="grid gap-4 md:grid-cols-3">
              <Select label={t.company} name="companyId" required options={companies.map((c) => ({ value: c.id, label: `${c.code} · ${c.nameEn}` }))} />
              <label className="block">
                <span className="mb-1 block text-xs font-medium text-slate-600">HungerStation salary file (.xlsx)</span>
                <input type="file" name="file" accept=".xlsx" required className="block w-full text-sm" />
              </label>
              <Field label={t.period} name="period" type="month" hint="Leave empty to read it from the file" />
            </div>
            <p className="mt-3 text-xs text-slate-500">The file is checked against HungerStation&apos;s own totals before anything is posted. Driver balances change only when you approve.</p>
          </Card>
        </form>
      )}

      <Card title={t.runs}>
        <Table head={[t.period, t.company, t.platform, t.drivers, t.gross, t.net, t.reconciled, t.status]} empty={t.none}>
          {runs.map((r) => {
            const unlinked = r.lines.filter((l) => !l.driverId).length;
            return (
              <tr key={r.id} className="hover:bg-slate-50">
                <td className="px-3 py-2"><Link href={`/payroll/${r.id}`} className="num font-medium text-teal-800 hover:underline">{r.period}</Link></td>
                <td className="px-3 py-2">{r.company.code}</td>
                <td className="px-3 py-2">{r.platform.name}</td>
                <td className="px-3 py-2 num">{r.lines.length}{unlinked ? <span className="text-xs text-amber-700"> ({unlinked} unlinked)</span> : null}</td>
                <td className="px-3 py-2 num">{formatSAR(sum(r.lines.map((l) => l.grossEarnings)), locale)}</td>
                <td className="px-3 py-2 num">{formatSAR(sum(r.lines.map((l) => D(l.net))), locale)}</td>
                <td className="px-3 py-2">{r.reconciled ? <Badge className="bg-emerald-100 text-emerald-800">{t.reconciled}</Badge> : <Badge className="bg-red-100 text-red-800">{t.notReconciled}</Badge>}</td>
                <td className="px-3 py-2"><Badge className={statusTone[r.status]}>{label(r.status)}</Badge></td>
              </tr>
            );
          })}
        </Table>
      </Card>
    </div>
  );
}
