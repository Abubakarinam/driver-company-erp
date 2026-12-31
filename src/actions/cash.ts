"use server";

import type { VehicleExpenseCategory } from "@prisma/client";
import { amount, day, flag, oneOf, opt, optAmount, optDay, run, str, type Context, type Result } from "@/lib/actions";
import {
  answerRequest, askForCash, cancelHandover, cashInHand, closeBox, confirmCash, countBox, giveCash, NOTES, OFFICE_CATEGORIES, rejectCash, reopenBox, spend, undoEntry,
  type CashActor, type SpendInput,
} from "@/lib/cash";
import { currentPeriod, isValidPeriod, todayUTC } from "@/lib/dates";
import { db } from "@/lib/db";
import { UserError } from "@/lib/errors";
import { fill, fmtPeriod } from "@/lib/format";
import { driverIn, giveLoan, recordCharge, recordSalaryPayment, repayLoan } from "@/lib/ledger";
import { can, rightsOf } from "@/lib/rights";
import { saveUpload } from "@/lib/storage";

const asCash = ({ actor, user }: Context): CashActor => ({ ...actor, name: user.name, canGive: user.can("cash.give") });

const CAR_COSTS = ["FUEL", "MAINTENANCE", "TYRES", "BREAKDOWN", "ACCIDENT", "TRAFFIC_FINE", "REGISTRATION", "INSURANCE", "CLEANING", "OTHER"] as const satisfies VehicleExpenseCategory[];

/** Money to or from a driver, spent on the office or on a car. From the petty cash, or by bank for drivers. */
export async function spendAction(fd: FormData): Promise<Result> {
  const bank = str(fd, "source") === "bank";
  return run(bank ? "money.edit" : "cash.hold", async (c) => {
    const kind = oneOf(fd, "kind", ["DRIVER_BORROWED", "DRIVER_SALARY", "DRIVER_REPAID", "OFFICE", "VEHICLE"] as const);
    const value = amount(fd);
    const date = optDay(fd, "date") ?? todayUTC();
    if (date > todayUTC()) throw new UserError("dateInFuture");
    const description = str(fd, "description") || undefined;
    const driverId = str(fd, "driverId");
    const monthly = str(fd, "payback") === "monthly" ? amount(fd, "instalment") : null;
    const month = (key: string) => (isValidPeriod(str(fd, key)) ? str(fd, key) : undefined);
    const m = c.t.cash.done;

    if (kind.startsWith("DRIVER") && !driverId) throw new UserError("driverRequired");

    if (bank) {
      const name = await db.$transaction(async (tx) => {
        const d = await driverIn(tx, driverId, c.actor.organizationId);
        const base = { driverId: d.id, amount: value, date, method: "BANK_TRANSFER" as const, description };
        if (kind === "DRIVER_BORROWED") {
          await giveLoan(tx, c.actor, { ...base, type: monthly ? "LOAN" : "ADVANCE", monthlyInstalment: monthly ?? undefined, firstDeductionPeriod: month("firstMonth"), reason: description });
        } else if (kind === "DRIVER_SALARY") {
          await recordSalaryPayment(tx, c.actor, { ...base, period: month("period") });
        } else if (kind === "DRIVER_REPAID") {
          const loanId = opt(fd, "loanId");
          if (loanId) await repayLoan(tx, c.actor, { loanId, amount: value, date, method: "BANK_TRANSFER", description });
          else await recordCharge(tx, c.actor, { ...base, type: "CASH_HANDED_IN" });
        } else throw new UserError("generic");
        return d.fullNameEn;
      });
      return { message: kind === "DRIVER_BORROWED" ? fill(m.borrowedBank, { amount: c.money(value), name }) : fill(c.t.money.done.saved, { name }) };
    }

    const receipt = await saveUpload(c.actor.organizationId, fd.get("receipt"));
    const base = { amount: value, date, description, fileId: receipt?.id ?? null };
    let input: SpendInput;
    if (kind === "OFFICE") {
      input = { ...base, kind, category: str(fd, "category") || "OTHER" }; // own entries are checked against the list
    } else if (kind === "VEHICLE") {
      const share = flag(fd, "driverPays") ? optAmount(fd, "chargeAmount") : null;
      input = { ...base, kind, vehicleId: str(fd, "vehicleId"), category: oneOf(fd, "category", CAR_COSTS, "OTHER"), chargeDriverId: opt(fd, "chargeDriverId"), chargeAmount: share };
    } else if (kind === "DRIVER_BORROWED") {
      input = { ...base, kind, driverId, monthlyInstalment: monthly, firstMonth: month("firstMonth") };
    } else if (kind === "DRIVER_SALARY") {
      input = { ...base, kind, driverId, period: month("period") };
    } else {
      input = { ...base, kind, driverId, loanId: opt(fd, "loanId") };
    }
    const r = await spend(asCash(c), input);
    const text = kind === "DRIVER_BORROWED" ? m.borrowed : kind === "DRIVER_SALARY" ? m.salary : kind === "DRIVER_REPAID" ? m.repaid : m.spent;
    return { message: fill(text, { amount: c.money(value), name: r.who, left: c.money(r.left) }), data: { entryId: r.entry.id } };
  });
}

