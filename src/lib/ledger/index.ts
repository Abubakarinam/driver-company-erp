/**
 * Driver ledger. Every riyal between the company and a driver is a DriverTransaction.
 *
 * Two accounts per driver:
 *   CURRENT — pay account. > 0 means the company owes the driver; < 0 means the driver owes the company.
 *   LOAN    — loans outstanding. A loan given is negative; instalments bring it back towards zero.
 *
 * Net position = CURRENT + LOAN. Entries are never edited or deleted; mistakes are reversed.
 */
import { Prisma, type LedgerAccount, type LoanType, type PaymentMethod, type TransactionType } from "@prisma/client";
import { db } from "../db";
import { audit } from "../audit";
import { D } from "../money";
import { toDateOnly } from "../dates";

type Tx = Prisma.TransactionClient;

/** Types that always increase what the company owes the driver. */
const CREDIT_TYPES: TransactionType[] = ["EARNING", "BONUS", "CASH_HANDED_IN"];
/** Types that always reduce it (money paid out or charged to the driver). */
const DEBIT_TYPES: TransactionType[] = [
  "SALARY_PAYMENT", "ADVANCE", "CAR_RENT", "PLATFORM_PENALTY", "COMPANY_FINE", "TRAFFIC_FINE",
  "CASH_COLLECTED", "LICENSE_FEE", "VEHICLE_DAMAGE",
];
/** Types where the user chooses the sign. */
export const SIGNED_TYPES: TransactionType[] = ["ADJUSTMENT", "OPENING_BALANCE"];

/** Applies the sign convention to a positive amount typed by a user. */
export function signedAmount(type: TransactionType, amount: Prisma.Decimal.Value, direction?: "credit" | "debit") {
  const a = D(amount).abs();
  if (CREDIT_TYPES.includes(type)) return a;
  if (DEBIT_TYPES.includes(type)) return a.neg();
  if (SIGNED_TYPES.includes(type)) {
    if (!direction) throw new Error(`${type} needs a direction`);
    return direction === "credit" ? a : a.neg();
  }
  throw new Error(`${type} is posted by its own workflow, not as a plain charge`);
}

export const CHARGE_TYPES: TransactionType[] = [
  "CAR_RENT", "COMPANY_FINE", "TRAFFIC_FINE", "VEHICLE_DAMAGE", "LICENSE_FEE", "CASH_COLLECTED",
  "CASH_HANDED_IN", "BONUS", "ADJUSTMENT", "OPENING_BALANCE",
];

export interface Balances {
  current: Prisma.Decimal;
  loan: Prisma.Decimal;
  net: Prisma.Decimal;
}

export async function getBalances(driverId: string, client: Tx | typeof db = db): Promise<Balances> {
  const rows = await client.driverTransaction.groupBy({
    by: ["account"],
    where: { driverId },
    _sum: { amount: true },
  });
  const get = (acc: LedgerAccount) => D(rows.find((r) => r.account === acc)?._sum.amount);
  const current = get("CURRENT");
  const loan = get("LOAN");
  return { current, loan, net: current.plus(loan) };
}

/** Balances for many drivers at once (for lists and dashboards). */
export async function getBalancesFor(driverIds: string[]): Promise<Map<string, Balances>> {
  const rows = await db.driverTransaction.groupBy({
    by: ["driverId", "account"],
    where: { driverId: { in: driverIds } },
    _sum: { amount: true },
  });
  const map = new Map<string, Balances>();
  for (const id of driverIds) map.set(id, { current: D(0), loan: D(0), net: D(0) });
  for (const r of rows) {
    const b = map.get(r.driverId)!;
    const v = D(r._sum.amount);
    if (r.account === "CURRENT") b.current = b.current.plus(v);
    else b.loan = b.loan.plus(v);
    b.net = b.current.plus(b.loan);
  }
  return map;
}

interface Actor {
  organizationId: string;
  userId: string;
}

async function driverCompany(tx: Tx, driverId: string, organizationId: string) {
  const driver = await tx.driver.findFirst({
    where: { id: driverId, company: { organizationId } },
    select: { id: true, companyId: true },
  });
  if (!driver) throw new Error("Driver not found");
  return driver;
}

