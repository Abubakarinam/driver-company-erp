/**
 * Petty cash. A manager gives money to one person for the month. It counts only after that person confirms it.
 * Everything spent comes off the box, and money for a driver also lands on that driver's own account.
 * At month end the holder counts the cash and a manager closes the month.
 *
 * The box is one running pot of cash per person. A month starts with whatever was left before it,
 * so the holder can keep working in January while December waits to be closed.
 */
import { Prisma, type PaymentMethod, type VehicleExpenseCategory } from "@prisma/client";
import { db } from "../db";
import { audit } from "../audit";
import { D } from "../money";
import { UserError } from "../errors";
import { addMonths, isoDay, isValidPeriod, periodRange, todayUTC } from "../dates";
import { driverIn, giveLoan, loanOutstanding, recordCharge, recordSalaryPayment, repayLoan, reverseTransaction, type Actor, type Tx } from "../ledger";
import { boxTotals, countedTotal, type BoxTotals } from "./totals";

export * from "./totals";

export interface CashActor extends Actor {
  name: string;
  /** May give petty cash and close months. */
  canGive: boolean;
}

export const OFFICE_CATEGORIES = ["SUPPLIES", "FOOD", "BILLS", "GOVERNMENT", "TRANSPORT", "REPAIRS", "OTHER"] as const;

/** Confirmed cash minus spending over some of a person's months. */
async function netCash(client: Tx | typeof db, where: Prisma.CashBoxWhereInput) {
  const [h, e] = await Promise.all([
    client.cashHandover.aggregate({ where: { status: "CONFIRMED", box: where }, _sum: { amount: true } }),
    client.cashEntry.aggregate({ where: { box: where }, _sum: { amount: true } }),
  ]);
  return D(h._sum.amount).plus(D(e._sum.amount));
}

/** Cash this person must have in hand right now. */
export const cashInHand = (holderId: string, client: Tx | typeof db = db) => netCash(client, { holderId });

export async function loadTotals(boxId: string, client: Tx | typeof db = db): Promise<BoxTotals> {
  const box = await client.cashBox.findUniqueOrThrow({
    where: { id: boxId },
    include: {
      handovers: { select: { amount: true, status: true } },
      entries: { select: { kind: true, amount: true, reversedBy: { select: { id: true } } } },
    },
  });
  const opening = await netCash(client, { holderId: box.holderId, period: { lt: box.period } });
  return boxTotals({
    opening,
    handovers: box.handovers,
    entries: box.entries.map((e) => ({ kind: e.kind, amount: e.amount, undone: Boolean(e.reversedBy) })),
  });
}

