import "server-only";
import type { CurrentUser } from "../auth";
import { db } from "../db";
import { dueFor } from "../ledger";
import { driverNumber } from "../driver-number";

export async function loadRuns(user: CurrentUser) {
  const runs = await db.payrollRun.findMany({
    where: { company: { organizationId: user.organizationId } }, orderBy: [{ period: "desc" }, { createdAt: "desc" }],
    include: { company: { select: { code: true } }, lines: { select: { driverId: true, grossEarnings: true, totalDeductions: true, net: true } } },
  });
  return runs.map((r) => {
    const add = (k: "grossEarnings" | "totalDeductions" | "net") => r.lines.reduce((a, l) => a + Math.round(Number(l[k]) * 100), 0) / 100;
    return { id: r.id, period: r.period, company: r.company.code, status: r.status, ok: r.reconciled, drivers: r.lines.length, unlinked: r.lines.filter((l) => !l.driverId).length, earned: add("grossEarnings"), off: add("totalDeductions"), net: add("net") };
  });
}

/** Drivers who get money now: approved salaries as they were decided, or a pay account above zero. */
export async function loadUnpaid(user: CurrentUser) {
  const drivers = await db.driver.findMany({ where: { company: { organizationId: user.organizationId } }, orderBy: { fullNameEn: "asc" }, select: { id: true, number: true, fullNameEn: true, fullNameAr: true, photoFileId: true, iban: true, bankName: true, payMethod: true } });
  const b = await dueFor(drivers.map((d) => d.id));
  return drivers.map((d) => ({ id: d.id, name: d.fullNameEn, nameAr: d.fullNameAr, photoId: d.photoFileId, number: driverNumber(d.number), iban: d.iban, bank: d.bankName, how: d.payMethod, pay: Number(b.get(d.id)!.pay) })).filter((d) => d.pay > 0);
}
export type Unpaid = Awaited<ReturnType<typeof loadUnpaid>>[number];

type Deductions = { penalties?: Record<string, number>; cashHeld?: number; carRent?: number; carRentDays?: number; supervisor?: number; loans?: { amount: number }[] };
type Metrics = { completedOrders?: number; isActive?: boolean | null; workingDays?: number | null; distanceKm?: number | null };

export async function loadRun(user: CurrentUser, id: string) {
  const r = await db.payrollRun.findFirst({
    where: { id, company: { organizationId: user.organizationId } },
    include: { company: { select: { code: true, nameEn: true, nameAr: true } }, importBatch: { select: { fileId: true } }, lines: { include: { driver: { select: { id: true, fullNameEn: true, fullNameAr: true, photoFileId: true } } } } },
  });
  if (!r) return null;
  const totals = (r.totals ?? {}) as { checks?: { name: string; report: number; ours: number; ok: boolean }[] };
  return {
    id: r.id, period: r.period, status: r.status, ok: r.reconciled, company: r.company, fileId: r.importBatch?.fileId ?? null, checks: totals.checks ?? [],
    lines: r.lines.map((l) => {
      const m = l.metrics as Metrics;
      const d = l.deductions as Deductions;
      return {
        id: l.id, externalId: l.externalId, driver: l.driver ? { id: l.driver.id, name: l.driver.fullNameEn, nameAr: l.driver.fullNameAr, photoId: l.driver.photoFileId } : null,
        orders: m.completedOrders ?? 0, active: m.isActive ?? null, days: m.workingDays ?? null, km: m.distanceKm ?? null, gross: Number(l.grossEarnings),
        penalties: Math.abs(Object.values(d.penalties ?? {}).reduce((a, v) => a + v, 0)), cash: Math.abs(d.cashHeld ?? 0), rent: Math.abs(d.carRent ?? 0), rentDays: d.carRentDays ?? 0, fines: Math.abs(d.supervisor ?? 0),
        loans: (d.loans ?? []).reduce((a, x) => a + x.amount, 0), net: Number(l.net), warnings: (l.warnings ?? []) as string[],
      };
    }).sort((a, b) => Number(Boolean(a.driver)) - Number(Boolean(b.driver)) || b.net - a.net),
  };
}
export type RunFile = NonNullable<Awaited<ReturnType<typeof loadRun>>>;