export async function giveCashAction(fd: FormData): Promise<Result> {
  return run("cash.give", async (c) => {
    const to = await db.user.findFirst({ where: { id: str(fd, "toUserId"), organizationId: c.actor.organizationId, active: true } });
    if (!to) throw new UserError("personRequired");
    const value = amount(fd);
    // Choosing somebody for the petty cash also allows that person to keep it.
    if (!can(to, "cash.hold")) {
      if (!c.user.can("team.manage")) throw new UserError("denied");
      await db.user.update({ where: { id: to.id }, data: { customRights: true, rights: [...rightsOf(to), "cash.hold"] } });
    }
    const period = isValidPeriod(str(fd, "period")) ? str(fd, "period") : currentPeriod();
    await giveCash(asCash(c), { toUserId: to.id, amount: value, period, date: todayUTC(), method: oneOf(fd, "method", ["CASH", "BANK_TRANSFER"] as const, "CASH"), note: str(fd, "note") });
    return { message: fill(c.t.cash.done.gave, { amount: c.money(value), name: to.name }) };
  });
}

export async function askCashAction(fd: FormData): Promise<Result> {
  return run("cash.hold", async (c) => {
    await askForCash(asCash(c), { amount: amount(fd), note: str(fd, "note") });
    return { message: c.t.cash.done.asked };
  });
}

export async function confirmCashAction(handoverId: string): Promise<Result> {
  return run(null, async (c) => {
    const h = await confirmCash(asCash(c), String(handoverId));
    return { message: fill(c.t.cash.done.confirmed, { amount: c.money(h.amount) }) };
  });
}

export async function rejectCashAction(fd: FormData): Promise<Result> {
  return run(null, async (c) => {
    await rejectCash(asCash(c), str(fd, "handoverId"), str(fd, "reason"));
    return { message: fill(c.t.cash.done.rejected, { name: str(fd, "from") }) };
  });
}

export async function cancelHandoverAction(handoverId: string): Promise<Result> {
  return run(null, async (c) => {
    await cancelHandover(asCash(c), String(handoverId));
    return { message: c.t.cash.done.cancelled };
  });
}

export async function answerRequestAction(fd: FormData): Promise<Result> {
  return run("cash.give", async (c) => {
    const approve = str(fd, "answer") === "yes";
    const value = optAmount(fd, "amount") ?? undefined;
    await answerRequest(asCash(c), { handoverId: str(fd, "handoverId"), approve, amount: value, note: str(fd, "note") });
    const m = c.t.cash.done;
    return { message: fill(approve ? m.approved : m.declined, { amount: value ? c.money(value) : "", name: str(fd, "name") }) };
  });
}

export async function undoEntryAction(fd: FormData): Promise<Result> {
  return run(null, async (c) => {
    const id = str(fd, "entryId");
    await undoEntry(asCash(c), id, str(fd, "reason"));
    const e = await db.cashEntry.findUniqueOrThrow({ where: { id }, select: { box: { select: { holderId: true } } } });
    return { message: fill(c.t.cash.done.undone, { left: c.money(await cashInHand(e.box.holderId)) }) };
  });
}

export async function countBoxAction(fd: FormData): Promise<Result> {
  return run("cash.hold", async (c) => {
    const notes = Object.fromEntries(NOTES.map((n) => [String(n), Number(str(fd, `n${n}`) || 0)]).filter(([, q]) => q !== 0));
    if (Object.values<number>(notes).some((q) => !Number.isInteger(q) || q < 0 || q > 100_000)) throw new UserError("generic");
    await countBox(asCash(c), { boxId: str(fd, "boxId"), notes, comment: str(fd, "comment"), leftover: oneOf(fd, "leftover", ["KEEP", "RETURN"] as const, "KEEP") });
    return { message: c.t.cash.done.counted };
  });
}

export async function reopenBoxAction(boxId: string): Promise<Result> {
  return run(null, async (c) => {
    await reopenBox(asCash(c), String(boxId));
    const box = await db.cashBox.findUniqueOrThrow({ where: { id: boxId }, select: { period: true } });
    return { message: fill(c.t.cash.done.reopened, { period: fmtPeriod(box.period, c.locale) }) };
  });
}

export async function closeBoxAction(fd: FormData): Promise<Result> {
  return run("cash.give", async (c) => {
    const id = str(fd, "boxId");
    await closeBox(asCash(c), { boxId: id, leftover: oneOf(fd, "leftover", ["KEEP", "RETURN"] as const, "KEEP") });
    const box = await db.cashBox.findUniqueOrThrow({ where: { id }, select: { period: true } });
    return { message: fill(c.t.cash.done.closed, { period: fmtPeriod(box.period, c.locale) }) };
  });
}

/** Car rent, a fine, damage, a bonus or a correction on a driver's account. No cash moves. */
export async function chargeAction(fd: FormData): Promise<Result> {
  return run("money.edit", async (c) => {
    const type = oneOf(fd, "type", ["CAR_RENT", "COMPANY_FINE", "TRAFFIC_FINE", "VEHICLE_DAMAGE", "LICENSE_FEE", "CASH_COLLECTED", "BONUS", "ADJUSTMENT", "OPENING_BALANCE"] as const);
    const name = await db.$transaction(async (tx) => {
      const d = await driverIn(tx, str(fd, "driverId"), c.actor.organizationId);
      await recordCharge(tx, c.actor, {
        driverId: d.id, type, amount: amount(fd), date: day(fd, "date"), description: str(fd, "description"),
        period: isValidPeriod(str(fd, "period")) ? str(fd, "period") : undefined,
        direction: str(fd, "direction") === "credit" ? "credit" : str(fd, "direction") === "debit" ? "debit" : undefined,
      });
      return d.fullNameEn;
    });
    return { message: fill(c.t.money.done.saved, { name }) };
  });
}
