import Link from "next/link";
import { notFound } from "next/navigation";
import { MONEY_ROLES, OPS_ROLES, requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { getI18n } from "@/lib/i18n";
import { D, formatSAR, sum } from "@/lib/money";
import { formatDate, todayUTC } from "@/lib/dates";
import { Badge, Button, Card, Field, LinkButton, Select, Stat, Table } from "@/components/ui";
import { Flash } from "@/components/flash";
import { VehicleFormFields } from "../vehicle-form";
import { addVehicleExpense, assignFromVehicle, updateVehicle } from "../actions";
import { endAssignmentAction } from "../../drivers/actions";

const CATEGORIES = ["MAINTENANCE", "ACCIDENT", "BREAKDOWN", "FUEL", "TYRES", "INSURANCE", "REGISTRATION", "TRAFFIC_FINE", "CLEANING", "OTHER"];
const iso = (d?: Date | null) => (d ? d.toISOString().slice(0, 10) : "");

export default async function VehiclePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const user = await requireUser();
  const { t, label, locale } = await getI18n();
  const { id } = await params;
  const sp = await searchParams;
  const vehicle = await db.vehicle.findFirst({
    where: { id, company: { organizationId: user.organizationId } },
    include: {
      company: true,
      assignments: { include: { driver: { select: { id: true, fullNameEn: true } } }, orderBy: { startDate: "desc" } },
      expenses: { include: { driver: { select: { id: true, fullNameEn: true } }, file: { select: { id: true } } }, orderBy: { date: "desc" } },
    },
  });
  if (!vehicle) notFound();
  const today = todayUTC();
  const canOps = OPS_ROLES.includes(user.role);
  const canMoney = MONEY_ROLES.includes(user.role);
  const open = vehicle.assignments.find((a) => !a.endDate);
  const drivers = await db.driver.findMany({
    where: { company: { organizationId: user.organizationId }, status: { not: "EXITED" } },
    select: { id: true, fullNameEn: true, vehicleAssignments: { where: { endDate: null }, select: { id: true } } },
    orderBy: { fullNameEn: "asc" },
  });
  const freeDrivers = drivers.filter((d) => d.vehicleAssignments.length === 0);
  const total = sum(vehicle.expenses.map((e) => D(e.amount).plus(e.vatAmount)));
  const recovered = sum(vehicle.expenses.map((e) => e.chargeToDriver));
  const thisMonth = iso(today).slice(0, 7);
  const monthCost = sum(vehicle.expenses.filter((e) => iso(e.date).startsWith(thisMonth)).map((e) => D(e.amount).plus(e.vatAmount)));

  return (
    <div className="space-y-6">
      <Flash ok={sp.ok} error={sp.error} />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="num text-2xl font-semibold">{vehicle.plateNumber}</h1>
          <div className="text-sm text-slate-600">{[vehicle.make, vehicle.model, vehicle.year, vehicle.color].filter(Boolean).join(" · ")} · {vehicle.company.code}</div>
        </div>
        <div className="flex items-center gap-2">
          <Badge>{label(vehicle.status)}</Badge>
          <LinkButton href="/vehicles">{t.back}</LinkButton>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-4">
        <Stat label={t.assignedTo} value={open ? <Link href={`/drivers/${open.driver.id}`} className="text-base text-teal-800 hover:underline">{open.driver.fullNameEn}</Link> : "—"} />
        <Stat label={t.totalCost} value={formatSAR(total, locale)} />
        <Stat label={t.vehicleCostMonth} value={formatSAR(monthCost, locale)} />
        <Stat label={t.chargeToDriver} value={formatSAR(recovered, locale)} tone="emerald" />
      </div>

      {canMoney && (
        <form action={addVehicleExpense}>
          <input type="hidden" name="vehicleId" value={vehicle.id} />
          <Card title={t.addExpense} actions={<Button>{t.save}</Button>}>
            <div className="grid gap-4 md:grid-cols-4">
              <Field label={t.date} name="date" type="date" required defaultValue={iso(today)} />
              <Select label={t.category} name="category" options={CATEGORIES.map((c) => ({ value: c, label: label(c) }))} />
              <Field label={`${t.amount} (excl. VAT)`} name="amount" type="number" step="0.01" required />
              <Field label={t.vat} name="vatAmount" type="number" step="0.01" />
              <Field label={t.vendor} name="vendor" placeholder="Workshop name" />
              <Field label={t.description} name="description" />
              <Select label="Driver" name="driverId" defaultValue={open?.driver.id ?? ""} options={[{ value: "", label: "—" }, ...drivers.map((d) => ({ value: d.id, label: d.fullNameEn }))]} />
              <Field label={t.chargeToDriver} name="chargeToDriver" type="number" step="0.01" hint="Goes on the driver's balance" />
              <label className="block">
                <span className="mb-1 block text-xs font-medium text-slate-600">Receipt / photo</span>
                <input type="file" name="file" accept="image/*,.pdf" className="block w-full text-sm" />
              </label>
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="toWorkshop" /> Mark vehicle as in workshop</label>
            </div>
          </Card>
        </form>
      )}

      <Card title={t.expenses}>
        <Table head={[t.date, t.category, t.description, t.vendor, t.amount, t.vat, "Driver", t.chargeToDriver, t.file]} empty={t.none}>
          {vehicle.expenses.map((e) => (
            <tr key={e.id}>
              <td className="px-3 py-2 num">{formatDate(e.date)}</td>
              <td className="px-3 py-2">{label(e.category)}</td>
              <td className="px-3 py-2">{e.description ?? "—"}</td>
              <td className="px-3 py-2">{e.vendor ?? "—"}</td>
              <td className="px-3 py-2 num">{formatSAR(e.amount, locale)}</td>
              <td className="px-3 py-2 num">{formatSAR(e.vatAmount, locale)}</td>
              <td className="px-3 py-2">{e.driver ? <Link className="text-teal-800 hover:underline" href={`/drivers/${e.driver.id}`}>{e.driver.fullNameEn}</Link> : "—"}</td>
              <td className="px-3 py-2 num">{D(e.chargeToDriver).gt(0) ? formatSAR(e.chargeToDriver, locale) : "—"}</td>
              <td className="px-3 py-2">{e.file ? <a className="text-teal-700 underline" target="_blank" href={`/files/${e.file.id}`}>{t.openFile}</a> : "—"}</td>
            </tr>
          ))}
        </Table>
      </Card>

      <Card title={t.assignedTo}>
        <Table head={["Driver", t.joinDate, t.exitDate, t.dailyRent, ""]} empty={t.none}>
          {vehicle.assignments.map((a) => (
            <tr key={a.id}>
              <td className="px-3 py-2"><Link className="text-teal-800 hover:underline" href={`/drivers/${a.driver.id}`}>{a.driver.fullNameEn}</Link></td>
              <td className="px-3 py-2 num">{formatDate(a.startDate)}</td>
              <td className="px-3 py-2 num">{a.endDate ? formatDate(a.endDate) : "—"}</td>
              <td className="px-3 py-2 num">{a.dailyRent ? formatSAR(a.dailyRent, locale) : "—"}</td>
              <td className="px-3 py-2">
                {!a.endDate && canOps && (
                  <form action={endAssignmentAction} className="flex items-end gap-2">
                    <input type="hidden" name="assignmentId" value={a.id} />
                    <input type="hidden" name="back" value={`/vehicles/${vehicle.id}`} />
                    <input type="date" name="endDate" required defaultValue={iso(today)} className="rounded border border-slate-300 px-2 py-1 text-sm" />
                    <Button variant="secondary">{t.endAssignment}</Button>
                  </form>
                )}
              </td>
            </tr>
          ))}
        </Table>
        {canOps && !open && vehicle.status === "AVAILABLE" && (
          <form action={assignFromVehicle} className="mt-4 grid items-end gap-3 md:grid-cols-4">
            <input type="hidden" name="vehicleId" value={vehicle.id} />
            <Select label="Driver" name="driverId" required options={freeDrivers.map((d) => ({ value: d.id, label: d.fullNameEn }))} />
            <Field label={t.joinDate} name="startDate" type="date" required defaultValue={iso(today)} />
            <Field label={t.dailyRent} name="dailyRent" type="number" step="0.01" defaultValue={vehicle.dailyRent?.toString()} />
            <Button>{t.assignVehicle}</Button>
          </form>
        )}
      </Card>

      <form action={updateVehicle}>
        <input type="hidden" name="id" value={vehicle.id} />
        <Card title={t.edit} actions={canOps ? <Button>{t.save}</Button> : undefined}>
          <VehicleFormFields vehicle={vehicle} />
        </Card>
      </form>
    </div>
  );
}
