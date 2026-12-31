/**
 * The company's own salary Excel: upload, say who is who, check, choose what to take for borrowed money, approve.
 * Nothing touches a driver's account before the approval, and everything is posted together or not at all.
 */
import { Prisma } from "@prisma/client";
import { db } from "../db";
import { audit } from "../audit";
import { D } from "../money";
import { currentPeriod, isValidPeriod, periodRange, todayUTC, toDateOnly } from "../dates";
import { readDriverNumber } from "../driver-number";
import { UserError } from "../errors";
import { getBalances, loanOutstanding, repayLoan, unpaidSalaries, type Actor, type Tx } from "../ledger";
import { readStoredFile, storeFile } from "../storage";
import { checkDecision, checkRows, isOpen, ONLY_INFO, outcome, owedTotal, split, type CheckDriver, type CheckRow, type Owed, type Part, type Point, type PointCode } from "./check";
import { readSalarySheet, SheetError, type Columns, type ReadSheet, type RowNote } from "./read";

type Person = Actor & { name: string };
type Client = Tx | typeof db;
const json = (v: unknown) => v as Prisma.InputJsonValue;

async function read(bytes: Buffer, period: string, columns?: Partial<Columns>) {
  try {
    return await readSalarySheet(bytes, period, columns);
  } catch (e) {
    if (e instanceof SheetError) throw new UserError(e.why === "file" ? "sheetFile" : e.why === "heading" ? "sheetHeading" : "sheetEmpty");
    throw e;
  }
}

/** Finds the driver of every row that carries a correct Driver Number. */
async function rowsFor(tx: Client, organizationId: string, s: ReadSheet) {
  const numbers = s.rows.flatMap((r) => { const n = readDriverNumber(r.numberText); return n.ok ? [n.number] : []; });
  const drivers = await tx.driver.findMany({ where: { number: { in: numbers }, company: { organizationId } }, select: { id: true, number: true } });
  const by = new Map(drivers.map((d) => [d.number, d.id]));
  return s.rows.map((r) => {
    const n = readDriverNumber(r.numberText);
    const driverId = n.ok ? (by.get(n.number) ?? null) : null;
    return {
      rowNo: r.rowNo, numberText: r.numberText, name: r.name, name2: r.name2, courierId: r.courierId, net: r.net, netText: r.netText, advance: r.advance,
      cells: json(r.cells), notes: json(r.notes), driverId, matchedHow: driverId ? "NUMBER" : null,
    };
  });
}

const sheetData = (s: ReadSheet) => ({ tabName: s.tabName, headerRow: s.headerRow, headers: json(s.headers), columns: json(s.columns), rowsTotal: s.rowsTotal, fileTotal: s.fileTotal });

export async function uploadSalarySheet(actor: Person, input: { companyId: string; period: string; fileName: string; bytes: Buffer; note?: string | null }) {
  const company = await db.company.findFirst({ where: { id: input.companyId, organizationId: actor.organizationId } });
  if (!company) throw new UserError("companyRequired");
  if (!isValidPeriod(input.period)) throw new UserError("payrollNoMonth");
  if (input.period > currentPeriod()) throw new UserError("sheetFuture");
  const same = await db.salarySheet.findFirst({ where: { companyId: company.id, period: input.period, status: { not: "CANCELLED" } } });
  if (same) throw new UserError("sheetExists", { period: input.period, company: company.code });
  const s = await read(input.bytes, input.period);
  const file = await storeFile(actor.organizationId, input.fileName, input.bytes);
  const twin = await db.salarySheet.findFirst({ where: { fileId: file.id, status: { not: "CANCELLED" } } });
  if (twin) throw new UserError("sheetSameFile", { period: twin.period });
  return db.$transaction(async (tx) => {
    const sheet = await tx.salarySheet.create({
      data: {
        organizationId: actor.organizationId, companyId: company.id, period: input.period, fileId: file.id, fileName: input.fileName, note: input.note || null,
        createdById: actor.userId, createdByName: actor.name, ...sheetData(s), rows: { create: await rowsFor(tx, actor.organizationId, s) },
      },
    });
    await audit(tx, { ...actor, action: "upload", entity: "SalarySheet", entityId: sheet.id, data: { period: input.period, n: s.rows.length } });
    return sheet;
  }, { timeout: 60_000 });
}

