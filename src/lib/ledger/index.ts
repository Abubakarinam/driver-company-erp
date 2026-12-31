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
import { todayUTC } from "../dates";
import { UserError } from "../errors";

export type Tx = Prisma.TransactionClient;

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
    if (!direction) throw new UserError("directionRequired");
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

export interface Actor {
  organizationId: string;
  userId: string;
}

export async function driverIn(tx: Tx | typeof db, driverId: string, organizationId: string) {
  const driver = await tx.driver.findFirst({
    where: { id: driverId, company: { organizationId } },
    select: { id: true, companyId: true, fullNameEn: true },
  });
  if (!driver) throw new UserError("driverRequired");
  return driver;
}

const positive = (v: Prisma.Decimal.Value) => {
  const a = D(v).abs();
  if (a.lte(0)) throw new UserError("amount");
  return a;
};

export interface ChargeInput {
  driverId: string;
  type: TransactionType;
  amount: Prisma.Decimal.Value;
  direction?: "credit" | "debit";
  date: Date;
  period?: string;
  description?: string;
  method?: PaymentMethod;
  reference?: string;
}

export async function recordCharge(tx: Tx, actor: Actor, input: ChargeInput) {
  if (!CHARGE_TYPES.includes(input.type)) throw new Error("This type cannot be added here");
  const d = await driverIn(tx, input.driverId, actor.organizationId);
  const t = await tx.driverTransaction.create({
    data: {
      companyId: d.companyId,
      driverId: d.id,
      date: input.date,
      type: input.type,
      account: "CURRENT",
      amount: signedAmount(input.type, positive(input.amount), input.direction),
      period: input.period || input.date.toISOString().slice(0, 7),
      description: input.description || null,
      method: input.method ?? null,
      reference: input.reference || null,
      createdBy: actor.userId,
    },
  });
  await audit(tx, { ...actor, action: "charge", entity: "Driver", entityId: d.id, data: { name: d.fullNameEn, type: t.type, amount: t.amount.toFixed(2) } });
  return t;
}

export async function recordSalaryPayment(
  tx: Tx,
  actor: Actor,
  input: { driverId: string; amount: Prisma.Decimal.Value; date: Date; method: PaymentMethod; period?: string; reference?: string; description?: string },
) {
  const d = await driverIn(tx, input.driverId, actor.organizationId);
  const amount = positive(input.amount);
  const t = await tx.driverTransaction.create({
    data: {
      companyId: d.companyId,
      driverId: d.id,
      date: input.date,
      type: "SALARY_PAYMENT",
      account: "CURRENT",
      amount: amount.neg(),
      method: input.method,
      period: input.period || input.date.toISOString().slice(0, 7),
      reference: input.reference || null,
      description: input.description || null,
      createdBy: actor.userId,
    },
  });
  await markSalaryPaid(tx, d.id, t.id, amount);
  await audit(tx, { ...actor, action: "salary", entity: "Driver", entityId: d.id, data: { name: d.fullNameEn, amount: amount.toFixed(2) } });
  return t;
}

/** Approved salaries that are not fully paid yet, oldest month first. Payments that were undone do not count. */
export async function unpaidSalaries(driverIds: string[], client: Tx | typeof db = db) {
  const lines = await client.salaryLine.findMany({
    where: { driverId: { in: driverIds }, pay: { gt: 0 }, sheet: { status: "POSTED" } },
    select: { id: true, driverId: true, pay: true, sheet: { select: { id: true, period: true, postedAt: true } }, paid: { where: { transaction: { reversedBy: null } }, select: { amount: true } } },
    orderBy: [{ sheet: { period: "asc" } }, { sheet: { postedAt: "asc" } }],
  });
  return lines.map((l) => ({ id: l.id, driverId: l.driverId, period: l.sheet.period, sheetId: l.sheet.id, left: l.paid.reduce((a, p) => a.minus(p.amount), D(l.pay)) })).filter((l) => l.left.gt(0));
}

/** A payment pays the oldest open salary first. What is more than all salaries stays on the driver's account. */
async function markSalaryPaid(tx: Tx, driverId: string, transactionId: string, amount: Prisma.Decimal) {
  let rest = amount;
  for (const l of await unpaidSalaries([driverId], tx)) {
    const v = Prisma.Decimal.min(rest, l.left);
    if (v.lte(0)) break;
    await tx.salaryPaid.create({ data: { lineId: l.id, transactionId, amount: v } });
    rest = rest.minus(v);
  }
}

export interface Due {
  /** Approved salary that was not paid yet. */
  salary: Prisma.Decimal;
  /** What to pay the driver now. An approved salary is paid as it was decided, also when the driver still owes money. */
  pay: Prisma.Decimal;
}

/** What the company has to pay now. Money that a driver still owes is only taken when a person decided it. */
export async function dueFor(driverIds: string[], balances?: Map<string, Balances>, client: Tx | typeof db = db): Promise<Map<string, Due>> {
  const [b, open] = await Promise.all([balances ?? getBalancesFor(driverIds), unpaidSalaries(driverIds, client)]);
  const map = new Map<string, Due>();
  for (const id of driverIds) {
    const salary = open.filter((l) => l.driverId === id).reduce((a, l) => a.plus(l.left), D(0));
    map.set(id, { salary, pay: Prisma.Decimal.max(salary, b.get(id)?.current ?? 0, 0) });
  }
  return map;
}

export interface LoanInput {
  driverId: string;
  type: LoanType;
  amount: Prisma.Decimal.Value;
  date: Date;
  monthlyInstalment?: Prisma.Decimal.Value;
  firstDeductionPeriod?: string;
  method?: PaymentMethod;
  reason?: string;
}

