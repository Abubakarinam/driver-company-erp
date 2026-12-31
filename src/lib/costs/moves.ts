/** Joining and leaving, step by step, and the final account of a driver who leaves. */
import { Prisma } from "@prisma/client";
import { audit } from "../audit";
import type { CashActor } from "../cash";
import { daysBetween, isoDay, todayUTC } from "../dates";
import { db } from "../db";
import { loadLists } from "../lists-db";
import { UserError } from "../errors";
import { driverIn, dueFor, getBalances, type Balances } from "../ledger";
import { mergeList } from "../lists";
import { D } from "../money";
import { owedNow } from "../salary/service";

export interface Task { key: string; label: string; labelAr: string; by: string | null; at: string | null }
export const JOIN_WAYS = ["TRANSFER", "VISA", "FREELANCE", "LOCAL"] as const;
export const LEAVE_WAYS = ["TRANSFER", "FINAL_EXIT", "RESIGNED", "CONTRACT_END", "ENDED"] as const;

export async function startMove(actor: CashActor, i: { driverId: string; kind: "JOIN" | "LEAVE"; way: string; date: Date; otherCompany?: string | null; reference?: string | null; transferNo?: number | null; iqamaExpiry?: Date | null; note?: string | null }) {
  return db.$transaction(async (tx) => {
    const d = await driverIn(tx, i.driverId, actor.organizationId);
    if (await tx.driverMove.count({ where: { driverId: d.id, kind: i.kind, closedAt: null } })) throw new UserError("moveOpen", { name: d.fullNameEn });
    const stored = await tx.listItem.findMany({ where: { organizationId: actor.organizationId, list: i.kind } });
    const skip = i.way === "FREELANCE" ? ["TRANSFER", "INSURANCE", "TGA"] : i.way === "LOCAL" ? ["TRANSFER"] : [];
    const tasks: Task[] = mergeList(i.kind, stored).filter((x) => x.on && !skip.includes(x.key)).map((x) => ({ key: x.key, label: x.en, labelAr: x.ar, by: null, at: null }));
    const m = await tx.driverMove.create({
      data: {
        driverId: d.id, kind: i.kind, way: i.way, date: i.date, otherCompany: i.otherCompany || null, reference: i.reference || null, transferNo: i.way === "TRANSFER" ? (i.transferNo ?? null) : null,
        iqamaLeft: i.iqamaExpiry ? daysBetween(i.date, i.iqamaExpiry) : null, tasks: tasks as unknown as Prisma.InputJsonValue, note: i.note || null, createdBy: actor.userId,
      },
    });
    if (i.kind === "JOIN") {
      await tx.driver.update({ where: { id: d.id }, data: { joinDate: i.date, kind: i.way === "FREELANCE" ? "FREELANCER" : "KAFALA" } });
      if (i.iqamaExpiry) {
        const doc = await tx.driverDocument.findFirst({ where: { driverId: d.id, type: "IQAMA", replacedAt: null } });
        if (!doc) await tx.driverDocument.create({ data: { driverId: d.id, type: "IQAMA", expiryDate: i.iqamaExpiry } });
        else if (!doc.expiryDate) await tx.driverDocument.update({ where: { id: doc.id }, data: { expiryDate: i.iqamaExpiry } });
      }
    }
    await audit(tx, { ...actor, action: i.kind === "JOIN" ? "join" : "leave", entity: "Driver", entityId: d.id, data: { name: d.fullNameEn } });
    return m;
  });
}

export async function tickTask(actor: CashActor, moveId: string, key: string, on: boolean) {
  await db.$transaction(async (tx) => {
    const m = await tx.driverMove.findFirst({ where: { id: moveId, driver: { company: { organizationId: actor.organizationId } } } });
    if (!m || m.closedAt) throw new UserError("generic");
    await tx.$queryRaw`SELECT id FROM "DriverMove" WHERE id = ${moveId} FOR UPDATE`;
    const now = await tx.driverMove.findUniqueOrThrow({ where: { id: moveId } });
    const tasks = (now.tasks as unknown as Task[]).map((t) => (t.key === key ? { ...t, by: on ? actor.name : null, at: on ? new Date().toISOString() : null } : t));
    await tx.driverMove.update({ where: { id: moveId }, data: { tasks: tasks as unknown as Prisma.InputJsonValue } });
  });
}