/** The sheet, locked, so two people never change it at the same moment. */
async function draft(tx: Tx, actor: Actor, id: string) {
  const s = await tx.salarySheet.findFirst({ where: { id, organizationId: actor.organizationId } });
  if (!s) throw new UserError("payrollNotFound");
  await tx.$queryRaw`SELECT id FROM "SalarySheet" WHERE id = ${id} FOR UPDATE`;
  const now = await tx.salarySheet.findUniqueOrThrow({ where: { id } });
  if (now.status !== "DRAFT") throw new UserError("payrollOnlyDraft");
  return now;
}

/** Reads the kept file again with other columns. What was matched and decided starts again, so nothing old stays behind. */
export async function setSheetColumns(actor: Person, id: string, columns: Partial<Columns>) {
  const sheet = await db.salarySheet.findFirst({ where: { id, organizationId: actor.organizationId }, include: { file: true } });
  if (!sheet) throw new UserError("payrollNotFound");
  const s = await read(await readStoredFile(sheet.file.storageKey), sheet.period, columns);
  await db.$transaction(async (tx) => {
    await draft(tx, actor, id);
    await tx.salaryLine.deleteMany({ where: { sheetId: id } }); // a draft: nothing was posted yet
    await tx.salaryRow.deleteMany({ where: { sheetId: id } });
    await tx.salarySheet.update({ where: { id }, data: { ...sheetData(s), typedTotal: null, totalReason: null, rows: { create: await rowsFor(tx, actor.organizationId, s) } } });
    await audit(tx, { ...actor, action: "columns", entity: "SalarySheet", entityId: id, data: { period: sheet.period } });
  }, { timeout: 60_000 });
}

/** A changed row makes an earlier decision for that driver worthless: it is asked again. */
const forget = (tx: Tx, sheetId: string, driverIds: (string | null)[]) =>
  tx.salaryLine.deleteMany({ where: { sheetId, driverId: { in: driverIds.filter((x): x is string => Boolean(x)) } } });

async function draftRow(tx: Tx, actor: Actor, rowId: string) {
  const r = await tx.salaryRow.findFirst({ where: { id: rowId, sheet: { organizationId: actor.organizationId } } });
  if (!r) throw new UserError("generic");
  await draft(tx, actor, r.sheetId);
  return r;
}

/** Says which driver a row is. The name in the Excel is remembered for this driver, so next month nobody has to ask. */
export async function setRowDriver(actor: Person, rowIds: string[], driverId: string | null) {
  await db.$transaction(async (tx) => {
    const driver = driverId ? await tx.driver.findFirst({ where: { id: driverId, company: { organizationId: actor.organizationId } } }) : null;
    if (driverId && !driver) throw new UserError("driverRequired");
    for (const rowId of rowIds) {
      const r = await draftRow(tx, actor, rowId);
      await tx.salaryRow.update({ where: { id: r.id }, data: { driverId, matchedHow: driverId ? "PERSON" : null, matchedBy: driverId ? actor.name : null, accepted: driverId ? json([{ code: "NAME_DIFFERENT", by: actor.name, at: new Date().toISOString() }]) : json([]) } });
      await forget(tx, r.sheetId, [r.driverId, driverId]);
    }
  });
}

