import "server-only";
import { Prisma } from "@prisma/client";
import type { CurrentUser } from "../auth";
import { isoDay } from "../dates";
import { db } from "../db";
import { driverNumber } from "../driver-number";
import { D } from "../money";
import { checkRows, isOpen, knownName, owedTotal, type Part } from "./check";
import { nameLikeness, sameName, type Columns, type Heading } from "./read";
import { checkDrivers, checkRow, owedNow, totalState } from "./service";

const n = (v: Prisma.Decimal | null | undefined) => (v === null || v === undefined ? null : Number(v));

export interface Person { id: string; name: string; nameAr: string | null; photoId: string | null; number: string; kind: "KAFALA" | "FREELANCER"; left: boolean }
const personSelect = { id: true, number: true, kind: true, fullNameEn: true, fullNameAr: true, photoFileId: true, sheetNames: true, status: true } as const;
const person = (d: { id: string; number: number; kind: "KAFALA" | "FREELANCER"; fullNameEn: string; fullNameAr: string | null; photoFileId: string | null; status: string }): Person =>
  ({ id: d.id, name: d.fullNameEn, nameAr: d.fullNameAr, photoId: d.photoFileId, number: driverNumber(d.number), kind: d.kind, left: d.status === "EXITED" });

export async function loadSheets(user: CurrentUser) {
  const list = await db.salarySheet.findMany({
    where: { organizationId: user.organizationId }, orderBy: [{ period: "desc" }, { createdAt: "desc" }],
    include: { company: { select: { code: true } }, rows: { select: { driverId: true, skip: true, net: true } }, lines: { select: { take: true, already: true, pay: true, paid: { where: { transaction: { reversedBy: null } }, select: { amount: true } } } } },
  });
  return list.map((s) => {
    const live = s.rows.filter((r) => !r.skip);
    const add = (f: (l: (typeof s.lines)[number]) => Prisma.Decimal) => Number(s.lines.reduce((a, l) => a.plus(f(l)), D(0)));
    return {
      id: s.id, period: s.period, status: s.status, company: s.company.code, fileName: s.fileName, drivers: new Set(live.map((r) => r.driverId).filter(Boolean)).size, rows: live.length,
      unknown: live.filter((r) => !r.driverId).length, net: Number(live.reduce((a, r) => a.plus(r.net ?? 0), D(0))), take: add((l) => l.take), pay: add((l) => l.pay),
      paid: add((l) => l.paid.reduce((a, p) => a.plus(p.amount), D(0))), by: s.createdByName, approvedBy: s.postedByName, at: s.createdAt.toISOString(),
    };
  });
}

export interface OwedItem { key: string; kind: "loan" | "entry"; type: string; date: string; text: string | null; amount: number; total: number | null; monthly: number | null }

/** Why does the driver owe this? The open loans, and the newest entries that explain the rest. */
async function reasons(driverId: string, current: Prisma.Decimal, loans: { loanId: string; left: Prisma.Decimal; monthly: Prisma.Decimal | null }[]): Promise<OwedItem[]> {
  const rows = await db.loan.findMany({ where: { id: { in: loans.map((l) => l.loanId) } } });
  const out: OwedItem[] = loans.map((l) => {
    const x = rows.find((r) => r.id === l.loanId)!;
    return { key: l.loanId, kind: "loan", type: x.type, date: isoDay(x.issueDate), text: x.reason, amount: Number(l.left), total: Number(x.principal), monthly: n(x.monthlyInstalment) };
  });
  if (current.gt(0)) {
    const entries = await db.driverTransaction.findMany({
      where: { driverId, account: "CURRENT", amount: { lt: 0 }, reversedBy: null, type: { notIn: ["SALARY_PAYMENT", "LOAN_REPAYMENT", "REVERSAL"] } }, orderBy: [{ date: "desc" }, { createdAt: "desc" }], take: 30,
    });
    let rest = current;
    for (const e of entries) {
      if (rest.lte(0)) break;
      const v = Prisma.Decimal.min(rest, D(e.amount).abs());
      out.push({ key: e.id, kind: "entry", type: e.type, date: isoDay(e.date), text: e.description, amount: Number(v), total: Number(D(e.amount).abs()), monthly: null });
      rest = rest.minus(v);
    }
  }
  return out;
}