/**
 * Gives an advance or a loan.
 *  - ADVANCE: comes straight off the pay account (all of it is taken from the next pay).
 *  - LOAN, LICENSE_FEE, VISA_FEE, OTHER: tracked as a loan and recovered by monthly instalments.
 */
export async function giveLoan(tx: Tx, actor: Actor, input: LoanInput) {
  const amount = positive(input.amount);
  const d = await driverIn(tx, input.driverId, actor.organizationId);
  const advance = input.type === "ADVANCE";
  const loan = await tx.loan.create({
    data: {
      companyId: d.companyId,
      driverId: d.id,
      type: input.type,
      principal: amount,
      issueDate: input.date,
      monthlyInstalment: advance || !input.monthlyInstalment ? null : positive(input.monthlyInstalment),
      firstDeductionPeriod: advance ? null : input.firstDeductionPeriod || null,
      method: input.method ?? null,
      reason: input.reason || null,
      status: advance ? "SETTLED" : "ACTIVE",
      createdBy: actor.userId,
    },
  });
  const transaction = await tx.driverTransaction.create({
    data: {
      companyId: d.companyId,
      driverId: d.id,
      date: input.date,
      type: advance ? "ADVANCE" : "LOAN_DISBURSEMENT",
      account: advance ? "CURRENT" : "LOAN",
      amount: amount.neg(),
      period: input.date.toISOString().slice(0, 7),
      method: input.method ?? null,
      description: input.reason || null,
      loanId: loan.id,
      createdBy: actor.userId,
    },
  });
  await audit(tx, { ...actor, action: "lend", entity: "Driver", entityId: d.id, data: { name: d.fullNameEn, type: loan.type, amount: amount.toFixed(2) } });
  return { loan, transaction };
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
  input: { loanId: string; amount: Prisma.Decimal.Value; date: Date; method: "DEDUCTION" | "CASH" | "BANK_TRANSFER"; period?: string; payrollLineId?: string; salaryLineId?: string; description?: string },
) {
  const loan = await tx.loan.findFirst({ where: { id: input.loanId, company: { organizationId: actor.organizationId } } });
  if (!loan) throw new UserError("loanNotFound");
  const outstanding = await loanOutstanding(loan.id, tx);
  const amount = Prisma.Decimal.min(D(input.amount).abs(), outstanding);
  if (amount.lte(0)) return null;
  const common = {
    companyId: loan.companyId,
    driverId: loan.driverId,
    date: input.date,
    type: "LOAN_REPAYMENT" as const,
    method: input.method as PaymentMethod,
    period: input.period ?? input.date.toISOString().slice(0, 7),
    description: input.description || null,
    loanId: loan.id,
    payrollLineId: input.payrollLineId ?? null,
    salaryLineId: input.salaryLineId ?? null,
    createdBy: actor.userId,
  };
  const transaction = await tx.driverTransaction.create({ data: { ...common, account: "LOAN", amount } });
  if (input.method === "DEDUCTION") {
    await tx.driverTransaction.create({ data: { ...common, account: "CURRENT", amount: amount.neg() } });
  }
  if (outstanding.minus(amount).lte(0)) await tx.loan.update({ where: { id: loan.id }, data: { status: "SETTLED" } });
  return { amount, transaction };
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
    // Money he already paid back this month counts towards the month's instalment.
    const paid = await client.driverTransaction.aggregate({
      where: { loanId: l.id, account: "LOAN", type: "LOAN_REPAYMENT", period, reversedBy: null },
      _sum: { amount: true },
    });
    const out = await loanOutstanding(l.id, client);
    const amt = Prisma.Decimal.min(D(l.monthlyInstalment).minus(D(paid._sum.amount)), out);
    if (amt.gt(0)) due.push({ loanId: l.id, amount: Number(amt.toFixed(2)) });
  }
  return due;
}

/** Undoes one entry with an opposite entry. The original stays visible. */
export async function reverseTransaction(tx: Tx, actor: Actor, transactionId: string, reason: string) {
  const t = await tx.driverTransaction.findFirst({
    where: { id: transactionId, company: { organizationId: actor.organizationId } },
    include: { reversedBy: true, driver: { select: { fullNameEn: true } } },
  });
  if (!t) throw new UserError("entryNotFound");
  if (t.type === "REVERSAL") throw new UserError("cannotReverse");
  if (t.reversedBy) throw new UserError("alreadyReversed");
  if (t.payrollLineId || t.salaryLineId) throw new UserError("payrollReverse");
  if (t.type === "LOAN_DISBURSEMENT" && t.loanId) {
    const repaid = await tx.driverTransaction.count({ where: { loanId: t.loanId, type: "LOAN_REPAYMENT", reversedBy: null } });
    if (repaid) throw new UserError("loanPartlyRepaid");
  }
  const r = await tx.driverTransaction.create({
    data: {
      companyId: t.companyId,
      driverId: t.driverId,
      date: todayUTC(),
      type: "REVERSAL",
      account: t.account,
      amount: D(t.amount).neg(),
      description: reason,
      reversesId: t.id,
      loanId: t.loanId,
      period: t.period,
      createdBy: actor.userId,
    },
  });
  if (t.loanId && (t.type === "LOAN_DISBURSEMENT" || t.type === "ADVANCE")) {
    await tx.loan.update({ where: { id: t.loanId }, data: { status: "WRITTEN_OFF", reason } });
  }
  if (t.loanId && t.type === "LOAN_REPAYMENT") await tx.loan.update({ where: { id: t.loanId }, data: { status: "ACTIVE" } });
  await audit(tx, { ...actor, action: "undo", entity: "Driver", entityId: t.driverId, data: { name: t.driver.fullNameEn, type: t.type, amount: D(t.amount).abs().toFixed(2), reason } });
  return r;
}