/** A person looked at a point and says it is right. Points that must be put right cannot be accepted. */
export async function acceptPoint(actor: Person, rowId: string, code: string, on: boolean) {
  await db.$transaction(async (tx) => {
    const r = await draftRow(tx, actor, rowId);
    if (["NO_DRIVER", "NUMBER_SHAPE", "NUMBER_DIGIT", "NUMBER_UNKNOWN", "NUMBER_IS_DATE", "NET_MISSING", "NET_UNREADABLE", "ADVANCE_UNREADABLE"].includes(code)) throw new UserError("generic");
    const rest = (r.accepted as { code: string }[]).filter((x) => x.code !== code);
    await tx.salaryRow.update({ where: { id: r.id }, data: { accepted: json(on ? [...rest, { code, by: actor.name, at: new Date().toISOString() }] : rest) } });
  });
}

/** Leaves a row out: it is not a salary. It stays in the record, with the name of the person who said so. */
export async function skipRow(actor: Person, rowId: string, skip: boolean) {
  await db.$transaction(async (tx) => {
    const r = await draftRow(tx, actor, rowId);
    await tx.salaryRow.update({ where: { id: r.id }, data: { skip, matchedBy: actor.name } });
    await forget(tx, r.sheetId, [r.driverId]);
  });
}

export async function setSheetTotal(actor: Person, id: string, typed: Prisma.Decimal | null, reason: string | null) {
  await db.$transaction(async (tx) => {
    const s = await draft(tx, actor, id);
    await tx.salarySheet.update({ where: { id: s.id }, data: { typedTotal: typed, totalReason: reason ? `${reason} (${actor.name})` : null } });
  });
}

// ─── What a driver owes ─────────────────────────────────────────────────────

export interface OwedNow extends Owed {
  /** Everything between the driver and the company, without salaries that were approved but not paid yet. */
  position: Prisma.Decimal;
}

export async function owedNow(client: Client, driverId: string): Promise<OwedNow> {
  const [b, open, loans] = await Promise.all([
    getBalances(driverId, client), unpaidSalaries([driverId], client),
    client.loan.findMany({ where: { driverId, status: "ACTIVE" }, orderBy: [{ issueDate: "asc" }, { createdAt: "asc" }] }),
  ]);
  const waiting = open.reduce((a, l) => a.plus(l.left), D(0));
  const left = await Promise.all(loans.map((l) => loanOutstanding(l.id, client)));
  return {
    current: Prisma.Decimal.max(waiting.minus(b.current), 0),
    loans: loans.map((l, i) => ({ loanId: l.id, left: left[i], monthly: l.monthlyInstalment })).filter((l) => l.left.gt(0)),
    position: b.net.minus(waiting),
  };
}

/** Rows of one driver in one sheet, added together. */
function sumFor(rows: { driverId: string | null; skip: boolean; net: Prisma.Decimal | null; advance: Prisma.Decimal | null }[], driverId: string) {
  const mine = rows.filter((r) => r.driverId === driverId && !r.skip);
  return { net: mine.reduce((a, r) => a.plus(r.net ?? 0), D(0)), advance: mine.reduce((a, r) => a.plus(r.advance ?? 0), D(0)), n: mine.length };
}

export interface Decision {
  driverId: string;
  /** Money that the Excel already took for something the driver owes here. */
  already: Prisma.Decimal | null;
  take: Prisma.Decimal;
  /** Which debts it pays. Left out: the oldest first. */
  parts?: Part[];
  note?: string | null;
}