export async function loadSheet(user: CurrentUser, id: string) {
  const s = await db.salarySheet.findFirst({
    where: { id, organizationId: user.organizationId },
    include: {
      company: { select: { id: true, code: true, nameEn: true, nameAr: true } }, rows: { orderBy: { rowNo: "asc" }, include: { driver: { select: personSelect } } },
      lines: { include: { driver: { select: personSelect }, paid: { where: { transaction: { reversedBy: null } }, select: { amount: true, transaction: { select: { date: true } } } } } },
    },
  });
  if (!s) return null;
  const draft = s.status === "DRAFT";
  const raw = s.rows.map(checkRow);
  const { map, known } = await checkDrivers(db, s, raw);
  const points = checkRows(raw, map, known);
  const totals = totalState(s, s.rows);
  const all = draft && s.rows.some((r) => !r.driverId) ? await db.driver.findMany({ where: { company: { organizationId: user.organizationId } }, select: personSelect }) : [];
  const taken = new Set(s.rows.flatMap((r) => (r.driverId ? [r.driverId] : [])));

  const rows = s.rows.map((r) => {
    // Who could this be? Only ever a suggestion: a person has to say yes.
    const guess = r.driverId || r.skip || !r.name ? null : all
      .map((d) => ({ d, score: knownName({ name: d.fullNameEn, nameAr: d.fullNameAr, sheetNames: d.sheetNames }, r.name) ? 1 : Math.max(nameLikeness(d.fullNameEn, r.name!), ...d.sheetNames.map((x) => nameLikeness(x, r.name!))) * 0.9 - (taken.has(d.id) ? 0.2 : 0) }))
      .filter((x) => x.score >= 0.45).sort((a, b) => b.score - a.score);
    const sure = guess ? guess.filter((x) => x.score === 1).length === 1 : false;
    return {
      id: r.id, rowNo: r.rowNo, numberText: r.numberText, name: r.name, name2: r.name2, courierId: r.courierId, net: n(r.net), netText: r.netText, advance: n(r.advance), cells: r.cells as unknown as { h: string; v: string }[],
      driver: r.driver ? person(r.driver) : null, how: r.matchedHow, by: r.matchedBy, skip: r.skip, points: points.get(r.id)!, open: points.get(r.id)!.filter(isOpen).length,
      guesses: (guess ?? []).slice(0, 3).map((x) => person(x.d)), sure,
      accepted: r.accepted as unknown as { code: string; by: string; at: string }[],
    };
  });

  const ids = [...new Set(s.rows.filter((r) => !r.skip && r.driverId).map((r) => r.driverId!))];
  const lines = await Promise.all(ids.map(async (driverId) => {
    const mine = s.rows.filter((r) => r.driverId === driverId && !r.skip);
    const net = mine.reduce((a, r) => a.plus(r.net ?? 0), D(0));
    const advance = mine.reduce((a, r) => a.plus(r.advance ?? 0), D(0));
    const line = s.lines.find((l) => l.driverId === driverId) ?? null;
    const owed = draft ? await owedNow(db, driverId) : null;
    const before = owed ? owedTotal(owed) : D(line?.owedBefore);
    // An amount that is higher than what is owed or earned now is no longer a decision.
    const valid = !draft || (Boolean(line?.decided) && line!.net.equals(net) && D(line!.owedBefore).equals(before));
    const needed = draft && ((before.gt(0) && net.gt(0)) || advance.gt(0));
    const take = valid ? D(line?.take) : D(0);
    const already = valid ? (line?.already ?? null) : null;
    const pay = Prisma.Decimal.max(net, 0).minus(take);
    // What the company already cut in the Excel, for the person who decides.
    const cuts = mine.flatMap((r) => (r.cells as unknown as { h: string; v: string }[])).filter((c) => /^-\d/.test(c.v) && !/net|differ/i.test(c.h));
    return {
      id: line?.id ?? null, driver: person(mine[0].driver!), rows: mine.map((r) => r.rowNo), net: Number(net), advance: Number(advance), owed: Number(before),
      owes: owed ? await reasons(driverId, owed.current, owed.loans) : [], owedCurrent: owed ? Number(owed.current) : 0,
      agreed: owed ? Number(Prisma.Decimal.min(owed.loans.reduce((a, l) => a.plus(l.monthly ? Prisma.Decimal.min(l.monthly, l.left) : 0), D(0)), Prisma.Decimal.max(net, 0))) : 0,
      needed, decided: !needed || (valid && Boolean(line?.decided) && !(advance.gt(0) && already === null)), chosen: valid && Boolean(line?.decided), decidedBy: line?.decidedBy ?? null, note: line?.note ?? null,
      take: Number(take), already: already === null ? null : Number(already), pay: Number(pay), after: Number(draft ? before.minus(already ?? 0).minus(take).plus(net.lt(0) ? net.abs() : 0) : D(line?.owedAfter)),
      parts: (line?.parts ?? []) as unknown as Part[], cuts: cuts.map((c) => ({ h: c.h, v: Number(c.v) })),
      paid: Number((line?.paid ?? []).reduce((a, p) => a.plus(p.amount), D(0))), paidOn: line?.paid.at(-1)?.transaction.date ? isoDay(line.paid.at(-1)!.transaction.date) : null,
    };
  }));
  lines.sort((a, b) => a.rows[0] - b.rows[0]);
  const sum = (f: (l: (typeof lines)[number]) => number) => Number(lines.reduce((a, l) => a.plus(f(l)), D(0)));
  return {
    id: s.id, period: s.period, status: s.status, company: s.company, fileId: s.fileId, fileName: s.fileName, tab: s.tabName, note: s.note,
    headers: s.headers as unknown as Heading[], columns: s.columns as unknown as Columns, uploadedBy: s.createdByName, uploadedAt: s.createdAt.toISOString(),
    approvedBy: s.postedByName, approvedAt: s.postedAt?.toISOString() ?? null, sameHand: Boolean(s.postedById && s.postedById === s.createdById), cancelledBy: s.cancelledBy, cancelledAt: s.cancelledAt?.toISOString() ?? null, cancelReason: s.cancelReason,
    rows, lines, total: Number(totals.total), expected: n(totals.expected), hasFileTotal: s.fileTotal !== null, totalOk: totals.totalOk, totalReason: s.totalReason,
    sums: { net: sum((l) => l.net), take: sum((l) => l.take), pay: sum((l) => l.pay), already: sum((l) => l.already ?? 0), below: lines.filter((l) => l.net < 0).length, owed: sum((l) => l.owed), after: sum((l) => l.after), paid: sum((l) => l.paid) },
  };
}
export type SheetFile = NonNullable<Awaited<ReturnType<typeof loadSheet>>>;
export type SheetRowView = SheetFile["rows"][number];
export type SheetLineView = SheetFile["lines"][number];

