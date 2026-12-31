"use server";

import { amount, day, oneOf, opt, run, str, type Result } from "@/lib/actions";
import { isValidPeriod } from "@/lib/dates";
import { db } from "@/lib/db";
import { UserError } from "@/lib/errors";
import { fill, fmtPeriod, plural } from "@/lib/format";
import { getBalancesFor, recordSalaryPayment } from "@/lib/ledger";
import { cancelPayrollRun, importHungerStationReport, linkRiderAndRecalculate, postPayrollRun, recalculatePayrollRun } from "@/lib/payroll/service";

export async function importPayrollAction(fd: FormData): Promise<Result<{ id: string }>> {
  return run("payroll.edit", async (c) => {
    const file = fd.get("file");
    if (!(file instanceof File) || !file.size) throw new UserError("fileRequired");
    const month = opt(fd, "month");
    if (month && !isValidPeriod(month)) throw new UserError("payrollNoMonth");
    const r = await importHungerStationReport(c.actor, { companyId: str(fd, "companyId"), fileName: file.name, bytes: Buffer.from(await file.arrayBuffer()), periodOverride: month ?? undefined });
    return { message: c.t.payroll.done.imported, data: { id: r.id } };
  });
}

export async function linkRiderAction(fd: FormData): Promise<Result> {
  return run("payroll.edit", async (c) => {
    await linkRiderAndRecalculate(c.actor, { runId: str(fd, "runId"), externalId: str(fd, "externalId"), driverId: str(fd, "driverId") });
    return { message: c.t.payroll.done.linked };
  });
}

export async function recalculateAction(fd: FormData): Promise<Result> {
  return run("payroll.edit", async (c) => {
    await recalculatePayrollRun(c.actor, str(fd, "runId"));
    return { message: c.t.payroll.done.recalced };
  });
}

export async function postPayrollAction(fd: FormData): Promise<Result> {
  return run("payroll.edit", async (c) => {
    const r = await postPayrollRun(c.actor, str(fd, "runId"));
    return { message: fill(c.t.payroll.done.posted, { period: fmtPeriod(r.period, c.locale) }) };
  });
}

export async function cancelPayrollAction(fd: FormData): Promise<Result> {
  return run("payroll.edit", async (c) => {
    const r = await cancelPayrollRun(c.actor, str(fd, "runId"));
    return { message: fill(c.t.payroll.done.cancelled, { period: fmtPeriod(r.period, c.locale) }) };
  });
}

/** Marks many salaries as paid after the bank transfer. The amounts are read again here, so nobody is paid twice. */
export async function paySalariesAction(fd: FormData): Promise<Result> {
  return run("money.edit", async (c) => {
    const ids = [...new Set(fd.getAll("driverId").map(String))];
    const shown = amount(fd);
    const date = day(fd, "date");
    const method = oneOf(fd, "method", ["BANK_TRANSFER", "WPS", "CASH"] as const);
    const known = await db.driver.findMany({ where: { id: { in: ids }, company: { organizationId: c.actor.organizationId } }, select: { id: true } });
    const balances = await getBalancesFor(known.map((d) => d.id));
    const due = known.map((d) => ({ id: d.id, pay: balances.get(d.id)!.current })).filter((d) => d.pay.gt(0));
    if (!due.length) throw new UserError("nothingToPay");
    const total = due.reduce((a, d) => a.plus(d.pay), due[0].pay.minus(due[0].pay));
    if (!total.equals(shown)) throw new UserError("payChanged");
    await db.$transaction(async (tx) => {
      for (const d of due) await recordSalaryPayment(tx, c.actor, { driverId: d.id, amount: d.pay, date, method });
    }, { timeout: 60_000 });
    return { message: plural(c.t.payroll.done.paid, due.length, c.locale, { amount: c.money(total) }) };
  });
}