/** A person chooses how much is taken from this salary. The system never chooses. */
export async function decide(actor: Person, sheetId: string, list: Decision[]) {
  await db.$transaction(async (tx) => {
    await draft(tx, actor, sheetId);
    const rows = await tx.salaryRow.findMany({ where: { sheetId, driverId: { in: list.map((d) => d.driverId) } } });
    for (const d of list) {
      const { net, n } = sumFor(rows, d.driverId);
      if (!n) throw new UserError("driverRequired");
      const owed = await owedNow(tx, d.driverId);
      const already = d.already ?? D(0);
      const parts = d.parts?.length ? d.parts : split(already.plus(d.take), owed);
      const wrong = checkDecision(net, already, d.take, parts, owed);
      if (wrong) {
        const who = await tx.driver.findUniqueOrThrow({ where: { id: d.driverId }, select: { fullNameEn: true } });
        throw new UserError(wrong === "tooMuchForSalary" ? "takeMoreThanSalary" : wrong === "tooMuchForDebt" ? "takeMoreThanOwed" : "takeParts", { name: who.fullNameEn, net: net.toFixed(2), owed: owedTotal(owed).toFixed(2) });
      }
      const before = owedTotal(owed);
      const { pay, owedAfter } = outcome(net, already, d.take, before);
      const data = { net, already: d.already, take: d.take, pay, owedBefore: before, owedAfter, parts: json(parts), decided: true, decidedBy: actor.name, decidedAt: new Date(), note: d.note || null };
      await tx.salaryLine.upsert({ where: { sheetId_driverId: { sheetId, driverId: d.driverId } }, create: { sheetId, driverId: d.driverId, ...data }, update: data });
    }
  }, { timeout: 60_000 });
}

// ─── Checks ─────────────────────────────────────────────────────────────────

export const checkRow = (r: { id: string; rowNo: number; numberText: string | null; name: string | null; name2: string | null; courierId: string | null; net: Prisma.Decimal | null; notes: Prisma.JsonValue; driverId: string | null; skip: boolean; accepted: Prisma.JsonValue }): CheckRow =>
  ({ ...r, notes: r.notes as unknown as RowNote[], accepted: r.accepted as unknown as { code: string }[] });

/** Everything the checks need to know about the drivers in a sheet: their names, last salary and other sheets of the month. */
export async function checkDrivers(client: Client, sheet: { id: string; period: string; organizationId: string }, rows: CheckRow[]) {
  const ids = [...new Set(rows.flatMap((r) => (r.driverId ? [r.driverId] : [])))];
  const typed = rows.flatMap((r) => { const n = readDriverNumber(r.numberText); return n.ok ? [n.number] : []; });
  const [drivers, lines, others, known] = await Promise.all([
    client.driver.findMany({ where: { id: { in: ids } }, select: { id: true, number: true, fullNameEn: true, fullNameAr: true, sheetNames: true, status: true, exitDate: true } }),
    client.salaryLine.findMany({ where: { driverId: { in: ids }, sheet: { status: "POSTED", period: { lt: sheet.period } } }, orderBy: { sheet: { period: "desc" } }, select: { driverId: true, net: true } }),
    client.salaryRow.findMany({ where: { driverId: { in: ids }, skip: false, sheetId: { not: sheet.id }, sheet: { period: sheet.period, status: { not: "CANCELLED" } } }, select: { driverId: true, sheet: { select: { company: { select: { code: true } } } } } }),
    client.driver.findMany({ where: { number: { in: typed }, company: { organizationId: sheet.organizationId } }, select: { number: true } }),
  ]);
  const map = new Map<string, CheckDriver>(drivers.map((d) => [d.id, {
    id: d.id, number: d.number, name: d.fullNameEn, nameAr: d.fullNameAr, sheetNames: d.sheetNames,
    // Somebody who left during or after this month still gets the last salary without a question.
    left: d.status === "EXITED" && (!d.exitDate || d.exitDate < periodRange(sheet.period).start),
    lastNet: lines.find((l) => l.driverId === d.id)?.net ?? null, otherSheet: others.find((o) => o.driverId === d.id)?.sheet.company.code ?? null,
  }]));
  return { map, known: new Set(known.map((d) => d.number)) };
}

export interface SheetState {
  points: Map<string, Point[]>;
  /** Sum of the rows that count. */
  total: Prisma.Decimal;
  expected: Prisma.Decimal | null;
  totalOk: boolean;
}

