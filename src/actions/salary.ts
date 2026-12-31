"use server";

import type { DriverKind } from "@prisma/client";
import { audit } from "@/lib/audit";
import { flag, oneOf, opt, optAmount, run, str, type Context, type Result } from "@/lib/actions";
import { normalisePhone } from "@/lib/auth";
import { isValidPeriod } from "@/lib/dates";
import { db } from "@/lib/db";
import { UserError } from "@/lib/errors";
import { fill, fmtPeriod, plural } from "@/lib/format";
import { monthIn } from "@/lib/salary/month";
import { D } from "@/lib/money";
import { COLUMN_KEYS, sameName, type Columns } from "@/lib/salary/read";
import { acceptPoint, approveSheet, cancelSheet, decide, setRowDriver, setSheetColumns, setSheetTotal, skipRow, uploadSalarySheet, type Decision } from "@/lib/salary/service";
import type { Part } from "@/lib/salary/check";

const who = (c: Context) => ({ ...c.actor, name: c.user.name });

export async function uploadSheetAction(fd: FormData): Promise<Result<{ id: string }>> {
  return run("payroll.edit", async (c) => {
    const file = fd.get("file");
    if (!(file instanceof File) || !file.size) throw new UserError("fileRequired");
    if (file.size > 15 * 1024 * 1024) throw new UserError("fileTooBig");
    const period = str(fd, "month");
    if (!isValidPeriod(period)) throw new UserError("payrollNoMonth");
    const named = monthIn(file.name);
    if (named && named !== period && !flag(fd, "monthOk")) throw new UserError("monthDiffers", { file: fmtPeriod(named, c.locale), period });
    const s = await uploadSalarySheet(who(c), { companyId: str(fd, "companyId"), period, fileName: file.name, bytes: Buffer.from(await file.arrayBuffer()), note: opt(fd, "note") });
    return { message: c.t.salary.done.uploaded, data: { id: s.id } };
  });
}

export async function sheetColumnsAction(fd: FormData): Promise<Result> {
  return run("payroll.edit", async (c) => {
    const columns: Partial<Columns> = {};
    for (const k of COLUMN_KEYS) columns[k] = Number(str(fd, k)) || null;
    await setSheetColumns(who(c), str(fd, "id"), columns);
    return { message: c.t.salary.done.reread };
  });
}

export async function rowDriverAction(rows: { rowId: string; driverId: string | null }[]): Promise<Result> {
  return run("payroll.edit", async (c) => {
    for (const r of rows.slice(0, 500)) await setRowDriver(who(c), [String(r.rowId)], r.driverId ? String(r.driverId) : null);
    return { message: c.t.salary.done.matched };
  });
}

export async function acceptPointAction(rowId: string, code: string, on: boolean): Promise<Result> {
  return run("payroll.edit", async (c) => { await acceptPoint(who(c), String(rowId), String(code), Boolean(on)); });
}

export async function skipRowAction(rowId: string, skip: boolean): Promise<Result> {
  return run("payroll.edit", async (c) => { await skipRow(who(c), String(rowId), Boolean(skip)); });
}

export async function sheetTotalAction(fd: FormData): Promise<Result> {
  return run("payroll.edit", async (c) => {
    await setSheetTotal(who(c), str(fd, "id"), optAmount(fd, "typed"), opt(fd, "reason"));
    return { message: c.t.salary.done.saved };
  });
}

const KINDS: DriverKind[] = ["KAFALA", "FREELANCER"];

/** Registers the person of one row as a new driver and puts the row on that driver. */
export async function newDriverFromRowAction(fd: FormData): Promise<Result> {
  return run("payroll.edit", async (c) => {
    if (!c.user.can("drivers.edit") && !c.user.can("salary.decide")) throw new UserError("denied");
    const row = await db.salaryRow.findFirst({ where: { id: str(fd, "rowId"), sheet: { organizationId: c.actor.organizationId, status: "DRAFT" } }, include: { sheet: true } });
    if (!row) throw new UserError("generic");
    const name = str(fd, "name").replace(/\s+/g, " ");
    if (!name) throw new UserError("nameRequired");
    const phone = str(fd, "phone") ? normalisePhone(str(fd, "phone")) : null;
    if (phone && !/^\+\d{9,15}$/.test(phone)) throw new UserError("phoneFormat");
    if (phone && !flag(fd, "anyway")) {
      const twin = await db.driver.findFirst({ where: { company: { organizationId: c.actor.organizationId }, OR: [{ phone }, { whatsapp: phone }] } });
      if (twin) throw new UserError("phoneUsed", { name: twin.fullNameEn });
    }
    const d = await createDriver(c, { companyId: row.sheet.companyId, name, kind: oneOf(fd, "kind", KINDS, "FREELANCER"), phone, sheetName: row.name });
    await setRowDriver(who(c), [row.id], d.id);
    return { message: plural(c.t.salary.done.added, 1, c.locale) };
  });
}

