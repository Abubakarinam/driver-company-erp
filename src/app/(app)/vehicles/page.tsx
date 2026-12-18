import Link from "next/link";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { getI18n } from "@/lib/i18n";
import { D, formatSAR } from "@/lib/money";
import { daysBetween, formatDate, todayUTC } from "@/lib/dates";
import { Badge, Card, LinkButton, Table } from "@/components/ui";
import { Flash } from "@/components/flash";

const vehicleTone: Record<string, string> = {
  AVAILABLE: "bg-sky-100 text-sky-800", ASSIGNED: "bg-emerald-100 text-emerald-800", IN_WORKSHOP: "bg-amber-100 text-amber-800",
  OUT_OF_SERVICE: "bg-red-100 text-red-800", SOLD: "bg-slate-200 text-slate-600",
};

export default async function VehiclesPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const user = await requireUser();
  const { t, label, locale } = await getI18n();
  const sp = await searchParams;
  const today = todayUTC();
  const vehicles = await db.vehicle.findMany({
    where: { company: { organizationId: user.organizationId } },
    include: {
      company: { select: { code: true } },
      assignments: { where: { endDate: null }, include: { driver: { select: { id: true, fullNameEn: true } } } },
    },
    orderBy: { plateNumber: "asc" },
  });
  const costs = await db.vehicleExpense.groupBy({ by: ["vehicleId"], where: { vehicleId: { in: vehicles.map((v) => v.id) } }, _sum: { amount: true, vatAmount: true } });
  const costOf = (id: string) => {
    const c = costs.find((x) => x.vehicleId === id);
    return D(c?._sum.amount).plus(D(c?._sum.vatAmount));
  };
  const soon = (d: Date | null) => d && daysBetween(today, d) <= 30;

  return (
    <div className="space-y-6">
      <Flash ok={sp.ok} error={sp.error} />
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">{t.vehicles}</h1>
        <LinkButton href="/vehicles/new" variant="primary">+ {t.add}</LinkButton>
      </div>
      <Card title={`${vehicles.length} ${t.vehicles}`}>
        <Table head={[t.plate, t.makeModel, t.company, t.status, t.assignedTo, t.dailyRent, t.registrationExpiry, t.insuranceExpiry, t.totalCost]} empty={t.none}>
          {vehicles.map((v) => (
            <tr key={v.id} className="hover:bg-slate-50">
              <td className="px-3 py-2"><Link href={`/vehicles/${v.id}`} className="num font-medium text-teal-800 hover:underline">{v.plateNumber}</Link></td>
              <td className="px-3 py-2">{[v.make, v.model, v.year].filter(Boolean).join(" ") || "—"}</td>
              <td className="px-3 py-2">{v.company.code}</td>
              <td className="px-3 py-2"><Badge className={vehicleTone[v.status]}>{label(v.status)}</Badge></td>
              <td className="px-3 py-2">{v.assignments[0] ? <Link className="text-teal-800 hover:underline" href={`/drivers/${v.assignments[0].driver.id}`}>{v.assignments[0].driver.fullNameEn}</Link> : "—"}</td>
              <td className="px-3 py-2 num">{v.dailyRent ? formatSAR(v.dailyRent, locale) : "—"}</td>
              <td className={`px-3 py-2 num ${soon(v.registrationExpiry) ? "font-medium text-red-700" : ""}`}>{formatDate(v.registrationExpiry)}</td>
              <td className={`px-3 py-2 num ${soon(v.insuranceExpiry) ? "font-medium text-red-700" : ""}`}>{formatDate(v.insuranceExpiry)}</td>
              <td className="px-3 py-2 num">{formatSAR(costOf(v.id), locale)}</td>
            </tr>
          ))}
        </Table>
      </Card>
    </div>
  );
}