export async function recordCharge(
  actor: Actor,
  input: { driverId: string; type: TransactionType; amount: string; direction?: "credit" | "debit"; date: string; period?: string; description?: string; method?: PaymentMethod; paidByStaff?: string },
) {
  if (!CHARGE_TYPES.includes(input.type)) throw new Error("This type cannot be added here");
  return db.$transaction(async (tx) => {
    const d = await driverCompany(tx, input.driverId, actor.organizationId);
    const t = await tx.driverTransaction.create({
      data: {
        companyId: d.companyId,
        driverId: d.id,
        date: toDateOnly(input.date),
        type: input.type,
        account: "CURRENT",
        amount: signedAmount(input.type, input.amount, input.direction),
        period: input.period || null,
        description: input.description || null,
        method: input.method ?? null,
        paidByStaff: input.paidByStaff || null,
        createdBy: actor.userId,
      },
    });
    await audit(tx, { ...actor, action: "create", entity: "DriverTransaction", entityId: t.id, data: { type: t.type, amount: t.amount.toString() } });
    return t;
  });
}

export async function recordSalaryPayment(
  actor: Actor,
  input: { driverId: string; amount: string; date: string; method: PaymentMethod; period?: string; reference?: string; description?: string },
) {
  return db.$transaction(async (tx) => {
    const d = await driverCompany(tx, input.driverId, actor.organizationId);
    const t = await tx.driverTransaction.create({
      data: {
        companyId: d.companyId,
        driverId: d.id,
        date: toDateOnly(input.date),
        type: "SALARY_PAYMENT",
        account: "CURRENT",
        amount: D(input.amount).abs().neg(),
        method: input.method,
        period: input.period || null,
        reference: input.reference || null,
        description: input.description || null,
        createdBy: actor.userId,
      },
    });
    await audit(tx, { ...actor, action: "create", entity: "DriverTransaction", entityId: t.id, data: { type: "SALARY_PAYMENT", amount: t.amount.toString() } });
    return t;
  });
}

/**
 * Gives an advance or a loan.
 *  - ADVANCE: comes straight off the pay account (recovered from the next pay).
 *  - LOAN, LICENSE_FEE, VISA_FEE, OTHER: tracked as a loan and recovered by monthly instalments.
 */
export async function giveLoan(
  actor: Actor,
  input: { driverId: string; type: LoanType; amount: string; date: string; monthlyInstalment?: string; firstDeductionPeriod?: string; method?: PaymentMethod; paidByStaff?: string; reason?: string },
) {
  const amount = D(input.amount).abs();
  if (amount.lte(0)) throw new Error("Amount must be more than zero");
  return db.$transaction(async (tx) => {
    const d = await driverCompany(tx, input.driverId, actor.organizationId);
    const date = toDateOnly(input.date);
    const loan = await tx.loan.create({
      data: {
        companyId: d.companyId,
        driverId: d.id,
        type: input.type,
        principal: amount,
        issueDate: date,
        monthlyInstalment: input.type === "ADVANCE" ? null : input.monthlyInstalment ? D(input.monthlyInstalment).abs() : null,
        firstDeductionPeriod: input.firstDeductionPeriod || null,
        method: input.method ?? null,
        paidByStaff: input.paidByStaff || null,
        reason: input.reason || null,
        status: input.type === "ADVANCE" ? "SETTLED" : "ACTIVE",
        createdBy: actor.userId,
      },
    });
    await tx.driverTransaction.create({
      data: {
        companyId: d.companyId,
        driverId: d.id,
        date,
        type: input.type === "ADVANCE" ? "ADVANCE" : "LOAN_DISBURSEMENT",
        account: input.type === "ADVANCE" ? "CURRENT" : "LOAN",
        amount: amount.neg(),
        method: input.method ?? null,
        paidByStaff: input.paidByStaff || null,
        description: input.reason || null,
        loanId: loan.id,
        createdBy: actor.userId,
      },
    });
    await audit(tx, { ...actor, action: "create", entity: "Loan", entityId: loan.id, data: { type: loan.type, principal: amount.toString() } });
    return loan;
  });
}

