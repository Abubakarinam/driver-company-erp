import Link from "next/link";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { getI18n } from "@/lib/i18n";
import { getBalancesFor } from "@/lib/ledger";
import { D, formatSAR, sum } from "@/lib/money";
import { daysBetween, formatDate, todayUTC } from "@/lib/dates";
import { EXPIRING_TYPES, expiryState } from "@/lib/documents";
import { Badge, Card, Notice, Stat, Table, statusTone } from "@/components/ui";

export default async function Dashboard({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const user = await requireUser();
  const { t, label, locale } = await getI18n();
  const sp = await searchParams;
  const org = user.organizationId;
  const today = todayUTC();
  const monthStart = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), 1));

  const [drivers, docs, companies, vehicleCost, lastRuns, vehicles] = await Promise.all([
    db.driver.findMany({ where: { company: { organizationId: org } }, select: { id: true, fullNameEn: true, status: true, needsReview: true, company: { select: { code: true } } } }),
    db.driverDocument.findMany({
      where: { driver: { company: { organizationId: org }, status: { not: "EXITED" } }, type: { in: EXPIRING_TYPES } },
      select: { id: true, type: true, expiryDate: true, driver: { select: { id: true, fullNameEn: true } } },
    }),
    db.company.findMany({ where: { organizationId: org }, orderBy: { code: "asc" } }),
    db.vehicleExpense.aggregate({ where: { company: { organizationId: org }, date: { gte: monthStart } }, _sum: { amount: true, vatAmount: true } }),
    db.payrollRun.findMany({ where: { company: { organizationId: org } }, include: { company: { select: { code: true } }, platform: { select: { name: true } } }, orderBy: { createdAt: "desc" }, take: 5 }),
    db.vehicle.findMany({ where: { company: { organizationId: org }, status: { not: "SOLD" } }, select: { id: true, plateNumber: true, registrationExpiry: true, insuranceExpiry: true, status: true } }),
  ]);
  const balances = await getBalancesFor(drivers.map((d) => d.id));
  const all = [...balances.entries()];
  const owedByDrivers = sum(all.map(([, b]) => (b.net.lt(0) ? b.net.neg() : D(0))));
  const owedToDrivers = sum(all.map(([, b]) => (b.current.gt(0) ? b.current : D(0))));
  const loansOpen = sum(all.map(([, b]) => b.loan.neg()));
  const states = docs.map((d) => ({ d, s: expiryState(d.type, d.expiryDate, today) }));
  const expired = states.filter((x) => x.s === "expired");
  const soon = states.filter((x) => x.s === "soon");
  const noExpiry = states.filter((x) => x.s === "missing").length;
  const active = drivers.filter((d) => d.status === "ACTIVE").length;
  const review = drivers.filter((d) => d.needsReview).length;
  const worst = all
    .filter(([, b]) => b.net.lt(0))
    .sort((a, b) => a[1].net.comparedTo(b[1].net))
    .slice(0, 8)
    .map(([id, b]) => ({ d: drivers.find((x) => x.id === id)!, b }));
  const vehicleAlerts = vehicles.flatMap((v) => [
    ...(v.registrationExpiry && daysBetween(today, v.registrationExpiry) <= 30 ? [{ v, what: t.registrationExpiry, date: v.registrationExpiry }] : []),
    ...(v.insuranceExpiry && daysBetween(today, v.insuranceExpiry) <= 30 ? [{ v, what: t.insuranceExpiry, date: v.insuranceExpiry }] : []),
  ]);
  const licenceAlerts = companies.filter((c) => c.tgaLicenseExpiry && daysBetween(today, c.tgaLicenseExpiry) <= 120);

  return (
    <div className="space-y-6">
      {sp.denied && <Notice tone="red">{t.denied}</Notice>}
      <div>
        <h1 className="text-2xl font-semibold">{t.dashboard}</h1>
        <p className="text-sm text-slate-500">{formatDate(today)} · {companies.map((c) => c.code).join(", ")}</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label={t.activeDrivers} value={`${active} / ${drivers.length}`} href="/drivers?status=ACTIVE" />
        <Stat label={t.docsExpired} value={expired.length} tone={expired.length ? "red" : "emerald"} href="/documents?show=expired" />
        <Stat label={t.docsExpiring} value={soon.length} tone={soon.length ? "amber" : "emerald"} href="/documents?show=soon" />
        <Stat label={t.needsReview} value={review} tone={review ? "amber" : "slate"} href="/drivers?review=1" />
        <Stat label={t.driversOwing} value={formatSAR(owedByDrivers, locale)} tone="red" href="/drivers" />
        <Stat label={t.companyOwing} value={formatSAR(owedToDrivers, locale)} tone="emerald" href="/drivers" />
        <Stat label={t.openLoans} value={formatSAR(loansOpen, locale)} tone="amber" href="/drivers" />
        <Stat label={t.vehicleCostMonth} value={formatSAR(D(vehicleCost._sum.amount).plus(D(vehicleCost._sum.vatAmount)), locale)} href="/vehicles" />
      </div>

      {licenceAlerts.map((c) => (
        <Notice key={c.id} tone={daysBetween(today, c.tgaLicenseExpiry!) < 0 ? "red" : "amber"}>
          {c.code}: TGA licence {c.tgaLicenseNumber} expires on {formatDate(c.tgaLicenseExpiry)} ({daysBetween(today, c.tgaLicenseExpiry!)} days). All driver cards depend on it.
        </Notice>
      ))}

      <div className="grid gap-6 lg:grid-cols-2">
        <Card title={t.attention}>
          {noExpiry > 0 && (
            <div className="mb-3">
              <Notice tone="sky">
                <Link href="/documents?show=missing" className="underline">{noExpiry} documents</Link> have no expiry date yet, so they cannot warn you. Open each driver&apos;s documents and add the dates.
              </Notice>
            </div>
          )}
          <Table head={[t.name, t.documentType, t.expiryDate, t.status]} empty={t.none}>
            {[...expired, ...soon]
              .sort((a, b) => (a.d.expiryDate?.getTime() ?? 0) - (b.d.expiryDate?.getTime() ?? 0))
              .slice(0, 12)
              .map(({ d, s }) => (
                <tr key={d.id}>
                  <td className="px-3 py-2"><Link className="text-teal-800 hover:underline" href={`/drivers/${d.driver.id}?tab=documents`}>{d.driver.fullNameEn}</Link></td>
                  <td className="px-3 py-2">{label(d.type)}</td>
                  <td className="px-3 py-2 num">{formatDate(d.expiryDate)}</td>
                  <td className="px-3 py-2"><Badge className={s === "expired" ? "bg-red-100 text-red-800" : "bg-amber-100 text-amber-800"}>{s === "expired" ? t.expired : t.expiringSoon}</Badge></td>
                </tr>
              ))}
            {vehicleAlerts.map(({ v, what, date }) => (
              <tr key={`${v.id}-${what}`}>
                <td className="px-3 py-2"><Link className="num text-teal-800 hover:underline" href={`/vehicles/${v.id}`}>{v.plateNumber}</Link></td>
                <td className="px-3 py-2">{what}</td>
                <td className="px-3 py-2 num">{formatDate(date)}</td>
                <td className="px-3 py-2"><Badge className={date < today ? "bg-red-100 text-red-800" : "bg-amber-100 text-amber-800"}>{date < today ? t.expired : t.expiringSoon}</Badge></td>
              </tr>
            ))}
          </Table>
        </Card>

        <Card title={t.driversOwing}>
          <Table head={[t.name, t.payBalance, t.loansOutstanding, t.netPosition]} empty={t.none}>
            {worst.map(({ d, b }) => (
              <tr key={d.id}>
                <td className="px-3 py-2"><Link className="text-teal-800 hover:underline" href={`/drivers/${d.id}?tab=money`}>{d.fullNameEn}</Link> <Badge className={statusTone[d.status]}>{label(d.status)}</Badge></td>
                <td className="px-3 py-2 num">{formatSAR(b.current, locale)}</td>
                <td className="px-3 py-2 num">{formatSAR(b.loan.neg(), locale)}</td>
                <td className="px-3 py-2 num font-medium text-red-700">{formatSAR(b.net, locale)}</td>
              </tr>
            ))}
          </Table>
        </Card>
      </div>

      <Card title={t.runs}>
        <Table head={[t.period, t.company, t.platform, t.status, t.reconciled]} empty={t.none}>
          {lastRuns.map((r) => (
            <tr key={r.id}>
              <td className="px-3 py-2"><Link className="num text-teal-800 hover:underline" href={`/payroll/${r.id}`}>{r.period}</Link></td>
              <td className="px-3 py-2">{r.company.code}</td>
              <td className="px-3 py-2">{r.platform.name}</td>
              <td className="px-3 py-2"><Badge className={statusTone[r.status]}>{label(r.status)}</Badge></td>
              <td className="px-3 py-2">{r.reconciled ? "✓" : "✗"}</td>
            </tr>
          ))}
        </Table>
      </Card>
    </div>
  );
}
