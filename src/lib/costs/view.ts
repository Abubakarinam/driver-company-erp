import "server-only";
import type { CurrentUser } from "../auth";
import { currentPeriod, daysBetween, isoDay, todayUTC } from "../dates";
import { db } from "../db";
import { driverNumber } from "../driver-number";
import { settlementOf, type Task } from "./moves";

const include = {
  driver: { select: { id: true, number: true, fullNameEn: true, fullNameAr: true, photoFileId: true, kind: true } }, file: { select: { id: true, mimeType: true } }, agreement: { select: { id: true, mimeType: true } },
  loan: { select: { monthlyInstalment: true, firstDeductionPeriod: true, status: true, transactions: { where: { account: "LOAN" as const }, select: { amount: true } } } },
} as const;

export async function loadCosts(user: CurrentUser, driverId?: string) {
  const list = await db.driverCost.findMany({ where: { company: { organizationId: user.organizationId }, ...(driverId ? { driverId } : {}) }, orderBy: [{ date: "desc" }, { createdAt: "desc" }], take: driverId ? undefined : 600, include });
  const names = new Map((await db.user.findMany({ where: { organizationId: user.organizationId }, select: { id: true, name: true } })).map((u) => [u.id, u.name]));
  const file = (f: { id: string; mimeType: string } | null) => (f ? { id: f.id, pdf: f.mimeType === "application/pdf" } : null);
  return list.map((c) => ({
    id: c.id, driver: { id: c.driver.id, name: c.driver.fullNameEn, nameAr: c.driver.fullNameAr, photoId: c.driver.photoFileId, number: driverNumber(c.driver.number), kind: c.driver.kind }, type: c.type, label: c.label, date: isoDay(c.date),
    total: Number(c.total), company: Number(c.companyPart), driverPart: Number(c.driverPart), other: Number(c.otherPart), otherName: c.otherName, plan: c.plan, months: c.months,
    monthly: c.loan?.monthlyInstalment ? Number(c.loan.monthlyInstalment) : null, first: c.loan?.firstDeductionPeriod ?? null,
    left: c.loan && !c.voidedAt ? Math.max(0, -c.loan.transactions.reduce((a, t) => a + Math.round(Number(t.amount) * 100), 0) / 100) : 0,
    reference: c.reference, from: c.coversFrom ? isoDay(c.coversFrom) : null, to: c.coversTo ? isoDay(c.coversTo) : null, note: c.note, file: file(c.file), agreement: file(c.agreement), cash: Boolean(c.cashEntryId), method: c.method,
    undone: c.voidedAt ? (c.voidReason ?? "") : null, by: c.createdBy ? (names.get(c.createdBy) ?? null) : null,
  }));
}
export type CostView = Awaited<ReturnType<typeof loadCosts>>[number];

/** Kafala drivers whose iqama ends in the next months: the costs that are coming. */
export async function loadComing(user: CurrentUser, months = 3) {
  const today = todayUTC();
  const until = new Date(today.getTime() + months * 31 * 86_400_000);
  const docs = await db.driverDocument.findMany({
    where: { type: "IQAMA", replacedAt: null, expiryDate: { not: null, lte: until }, driver: { company: { organizationId: user.organizationId }, kind: "KAFALA", status: { notIn: ["EXITED"] } } },
    orderBy: { expiryDate: "asc" }, include: { driver: { select: { id: true, fullNameEn: true, fullNameAr: true, photoFileId: true } } },
  });
  return docs.map((d) => ({ id: d.id, driver: { id: d.driver.id, name: d.driver.fullNameEn, nameAr: d.driver.fullNameAr, photoId: d.driver.photoFileId }, expires: isoDay(d.expiryDate!), days: daysBetween(today, d.expiryDate!) }));
}
export type Coming = Awaited<ReturnType<typeof loadComing>>[number];

export async function loadMoves(driverId: string, money: boolean) {
  const list = await db.driverMove.findMany({ where: { driverId }, orderBy: { createdAt: "desc" } });
  const open = list.find((m) => m.kind === "LEAVE" && !m.closedAt);
  const s = open && money ? await settlementOf(driverId) : null;
  return list.map((m) => ({
    id: m.id, kind: m.kind as "JOIN" | "LEAVE", way: m.way, date: isoDay(m.date), otherCompany: m.otherCompany, reference: m.reference, transferNo: m.transferNo, iqamaLeft: m.iqamaLeft, tasks: m.tasks as unknown as Task[],
    note: m.note, closedAt: m.closedAt?.toISOString() ?? null, closedBy: m.closedBy, settlement: m.id === open?.id ? s : null,
  }));
}
export type MoveView = Awaited<ReturnType<typeof loadMoves>>[number];
export { currentPeriod };