async function createDriver(c: Context, x: { companyId: string; name: string; kind: DriverKind; phone: string | null; sheetName: string | null }) {
  return db.$transaction(async (tx) => {
    const d = await tx.driver.create({ data: { companyId: x.companyId, fullNameEn: x.name, kind: x.kind, phone: x.phone, status: "ACTIVE", sheetNames: x.sheetName ? [x.sheetName] : [] } });
    await tx.driverStatusChange.create({ data: { driverId: d.id, toStatus: "ACTIVE", changedBy: c.actor.userId } });
    await audit(tx, { ...c.actor, action: "create", entity: "Driver", entityId: d.id, data: { name: d.fullNameEn } });
    return d;
  });
}

/** First month only: everybody who is not known yet becomes a driver. The same name is taken as the same person, and is checked in the next step. */
export async function allNewDriversAction(fd: FormData): Promise<Result> {
  return run("payroll.edit", async (c) => {
    const sheet = await db.salarySheet.findFirst({ where: { id: str(fd, "id"), organizationId: c.actor.organizationId, status: "DRAFT" }, include: { rows: { where: { driverId: null, skip: false, id: { in: str(fd, "rows")?.split(",") ?? [] } }, orderBy: { rowNo: "asc" } } } });
    if (!sheet) throw new UserError("payrollOnlyDraft");
    const people: { name: string; kind: DriverKind; rows: string[] }[] = [];
    for (const r of sheet.rows) {
      if (!r.name) continue;
      const same = people.find((p) => sameName(p.name, r.name!));
      // Somebody who works on another person's courier account is, as far as the sheet tells, a freelancer.
      if (same) { same.rows.push(r.id); if (!r.name2) same.kind = "KAFALA"; }
      else people.push({ name: r.name.replace(/\s+/g, " "), kind: r.name2 || !r.courierId ? "FREELANCER" : "KAFALA", rows: [r.id] });
    }
    for (const p of people) {
      const d = await createDriver(c, { companyId: sheet.companyId, name: p.name, kind: p.kind, phone: null, sheetName: null });
      await setRowDriver(who(c), p.rows, d.id);
    }
    return { message: plural(c.t.salary.done.added, people.length, c.locale) };
  });
}

/** The chosen amounts of one or more drivers. Amounts come as text, so nothing is rounded on the way. */
export async function decideAction(sheetId: string, list: { driverId: string; already: string | null; take: string; parts?: Part[]; note?: string }[]): Promise<Result> {
  return run("salary.decide", async (c) => {
    const money = (s: string) => {
      if (!/^\d{1,10}(\.\d{1,2})?$/.test(String(s))) throw new UserError("amount");
      return D(s);
    };
    const clean: Decision[] = list.slice(0, 500).map((x) => ({
      driverId: String(x.driverId), already: x.already === null ? null : money(x.already), take: money(x.take), note: x.note?.slice(0, 300) ?? null,
      parts: x.parts?.map((p) => ({ loanId: p.loanId ? String(p.loanId) : null, amount: money(p.amount).toFixed(2) })),
    }));
    await decide(who(c), String(sheetId), clean);
    return { message: c.t.salary.done.saved };
  });
}

export async function approveSheetAction(fd: FormData): Promise<Result> {
  return run("salary.approve", async (c) => {
    const n = (k: string) => { const v = str(fd, k); if (!/^-?\d+(\.\d{1,2})?$/.test(v)) throw new UserError("generic"); return D(v); };
    const r = await approveSheet(who(c), str(fd, "id"), { drivers: Number(str(fd, "drivers")), net: n("net"), take: n("take"), pay: n("pay") });
    return { message: fill(c.t.salary.done.approved, { period: fmtPeriod(r.period, c.locale), pay: c.money(r.pay) }) };
  });
}

export async function cancelSheetAction(fd: FormData): Promise<Result> {
  return run("payroll.edit", async (c) => {
    const s = await db.salarySheet.findFirst({ where: { id: str(fd, "id"), organizationId: c.actor.organizationId } });
    if (s?.status === "POSTED" && !c.user.can("salary.approve")) throw new UserError("denied");
    const r = await cancelSheet(who(c), str(fd, "id"), str(fd, "reason"));
    return { message: fill(c.t.salary.done.cancelled, { period: fmtPeriod(r.period, c.locale) }) };
  });
}