export interface Settlement {
  /** Approved salary and anything else the company still has to pay. */
  gets: string;
  owes: string;
  /** Above zero: the company pays. Below zero: the driver pays. */
  result: string;
  gear: { label: string; quantity: number; value: string | null }[];
  car: string | null;
  /** Costs the company carried for this driver, for information. */
  carried: { label: string; date: string; amount: string; until: string | null }[];
}

export async function settlementOf(driverId: string): Promise<Settlement> {
  const [b, owed, gear, car, costs] = await Promise.all([
    getBalances(driverId), owedNow(db, driverId), db.driverGear.findMany({ where: { driverId, returnedAt: null }, orderBy: { givenAt: "asc" } }),
    db.vehicleAssignment.findFirst({ where: { driverId, endDate: null }, include: { vehicle: { select: { plateNumber: true } } } }),
    db.driverCost.findMany({ where: { driverId, voidedAt: null, companyPart: { gt: 0 } }, orderBy: { date: "asc" } }),
  ]);
  const due = (await dueFor([driverId], new Map<string, Balances>([[driverId, b]]))).get(driverId)!;
  const owes = owed.loans.reduce((a, l) => a.plus(l.left), owed.current);
  return {
    gets: due.pay.toFixed(2), owes: owes.toFixed(2), result: due.pay.minus(owes).toFixed(2), car: car?.vehicle.plateNumber ?? null,
    gear: gear.map((g) => ({ label: g.label, quantity: g.quantity, value: g.value ? D(g.value).toFixed(2) : null })),
    carried: costs.map((c) => ({ label: c.label, date: isoDay(c.date), amount: D(c.companyPart).toFixed(2), until: c.coversTo ? isoDay(c.coversTo) : null })),
  };
}

/** Closes joining or leaving. A driver cannot leave with a car; the final account is kept as it was on that day. */
export async function closeMove(actor: CashActor, moveId: string) {
  const m = await db.driverMove.findFirst({ where: { id: moveId, driver: { company: { organizationId: actor.organizationId } } }, include: { driver: true } });
  if (!m || m.closedAt) throw new UserError("generic");
  const s = m.kind === "LEAVE" ? await settlementOf(m.driverId) : null;
  if (s?.car) throw new UserError("leaverHasCar", { name: m.driver.fullNameEn, plate: s.car });
  // Steps the company marked as a must have to be ticked first.
  const must = (await loadLists(actor.organizationId))[m.kind as "JOIN" | "LEAVE"].filter((x) => x.on && x.must).map((x) => x.key);
  const open = (m.tasks as unknown as Task[]).filter((x) => must.includes(x.key) && !x.at);
  if (open.length) throw new UserError("tasksMust", { what: open.map((x) => x.label).join(", ") });
  const status = m.kind === "LEAVE" ? "EXITED" : "ACTIVE";
  await db.$transaction(async (tx) => {
    await tx.driverMove.update({ where: { id: m.id }, data: { closedAt: new Date(), closedBy: actor.name, settlement: (s ?? undefined) as unknown as Prisma.InputJsonValue } });
    if (m.driver.status !== status) {
      await tx.driver.update({ where: { id: m.driverId }, data: { status, exitDate: m.kind === "LEAVE" ? (m.date > todayUTC() ? todayUTC() : m.date) : null } });
      await tx.driverStatusChange.create({ data: { driverId: m.driverId, fromStatus: m.driver.status, toStatus: status, changedBy: actor.userId } });
    }
    if (m.kind === "LEAVE") await tx.accountUse.updateMany({ where: { driverId: m.driverId, endDate: null }, data: { endDate: m.date } });
    await audit(tx, { ...actor, action: m.kind === "JOIN" ? "joined" : "left", entity: "Driver", entityId: m.driverId, data: { name: m.driver.fullNameEn } });
  });
}
