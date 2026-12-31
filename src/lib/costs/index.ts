/**
 * Money paid for a driver: who carries which part, and how the driver's part comes back.
 * The driver's part becomes a loan with its own reason, so it appears with everything else the driver owes
 * and a person decides every month how much is taken from the salary.
 */
import { Prisma, type PaymentMethod } from "@prisma/client";
import { audit } from "../audit";
import { spendIn, undoEntryIn, type CashActor } from "../cash";
import { currentPeriod, todayUTC } from "../dates";
import { db } from "../db";
import { UserError } from "../errors";
import { driverIn, giveLoan, reverseTransaction, type Tx } from "../ledger";
import { D } from "../money";
import { schedule, type Plan } from "./kinds";

export interface CostInput {
  driverId: string;
  type: string;
  label: string;
  date: Date;
  total: Prisma.Decimal;
  driverPart: Prisma.Decimal;
  otherPart: Prisma.Decimal;
  otherName?: string | null;
  plan: Plan;
  months?: number | null;
  firstPeriod?: string | null;
  /** BOX: from the petty cash of the person who writes it down. */
  from: "BANK_TRANSFER" | "CASH" | "BOX";
  reference?: string | null;
  coversFrom?: Date | null;
  coversTo?: Date | null;
  fileId?: string | null;
  agreementId?: string | null;
  note?: string | null;
  moveId?: string | null;
  /** Write the new end date on the iqama in the driver's file too. */
  updateIqama?: boolean;
}

export async function addCost(tx: Tx, actor: CashActor, i: CostInput) {
  const d = await driverIn(tx, i.driverId, actor.organizationId);
  if (i.date > todayUTC()) throw new UserError("dateInFuture");
  if (i.coversFrom && i.coversTo && i.coversTo < i.coversFrom) throw new UserError("expiryBeforeIssue");
  const companyPart = i.total.minus(i.driverPart).minus(i.otherPart);
  if (companyPart.lt(0) || i.driverPart.lt(0) || i.otherPart.lt(0)) throw new UserError("costParts");
  const owes = i.driverPart.gt(0) && i.plan !== "PAID";
  // What really leaves the company now: its own part, and the driver's part when the company pays it first.
  const out = companyPart.plus(owes ? i.driverPart : 0);
  let cashEntryId: string | null = null;
  if (i.from === "BOX" && out.gt(0)) {
    const r = await spendIn(tx, actor, { kind: "OFFICE", category: "GOVERNMENT", driverId: d.id, amount: out, date: i.date, description: `${i.label}: ${d.fullNameEn}`, fileId: i.fileId });
    cashEntryId = r.entry.id;
  }
  let loanId: string | null = null;
  if (owes) {
    const parts = schedule(i.driverPart.times(100).toNumber(), i.plan, i.months ?? 1);
    const { loan } = await giveLoan(tx, actor, {
      driverId: d.id, type: "COST", amount: i.driverPart, date: i.date, reason: i.label, method: i.from === "BANK_TRANSFER" ? "BANK_TRANSFER" : "CASH",
      monthlyInstalment: parts.length ? D(parts[0]).div(100) : undefined, firstDeductionPeriod: parts.length ? i.firstPeriod || currentPeriod() : undefined,
    });
    loanId = loan.id;
  }
  const cost = await tx.driverCost.create({
    data: {
      companyId: d.companyId, driverId: d.id, moveId: i.moveId ?? null, type: i.type, label: i.label, date: i.date, total: i.total, companyPart, driverPart: i.driverPart, otherPart: i.otherPart, otherName: i.otherName || null,
      plan: i.driverPart.gt(0) ? i.plan : null, months: i.plan === "MONTHS" ? (i.months ?? 1) : null, method: (i.from === "BOX" ? "CASH" : i.from) as PaymentMethod, reference: i.reference || null,
      coversFrom: i.coversFrom ?? null, coversTo: i.coversTo ?? null, fileId: i.fileId ?? null, agreementId: i.agreementId ?? null, note: i.note || null, loanId, cashEntryId, createdBy: actor.userId,
    },
  });
  if (i.updateIqama && i.coversTo) {
    const doc = await tx.driverDocument.findFirst({ where: { driverId: d.id, type: "IQAMA", replacedAt: null }, orderBy: { createdAt: "desc" } });
    if (doc) await tx.driverDocument.update({ where: { id: doc.id }, data: { expiryDate: i.coversTo, ...(i.coversFrom ? { issueDate: i.coversFrom } : {}) } });
    else await tx.driverDocument.create({ data: { driverId: d.id, type: "IQAMA", issueDate: i.coversFrom ?? null, expiryDate: i.coversTo } });
  }
  await audit(tx, { ...actor, action: "cost", entity: "Driver", entityId: d.id, data: { name: d.fullNameEn, what: i.label, amount: i.total.toFixed(2) } });
  return cost;
}

/** Undoes a cost everywhere: on the driver's account and in the petty cash. The record itself stays, marked as undone. */
export async function voidCost(actor: CashActor, id: string, reason: string) {
  if (!reason) throw new UserError("reasonRequired");
  return db.$transaction(async (tx) => {
    const c = await tx.driverCost.findFirst({ where: { id, company: { organizationId: actor.organizationId } }, include: { driver: { select: { fullNameEn: true } } } });
    if (!c) throw new UserError("entryNotFound");
    if (c.voidedAt) throw new UserError("alreadyReversed");
    if (c.loanId) {
      const t = await tx.driverTransaction.findFirst({ where: { loanId: c.loanId, type: "LOAN_DISBURSEMENT", reversedBy: null } });
      if (t) await reverseTransaction(tx, actor, t.id, reason);
    }
    if (c.cashEntryId) await undoEntryIn(tx, actor, c.cashEntryId, reason);
    await tx.driverCost.update({ where: { id }, data: { voidedAt: new Date(), voidReason: reason, voidedBy: actor.name } });
    await audit(tx, { ...actor, action: "costUndo", entity: "Driver", entityId: c.driverId, data: { name: c.driver.fullNameEn, what: c.label, amount: D(c.total).toFixed(2), reason } });
  });
}