export function totalState(s: { fileTotal: Prisma.Decimal | null; typedTotal: Prisma.Decimal | null; totalReason: string | null }, rows: { skip: boolean; net: Prisma.Decimal | null }[]) {
  const total = rows.reduce((a, r) => (r.skip || !r.net ? a : a.plus(r.net)), D(0));
  const expected = s.fileTotal ?? s.typedTotal;
  return { total, expected, totalOk: Boolean(expected && expected.equals(total)) || Boolean(expected && s.totalReason) };
}

// ─── Approve and cancel ─────────────────────────────────────────────────────

/** Puts the whole sheet on the drivers' accounts. The amounts the person saw on the screen come along and must still be true. */
export async function approveSheet(actor: Person, id: string, seen: { drivers: number; net: Prisma.Decimal; take: Prisma.Decimal; pay: Prisma.Decimal }) {
  return db.$transaction(async (tx) => {
    const sheet = await draft(tx, actor, id);
    const raw = await tx.salaryRow.findMany({ where: { sheetId: id }, orderBy: { rowNo: "asc" } });
    const rows = raw.map(checkRow);
    const { map, known } = await checkDrivers(tx, sheet, rows);
    const points = checkRows(rows, map, known);
    const open = [...points.values()].flat().filter(isOpen).length;
    if (open) throw new UserError("sheetOpenPoints", { n: open });
    const totals = totalState(sheet, raw);
    if (!totals.totalOk) throw new UserError("sheetTotal");

    const ids = [...new Set(raw.filter((r) => !r.skip && r.driverId).map((r) => r.driverId!))];
    const lines = new Map((await tx.salaryLine.findMany({ where: { sheetId: id } })).map((l) => [l.driverId, l]));
    const date = toDateOnly(periodRange(sheet.period).end > todayUTC() ? todayUTC() : periodRange(sheet.period).end);
    let sumNet = D(0), sumTake = D(0), sumPay = D(0);
    for (const driverId of ids) {
      const { net, advance } = sumFor(raw, driverId);
      const driver = await tx.driver.findUniqueOrThrow({ where: { id: driverId }, select: { fullNameEn: true, companyId: true, sheetNames: true } });
      const owed = await owedNow(tx, driverId);
      const before = owedTotal(owed);
      const line = lines.get(driverId);
      // A decision is needed when the driver owes something and has a salary to take it from, or when the Excel already cut an advance.
      if (!line?.decided && ((before.gt(0) && net.gt(0)) || advance.gt(0))) throw new UserError("sheetUndecided", { name: driver.fullNameEn });
      if (line && !line.net.equals(net)) throw new UserError("sheetChanged", { name: driver.fullNameEn });
      if (advance.gt(0) && line?.already === null) throw new UserError("sheetUndecided", { name: driver.fullNameEn });
      const already = line?.already ?? D(0), take = line?.take ?? D(0);
      const parts = (line?.parts ?? []) as unknown as Part[];
      if (checkDecision(net, already, take, parts, owed)) throw new UserError("sheetChanged", { name: driver.fullNameEn });
      const { pay, owedAfter } = outcome(net, already, take, before);
      const saved = { net, take, pay, owedBefore: before, owedAfter };
      const done = await tx.salaryLine.upsert({ where: { sheetId_driverId: { sheetId: id, driverId } }, create: { sheetId: id, driverId, ...saved }, update: saved });

      const earned = net.plus(already);
      if (!earned.isZero()) {
        await tx.driverTransaction.create({
          data: { companyId: driver.companyId, driverId, date, type: "EARNING", account: "CURRENT", amount: earned, period: sheet.period, reference: `salary-sheet:${id}`, salaryLineId: done.id, createdBy: actor.userId },
        });
      }
      for (const p of parts) {
        if (!p.loanId) continue; // borrowed money stands on the pay account itself: paying less brings it down
        const r = await repayLoan(tx, actor, { loanId: p.loanId, amount: p.amount, date, method: "DEDUCTION", period: sheet.period, salaryLineId: done.id });
        if (!r?.amount.equals(p.amount)) throw new UserError("sheetChanged", { name: driver.fullNameEn });
      }
      // The proof: the account must have moved by exactly what this salary says. If not, nothing at all is saved.
      const b = await getBalances(driverId, tx);
      const expected = owed.position.plus(net).plus(already);
      const waiting = (await unpaidSalaries([driverId], tx)).reduce((a, l) => a.plus(l.left), D(0));
      if (!b.net.minus(waiting).equals(expected)) throw new Error(`Salary proof failed for ${driverId}`);

      const names = raw.filter((r) => r.driverId === driverId && r.name).map((r) => r.name!);
      const more = [...new Set(names)].filter((n) => !driver.sheetNames.includes(n) && n !== driver.fullNameEn);
      if (more.length) await tx.driver.update({ where: { id: driverId }, data: { sheetNames: [...driver.sheetNames, ...more].slice(-12) } });
      sumNet = sumNet.plus(net); sumTake = sumTake.plus(take); sumPay = sumPay.plus(pay);
    }
    if (!sumNet.equals(totals.total)) throw new Error("Salary total proof failed");
    if (ids.length !== seen.drivers || !sumNet.equals(seen.net) || !sumTake.equals(seen.take) || !sumPay.equals(seen.pay)) throw new UserError("payChanged");
    await tx.salaryLine.deleteMany({ where: { sheetId: id, driverId: { notIn: ids } } });
    await tx.salarySheet.update({ where: { id }, data: { status: "POSTED", postedAt: new Date(), postedById: actor.userId, postedByName: actor.name } });
    await audit(tx, { ...actor, action: "approve", entity: "SalarySheet", entityId: id, data: { period: sheet.period, n: ids.length, amount: sumPay.toFixed(2) } });
    return { period: sheet.period, drivers: ids.length, pay: sumPay };
  }, { timeout: 120_000, isolationLevel: "Serializable" });
}