/** One change at a time per person, so two entries saved at the same moment cannot spend the same money. */
const lockHolder = (tx: Tx, holderId: string) => tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`cash:${holderId}`}))`;

async function boxIn(tx: Tx, actor: Actor, boxId: string) {
  const found = await tx.cashBox.findFirst({ where: { id: boxId, organizationId: actor.organizationId }, select: { holderId: true } });
  if (!found) throw new UserError("boxNotFound");
  await lockHolder(tx, found.holderId);
  return tx.cashBox.findUniqueOrThrow({ where: { id: boxId }, include: { holder: { select: { name: true } } } });
}

const assertOpen = (box: { status: string; period: string }) => {
  if (box.status !== "OPEN") throw new UserError(box.status === "CLOSED" ? "monthClosed" : "monthCounted", { period: box.period });
};

/** The person's box for a month, made when it is first needed. */
export function ensureBox(client: Tx | typeof db, organizationId: string, holderId: string, period: string) {
  return client.cashBox.upsert({
    where: { holderId_period: { holderId, period } },
    update: {},
    create: { organizationId, holderId, period },
  });
}

// ─── Giving and confirming ──────────────────────────────────────────────────

export async function giveCash(
  actor: CashActor,
  input: { toUserId: string; amount: Prisma.Decimal; period: string; date: Date; method: PaymentMethod; note?: string },
) {
  if (!actor.canGive) throw new UserError("denied");
  if (!isValidPeriod(input.period)) throw new UserError("dateRequired");
  return db.$transaction(async (tx) => {
    const to = await tx.user.findFirst({ where: { id: input.toUserId, organizationId: actor.organizationId, active: true } });
    if (!to) throw new UserError("personRequired");
    await lockHolder(tx, to.id);
    const box = await ensureBox(tx, actor.organizationId, to.id, input.period);
    assertOpen(box);
    const h = await tx.cashHandover.create({
      data: {
        organizationId: actor.organizationId, boxId: box.id, fromUserId: actor.userId, toUserId: to.id,
        amount: input.amount, date: input.date, method: input.method, note: input.note || null, status: "PENDING",
      },
    });
    await audit(tx, { ...actor, action: "give", entity: "Cash", entityId: box.id, data: { to: to.name, amount: h.amount.toFixed(2) } });
    return h;
  });
}

export async function askForCash(actor: CashActor, input: { amount: Prisma.Decimal; note?: string }) {
  return db.$transaction(async (tx) => {
    await lockHolder(tx, actor.userId);
    const today = todayUTC();
    const box = await ensureBox(tx, actor.organizationId, actor.userId, isoDay(today).slice(0, 7));
    assertOpen(box);
    const h = await tx.cashHandover.create({
      data: {
        organizationId: actor.organizationId, boxId: box.id, toUserId: actor.userId, amount: input.amount,
        date: today, note: input.note || null, status: "REQUESTED",
      },
    });
    await audit(tx, { ...actor, action: "ask", entity: "Cash", entityId: box.id, data: { amount: h.amount.toFixed(2) } });
    return h;
  });
}

async function handoverIn(tx: Tx, actor: Actor, id: string) {
  const found = await tx.cashHandover.findFirst({ where: { id, organizationId: actor.organizationId }, select: { toUserId: true } });
  if (!found) throw new UserError("boxNotFound");
  await lockHolder(tx, found.toUserId);
  // Read after the lock: another tab may have answered in the meantime.
  return tx.cashHandover.findUniqueOrThrow({
    where: { id },
    include: { box: true, toUser: { select: { name: true } }, fromUser: { select: { name: true } } },
  });
}

export async function answerRequest(actor: CashActor, input: { handoverId: string; approve: boolean; amount?: Prisma.Decimal; note?: string }) {
  if (!actor.canGive) throw new UserError("denied");
  return db.$transaction(async (tx) => {
    const h = await handoverIn(tx, actor, input.handoverId);
    if (h.status !== "REQUESTED") throw new UserError("alreadyAnswered");
    if (input.approve) assertOpen(h.box);
    const amount = input.amount ?? D(h.amount);
    await tx.cashHandover.update({
      where: { id: h.id },
      data: input.approve
        ? { status: "PENDING", fromUserId: actor.userId, amount, date: todayUTC() }
        : { status: "DECLINED", fromUserId: actor.userId, answeredAt: new Date(), answerNote: input.note || null },
    });
    await audit(tx, { ...actor, action: input.approve ? "give" : "decline", entity: "Cash", entityId: h.boxId, data: { to: h.toUser.name, amount: amount.toFixed(2) } });
  });
}

/** Only the person who gets the money can say it arrived. */
export async function confirmCash(actor: CashActor, handoverId: string) {
  return db.$transaction(async (tx) => {
    const h = await handoverIn(tx, actor, handoverId);
    if (h.toUserId !== actor.userId) throw new UserError("onlyReceiver", { name: h.toUser.name });
    if (h.status !== "PENDING") throw new UserError("alreadyAnswered");
    assertOpen(h.box);
    await tx.cashHandover.update({ where: { id: h.id }, data: { status: "CONFIRMED", answeredAt: new Date() } });
    await audit(tx, { ...actor, action: "confirm", entity: "Cash", entityId: h.boxId, data: { from: h.fromUser?.name ?? "", amount: h.amount.toFixed(2) } });
    return h;
  });
}

export async function rejectCash(actor: CashActor, handoverId: string, reason: string) {
  if (!reason) throw new UserError("reasonRequired");
  return db.$transaction(async (tx) => {
    const h = await handoverIn(tx, actor, handoverId);
    if (h.toUserId !== actor.userId) throw new UserError("onlyReceiver", { name: h.toUser.name });
    if (h.status !== "PENDING") throw new UserError("alreadyAnswered");
    await tx.cashHandover.update({ where: { id: h.id }, data: { status: "REJECTED", answeredAt: new Date(), answerNote: reason } });
    await audit(tx, { ...actor, action: "reject", entity: "Cash", entityId: h.boxId, data: { from: h.fromUser?.name ?? "", amount: h.amount.toFixed(2), reason } });
  });
}

/** The manager takes back money that was not confirmed, or the holder withdraws his own request. */
export async function cancelHandover(actor: CashActor, handoverId: string) {
  return db.$transaction(async (tx) => {
    const h = await handoverIn(tx, actor, handoverId);
    const ownRequest = h.status === "REQUESTED" && h.toUserId === actor.userId;
    if (!ownRequest && !(actor.canGive && h.status === "PENDING")) throw new UserError("alreadyAnswered");
    await tx.cashHandover.update({ where: { id: h.id }, data: { status: "CANCELLED", answeredAt: new Date() } });
    await audit(tx, { ...actor, action: "cancel", entity: "Cash", entityId: h.boxId, data: { to: h.toUser.name, amount: h.amount.toFixed(2) } });
  });
}

// ─── Spending ───────────────────────────────────────────────────────────────

export type SpendInput = { amount: Prisma.Decimal; date: Date; description?: string; fileId?: string | null } & (
  | { kind: "DRIVER_BORROWED"; driverId: string; monthlyInstalment?: Prisma.Decimal | null; firstMonth?: string }
  | { kind: "DRIVER_SALARY"; driverId: string; period?: string }
  | { kind: "DRIVER_REPAID"; driverId: string; loanId?: string | null }
  | { kind: "OFFICE"; category: string; driverId?: string }
  | { kind: "VEHICLE"; vehicleId: string; category: VehicleExpenseCategory; chargeDriverId?: string | null; chargeAmount?: Prisma.Decimal | null }
);

/** Records one thing the box was used for, together with its matching entry on the driver or the car. */
export const spend = (actor: CashActor, input: SpendInput) => db.$transaction((tx) => spendIn(tx, actor, input));

/** The same inside a larger change, for example a driver's licence fee paid from the box. */
export async function spendIn(tx: Tx, actor: CashActor, input: SpendInput) {
  if (input.date > todayUTC()) throw new UserError("dateInFuture");
  await lockHolder(tx, actor.userId);
  const period = isoDay(input.date).slice(0, 7);
  const first = await tx.cashBox.findFirst({ where: { holderId: actor.userId }, orderBy: { period: "asc" }, select: { period: true } });
  const start = first?.period ?? isoDay(todayUTC()).slice(0, 7);
  if (period < start) throw new UserError("dateBeforeFirst", { period: start });
  const box = await ensureBox(tx, actor.organizationId, actor.userId, period);
  assertOpen(box);

  const into = input.kind === "DRIVER_REPAID";
  if (!into) {
    const left = await cashInHand(actor.userId, tx);
    if (input.amount.gt(left)) throw new UserError(left.lte(0) ? "noCash" : "notEnoughCash", { left: left.toFixed(2) });
  }

  const link: Pick<Prisma.CashEntryUncheckedCreateInput, "driverId" | "vehicleId" | "transactionId" | "vehicleExpenseId" | "category"> = {};
  const common = { date: input.date, method: "CASH" as const, amount: input.amount };
  let what: string;

  if (input.kind === "OFFICE") {
    if (!input.category) throw new UserError("categoryRequired");
    if (!(OFFICE_CATEGORIES as readonly string[]).includes(input.category) && !(await tx.listItem.count({ where: { organizationId: actor.organizationId, list: "OFFICE", key: input.category } }))) throw new UserError("categoryRequired");
    if (!input.description) throw new UserError("describeIt");
    link.category = input.category;
    if (input.driverId) link.driverId = (await driverIn(tx, input.driverId, actor.organizationId)).id;
    what = input.description;
  } else if (input.kind === "VEHICLE") {
    const v = await tx.vehicle.findFirst({ where: { id: input.vehicleId, company: { organizationId: actor.organizationId } } });
    if (!v) throw new UserError("carRequired");
    const charge = input.chargeAmount ?? D(0);
    if (charge.gt(input.amount)) throw new UserError("chargeTooMuch");
    const driver = charge.gt(0) ? await driverIn(tx, input.chargeDriverId ?? "", actor.organizationId) : null;
    const expense = await tx.vehicleExpense.create({
      data: {
        companyId: v.companyId, vehicleId: v.id, driverId: driver?.id ?? null, date: input.date, category: input.category,
        amount: input.amount, description: input.description || null, chargeToDriver: charge, fileId: input.fileId ?? null, createdBy: actor.userId,
      },
    });
    if (driver) {
      const t = await recordCharge(tx, actor, {
        driverId: driver.id, type: input.category === "TRAFFIC_FINE" ? "TRAFFIC_FINE" : "VEHICLE_DAMAGE", amount: charge, date: input.date,
        description: [v.plateNumber, input.description].filter(Boolean).join(": "), reference: `vehicle-expense:${expense.id}`,
      });
      link.transactionId = t.id;
      link.driverId = driver.id;
    }
    link.vehicleId = v.id;
    link.vehicleExpenseId = expense.id;
    link.category = input.category;
    what = v.plateNumber;
  } else {
    const driver = await driverIn(tx, input.driverId, actor.organizationId);
    link.driverId = driver.id;
    what = driver.fullNameEn;
    if (input.kind === "DRIVER_BORROWED") {
      const { transaction } = await giveLoan(tx, actor, {
        ...common, driverId: driver.id, reason: input.description,
        type: input.monthlyInstalment ? "LOAN" : "ADVANCE",
        monthlyInstalment: input.monthlyInstalment ?? undefined,
        firstDeductionPeriod: input.firstMonth || box.period,
      });
      link.transactionId = transaction.id;
    } else if (input.kind === "DRIVER_SALARY") {
      link.transactionId = (await recordSalaryPayment(tx, actor, { ...common, driverId: driver.id, period: input.period, description: input.description })).id;
    } else if (input.loanId) {
      const loan = await tx.loan.findFirst({ where: { id: input.loanId, driverId: driver.id, status: "ACTIVE" } });
      if (!loan) throw new UserError("loanNotFound");
      const owed = await loanOutstanding(loan.id, tx);
      if (input.amount.gt(owed)) throw new UserError("repayTooMuch", { owed: owed.toFixed(2) });
      const r = await repayLoan(tx, actor, { loanId: loan.id, amount: input.amount, date: input.date, method: "CASH", description: input.description });
      link.transactionId = r!.transaction.id;
    } else {
      link.transactionId = (await recordCharge(tx, actor, { ...common, driverId: driver.id, type: "CASH_HANDED_IN", description: input.description })).id;
    }
  }

  const entry = await tx.cashEntry.create({
    data: {
      organizationId: actor.organizationId, boxId: box.id, kind: input.kind, amount: into ? input.amount : input.amount.neg(),
      date: input.date, description: input.description || null, fileId: input.fileId ?? null, createdById: actor.userId, ...link,
    },
  });
  await audit(tx, { ...actor, action: into ? "cashIn" : "spend", entity: "Cash", entityId: box.id, data: { kind: input.kind, amount: input.amount.toFixed(2), what } });
  return { entry, left: await cashInHand(actor.userId, tx), who: what };
}

/** Undoes an entry on the box, the driver's account and the car together. */
export async function undoEntry(actor: CashActor, entryId: string, reason: string) {
  return db.$transaction(async (tx) => {
    if (await tx.driverCost.count({ where: { cashEntryId: entryId, voidedAt: null } })) throw new UserError("costReverse");
    await undoEntryIn(tx, actor, entryId, reason);
  });
}

export async function undoEntryIn(tx: Tx, actor: CashActor, entryId: string, reason: string) {
  if (!reason) throw new UserError("reasonRequired");
  const found = await tx.cashEntry.findFirst({ where: { id: entryId, organizationId: actor.organizationId } });
  if (!found) throw new UserError("entryNotFound");
  const box = await boxIn(tx, actor, found.boxId);
  if (box.holderId !== actor.userId && !actor.canGive) throw new UserError("notYourBox", { name: box.holder.name });
  assertOpen(box);
  if (["REVERSAL", "DIFFERENCE", "RETURNED"].includes(found.kind)) throw new UserError("cannotReverse");
  if (await tx.cashEntry.count({ where: { reversesId: found.id } })) throw new UserError("alreadyReversed");
  if (found.kind === "DRIVER_REPAID") {
    const left = await cashInHand(box.holderId, tx);
    if (D(found.amount).gt(left)) throw new UserError("notEnoughCash", { left: left.toFixed(2) });
  }
  if (found.transactionId) await reverseTransaction(tx, actor, found.transactionId, reason);
  if (found.vehicleExpenseId) await tx.vehicleExpense.update({ where: { id: found.vehicleExpenseId }, data: { voidedAt: new Date(), voidReason: reason } });
  await tx.cashEntry.create({
    data: {
      organizationId: found.organizationId, boxId: found.boxId, kind: "REVERSAL", amount: D(found.amount).neg(), date: found.date, description: reason,
      driverId: found.driverId, vehicleId: found.vehicleId, reversesId: found.id, createdById: actor.userId,
    },
  });
  await audit(tx, { ...actor, action: "undo", entity: "Cash", entityId: box.id, data: { kind: found.kind, amount: D(found.amount).abs().toFixed(2), reason } });
}

// ─── Closing the month ──────────────────────────────────────────────────────

export type Leftover = "KEEP" | "RETURN";

/** Money has already moved in a later month, so what is in the box now is not only this month's money. */
const usedLater = async (tx: Tx | typeof db, holderId: string, period: string) => {
  const box = { holderId, period: { gt: period } };
  return (await tx.cashEntry.count({ where: { box } })) + (await tx.cashHandover.count({ where: { box, status: "CONFIRMED" } })) > 0;
};

/** The holder counts the cash in the box and sends the month to the manager. */
export async function countBox(actor: CashActor, input: { boxId: string; notes: Record<string, number>; comment?: string; leftover: Leftover }) {
  const counted = countedTotal(input.notes);
  return db.$transaction(async (tx) => {
    const box = await boxIn(tx, actor, input.boxId);
    if (box.holderId !== actor.userId) throw new UserError("notYourBox", { name: box.holder.name });
    assertOpen(box);
    const earlier = await tx.cashBox.findFirst({ where: { holderId: box.holderId, period: { lt: box.period }, status: { not: "CLOSED" } }, orderBy: { period: "asc" } });
    if (earlier) throw new UserError("closeEarlierFirst", { period: earlier.period });
    if (await tx.cashHandover.count({ where: { boxId: box.id, status: { in: ["PENDING", "REQUESTED"] } } })) throw new UserError("answerWaitingCash");
    if (input.leftover === "RETURN" && (await usedLater(tx, box.holderId, box.period))) throw new UserError("usedNextMonth");
    const difference = counted.minus(await cashInHand(box.holderId, tx));
    if (!difference.isZero() && !input.comment) throw new UserError("explainDifference");
    await tx.cashBox.update({
      where: { id: box.id },
      data: {
        status: "COUNTED", countedAmount: counted, countNotes: input.notes, countComment: input.comment || null,
        countedAt: new Date(), difference, leftover: input.leftover,
      },
    });
    await audit(tx, { ...actor, action: "count", entity: "Cash", entityId: box.id, data: { period: box.period, amount: counted.toFixed(2), difference: difference.toFixed(2) } });
  });
}

/** Opens a counted month again: the holder forgot something, or the manager wants a new count. */
export async function reopenBox(actor: CashActor, boxId: string, reason?: string) {
  return db.$transaction(async (tx) => {
    const box = await boxIn(tx, actor, boxId);
    if (box.holderId !== actor.userId && !actor.canGive) throw new UserError("denied");
    if (box.status !== "COUNTED") throw new UserError(box.status === "CLOSED" ? "monthClosed" : "alreadyAnswered", { period: box.period });
    await tx.cashBox.update({
      where: { id: box.id },
      data: { status: "OPEN", countedAmount: null, countNotes: Prisma.DbNull, countedAt: null, difference: null, leftover: null, countComment: reason || null },
    });
    await audit(tx, { ...actor, action: "reopen", entity: "Cash", entityId: box.id, data: { period: box.period, to: box.holder.name } });
  });
}

/** The manager agrees with the count. What is left stays in the box for next month or goes back to the manager. */
export async function closeBox(actor: CashActor, input: { boxId: string; leftover: Leftover }) {
  if (!actor.canGive) throw new UserError("denied");
  return db.$transaction(async (tx) => {
    const box = await boxIn(tx, actor, input.boxId);
    if (box.status !== "COUNTED" || !box.countedAmount) throw new UserError(box.status === "CLOSED" ? "monthClosed" : "notCounted", { period: box.period });
    const counted = D(box.countedAmount);
    const difference = D(box.difference);
    const end = periodRange(box.period).end;
    const today = todayUTC();
    const base = { organizationId: box.organizationId, boxId: box.id, date: today < end ? today : end, createdById: actor.userId };
    if (!difference.isZero()) await tx.cashEntry.create({ data: { ...base, kind: "DIFFERENCE", amount: difference, description: box.countComment } });
    if (input.leftover === "RETURN" && counted.gt(0)) {
      if (await usedLater(tx, box.holderId, box.period)) throw new UserError("usedNextMonth");
      await tx.cashEntry.create({ data: { ...base, kind: "RETURNED", amount: counted.neg(), description: actor.name } });
    } else {
      await ensureBox(tx, box.organizationId, box.holderId, addMonths(box.period, 1));
    }
    await tx.cashBox.update({ where: { id: box.id }, data: { status: "CLOSED", leftover: input.leftover, closedAt: new Date(), closedById: actor.userId } });
    await audit(tx, { ...actor, action: "close", entity: "Cash", entityId: box.id, data: { period: box.period, to: box.holder.name, amount: counted.toFixed(2), difference: difference.toFixed(2) } });
  });
}