/** Outstanding amount on a loan, as a positive number. */
export async function loanOutstanding(loanId: string, client: Tx | typeof db = db) {
  const s = await client.driverTransaction.aggregate({ where: { loanId, account: "LOAN" }, _sum: { amount: true } });
  return D(s._sum.amount).neg();
}

/** Repayment of a loan: by deduction from pay (moves money CURRENT → LOAN) or in cash (LOAN only). */
export async function repayLoan(
  tx: Tx,
  actor: Actor,
  input: { loanId: string; amount: Prisma.Decimal.Value; date: Date; method: "DEDUCTION" | "CASH" | "BANK_TRANSFER"; period?: string; payrollLineId?: string },
) {
  const loan = await tx.loan.findFirst({ where: { id: input.loanId, company: { organizationId: actor.organizationId } } });
  if (!loan) throw new Error("Loan not found");
  const outstanding = await loanOutstanding(loan.id, tx);
  const amount = Prisma.Decimal.min(D(input.amount).abs(), outstanding);
  if (amount.lte(0)) return null;
  const common = {
    companyId: loan.companyId,
    driverId: loan.driverId,
    date: input.date,
    type: "LOAN_REPAYMENT" as const,
    method: input.method as PaymentMethod,
    period: input.period ?? null,
    loanId: loan.id,
    payrollLineId: input.payrollLineId ?? null,
    createdBy: actor.userId,
  };
  await tx.driverTransaction.create({ data: { ...common, account: "LOAN", amount } });
  if (input.method === "DEDUCTION") {
    await tx.driverTransaction.create({ data: { ...common, account: "CURRENT", amount: amount.neg() } });
  }
  if (outstanding.minus(amount).lte(0)) await tx.loan.update({ where: { id: loan.id }, data: { status: "SETTLED" } });
  return amount;
}

/** Instalments due for a driver in a period (YYYY-MM). */
export async function dueInstalments(driverId: string, period: string, client: Tx | typeof db = db) {
  const loans = await client.loan.findMany({
    where: { driverId, status: "ACTIVE", monthlyInstalment: { not: null } },
    orderBy: { issueDate: "asc" },
  });
  const due: { loanId: string; amount: number }[] = [];
  for (const l of loans) {
    if (l.firstDeductionPeriod && l.firstDeductionPeriod > period) continue;
    const already = await client.driverTransaction.count({ where: { loanId: l.id, account: "LOAN", type: "LOAN_REPAYMENT", period } });
    if (already) continue;
    const out = await loanOutstanding(l.id, client);
    const amt = Prisma.Decimal.min(D(l.monthlyInstalment), out);
    if (amt.gt(0)) due.push({ loanId: l.id, amount: Number(amt.toFixed(2)) });
  }
  return due;
}

/** Reverses a transaction (and, for loan repayments by deduction, its paired entry). */
export async function reverseTransaction(actor: Actor, transactionId: string, reason: string) {
  return db.$transaction(async (tx) => {
    const t = await tx.driverTransaction.findFirst({
      where: { id: transactionId, company: { organizationId: actor.organizationId } },
      include: { reversedBy: true },
    });
    if (!t) throw new Error("Transaction not found");
    if (t.type === "REVERSAL") throw new Error("A reversal cannot be reversed");
    if (t.reversedBy) throw new Error("Already reversed");
    if (t.payrollLineId) throw new Error("Payroll entries are reversed by cancelling the payroll run");
    const r = await tx.driverTransaction.create({
      data: {
        companyId: t.companyId,
        driverId: t.driverId,
        date: toDateOnly(new Date()),
        type: "REVERSAL",
        account: t.account,
        amount: D(t.amount).neg(),
        description: `Reversal: ${reason}`,
        reversesId: t.id,
        loanId: t.loanId,
        period: t.period,
        createdBy: actor.userId,
      },
    });
    if (t.type === "LOAN_DISBURSEMENT" && t.loanId) {
      await tx.loan.update({ where: { id: t.loanId }, data: { status: "WRITTEN_OFF", reason: `Cancelled: ${reason}` } });
    }
    await audit(tx, { ...actor, action: "reverse", entity: "DriverTransaction", entityId: t.id, data: { reason } });
    return r;
  });
}