/** Closes a draft, or undoes an approved sheet with opposite entries. Nothing is ever deleted. */
export async function cancelSheet(actor: Person, id: string, reason: string) {
  if (!reason) throw new UserError("reasonRequired");
  return db.$transaction(async (tx) => {
    const s = await tx.salarySheet.findFirst({ where: { id, organizationId: actor.organizationId } });
    if (!s) throw new UserError("payrollNotFound");
    await tx.$queryRaw`SELECT id FROM "SalarySheet" WHERE id = ${id} FOR UPDATE`;
    if (s.status === "CANCELLED") return s;
    if (s.status === "POSTED") {
      const paid = await tx.salaryPaid.count({ where: { line: { sheetId: id }, transaction: { reversedBy: null } } });
      if (paid) throw new UserError("sheetPaid", { n: paid });
      const entries = await tx.driverTransaction.findMany({ where: { salaryLine: { sheetId: id }, type: { not: "REVERSAL" }, reversedBy: null } });
      for (const t of entries) {
        await tx.driverTransaction.create({
          data: { companyId: t.companyId, driverId: t.driverId, date: todayUTC(), type: "REVERSAL", account: t.account, amount: D(t.amount).neg(), reversesId: t.id, period: t.period, loanId: t.loanId, description: reason, createdBy: actor.userId },
        });
        if (t.loanId) await tx.loan.update({ where: { id: t.loanId }, data: { status: "ACTIVE" } });
      }
    }
    const r = await tx.salarySheet.update({ where: { id }, data: { status: "CANCELLED", cancelledAt: new Date(), cancelledBy: actor.name, cancelReason: reason } });
    await audit(tx, { ...actor, action: "cancel", entity: "SalarySheet", entityId: id, data: { period: s.period, reason } });
    return r;
  }, { timeout: 120_000 });
}

export { ONLY_INFO, type PointCode };