/** One salary slip: every figure from the Excel row, what was taken here, and what is still owed. */
export async function loadSlip(user: CurrentUser, lineId: string) {
  const l = await db.salaryLine.findFirst({
    where: { id: lineId, sheet: { organizationId: user.organizationId } },
    include: { driver: true, sheet: { include: { company: true } }, paid: { where: { transaction: { reversedBy: null } }, include: { transaction: true } } },
  });
  if (!l) return null;
  const [rows, loans] = await Promise.all([
    db.salaryRow.findMany({ where: { sheetId: l.sheetId, driverId: l.driverId, skip: false }, orderBy: { rowNo: "asc" } }),
    db.loan.findMany({ where: { id: { in: (l.parts as unknown as Part[]).flatMap((p) => (p.loanId ? [p.loanId] : [])) } } }),
  ]);
  return { ...l, rows, loans, parts: l.parts as unknown as Part[] };
}

/** Salaries of one driver over the years, newest first. */
export async function loadSalaryHistory(driverId: string) {
  const list = await db.salaryLine.findMany({ where: { driverId, sheet: { status: "POSTED" } }, orderBy: { sheet: { period: "desc" } }, include: { sheet: { select: { id: true, period: true } }, paid: { where: { transaction: { reversedBy: null } }, select: { amount: true } } } });
  return list.map((l) => ({ id: l.id, sheetId: l.sheet.id, period: l.sheet.period, net: Number(l.net), take: Number(l.take), pay: Number(l.pay), paid: Number(l.paid.reduce((a, p) => a.plus(p.amount), D(0))) }));
}
export { sameName };
