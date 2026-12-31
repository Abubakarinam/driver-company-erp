import "server-only";
import type { DocumentType, DriverStatus, HandoverKind, LoanStatus, LoanType, PaymentMethod, TransactionType, VehicleCondition } from "@prisma/client";
import type { CurrentUser } from "../auth";
import { currentPeriod, daysBetween, isoDay, todayUTC } from "../dates";
import { db } from "../db";
import { expiryState, FILE_SLOTS, fileHealth, type SlotState } from "../documents";
import type { ItemState, Mark, PartState, Shot } from "../cars/marks";
import { incidentInclude, incidentViews } from "../cars/incidents";
import { loadCosts, loadMoves } from "../costs/view";
import { driverNumber } from "../driver-number";
import { dueFor, getBalancesFor } from "../ledger";
import { loadSalaryHistory } from "../salary/view";

export interface CarBrief {
  id: string;
  plate: string;
  body: string;
  color: string | null;
  title: string;
}

export interface DriverRow {
  id: string;
  number: string;
  kind: "KAFALA" | "FREELANCER";
  name: string;
  nameAr: string | null;
  photoId: string | null;
  company: string;
  code: string | null;
  iqama: string | null;
  phone: string | null;
  city: string | null;
  status: DriverStatus;
  created: string;
  apps: string[];
  car: CarBrief | null;
  papers: { key: string; state: SlotState }[];
  expired: number;
  soon: number;
  missing: number;
  /** What the company owes the driver; below zero the driver owes. Null for accounts that see no money. */
  net: number | null;
  review: boolean;
}

export const carBrief = (v: { id: string; plateNumber: string; bodyType: string; color: string | null; make: string | null; model: string | null; year?: number | null }): CarBrief => ({
  id: v.id, plate: v.plateNumber, body: v.bodyType, color: v.color, title: [v.make, v.model, v.year].filter(Boolean).join(" "),
});

/** Counts of papers that need attention. A needed paper that is not there, or has no expiry date, counts as missing. */
function paperCounts(papers: { required: boolean; state: SlotState }[]) {
  return {
    expired: papers.filter((p) => p.state === "expired").length,
    soon: papers.filter((p) => p.state === "soon").length,
    missing: papers.filter((p) => p.state === "missing" || (p.required && p.state === "absent")).length,
  };
}

export async function loadDrivers(user: CurrentUser): Promise<DriverRow[]> {
  const list = await db.driver.findMany({
    where: { company: { organizationId: user.organizationId } },
    orderBy: { fullNameEn: "asc" },
    include: {
      company: { select: { code: true } },
      documents: { where: { replacedAt: null }, select: { type: true, expiryDate: true } },
      platformAccounts: { select: { externalId: true } },
      vehicleAssignments: { where: { endDate: null }, select: { vehicle: true } },
    },
  });
  const balances = user.can("money.view") ? await getBalancesFor(list.map((d) => d.id)) : null;
  const today = todayUTC();
  return list.map((d) => {
    // A freelancer is not on the sponsorship of the company, so no paper is asked for.
    const health = fileHealth(d.documents, today).filter((p) => d.kind === "KAFALA" || p.state !== "missing" && p.state !== "absent");
    return {
      id: d.id, number: driverNumber(d.number), kind: d.kind, name: d.fullNameEn, nameAr: d.fullNameAr, photoId: d.photoFileId, company: d.company.code, code: d.employeeCode,
      iqama: d.iqamaNumber ?? (d.iqamaLast4 ? `…${d.iqamaLast4}` : null), phone: d.phone, city: d.city, status: d.status, created: d.createdAt.toISOString(),
      apps: d.platformAccounts.map((a) => a.externalId),
      car: d.vehicleAssignments[0] ? carBrief(d.vehicleAssignments[0].vehicle) : null,
      papers: health.map(({ key, state }) => ({ key, state })), ...paperCounts(health),
      net: balances ? Number(balances.get(d.id)!.net) : null,
      review: d.needsReview,
    };
  });
}

// ─── One driver ─────────────────────────────────────────────────────────────

export interface PaperFile {
  id: string;
  pdf: boolean;
}

export interface Paper {
  id: string;
  type: DocumentType;
  number: string | null;
  issued: string | null;
  expires: string | null;
  state: SlotState;
  daysLeft: number | null;
  /** Part of its life that is still left, 0 to 1. Without an issue date a year is taken as the whole. */
  lifeLeft: number | null;
  verified: boolean;
  notes: string | null;
  front: PaperFile | null;
  back: PaperFile | null;
  replaced: string | null;
}

export interface StatementRow {
  id: string;
  date: string;
  type: TransactionType;
  /** Change of the one running balance. A loan part taken from pay moves nothing between the driver and the company. */
  change: number;
  /** The amount itself, always above zero. */
  size: number;
  balance: number;
  method: PaymentMethod | null;
  period: string | null;
  text: string | null;
  loan: LoanType | null;
  cashBox: { id: string; period: string } | null;
  payroll: { id: string; period: string } | null;
  undone: string | null;
}

export interface LoanView {
  id: string;
  type: LoanType;
  status: LoanStatus;
  total: number;
  left: number;
  monthly: number | null;
  since: string;
  reason: string | null;
}

export interface ConditionView {
  id: string;
  kind: HandoverKind;
  at: string;
  condition: VehicleCondition;
  km: number | null;
  note: string | null;
  by: string | null;
  photos: string[];
  shots: Shot[];
  fuel: number | null;
  clean: string | null;
  place: string | null;
  parts: PartState[];
  items: ItemState[];
  marks: Mark[];
  signs: { driver: string | null; staff: string | null };
}

export interface CarTime {
  id: string;
  car: CarBrief;
  from: string;
  to: string | null;
  days: number;
  rent: number | null;
  notes: string | null;
  purpose: string | null;
  returnBy: string | null;
  kmPerDay: number | null;
  given: ConditionView | null;
  returned: ConditionView | null;
  checks: ConditionView[];
}

export const conditionInclude = {
  orderBy: { at: "asc" }, include: { createdBy: { select: { name: true } }, photos: { orderBy: { position: "asc" }, select: { fileId: true, slot: true, label: true, labelAr: true } } },
} as const;

interface ConditionRow {
  id: string; kind: HandoverKind; at: Date; condition: VehicleCondition; odometerKm: number | null; note: string | null;
  createdBy: { name: string } | null; photos: { fileId: string; slot: string | null; label: string | null; labelAr: string | null }[];
  fuel: number | null; clean: string | null; place: string | null; parts: unknown; items: unknown; marks: unknown; driverSignId: string | null; staffSignId: string | null;
}
export const conditionView = (h: ConditionRow): ConditionView => ({
  id: h.id, kind: h.kind, at: h.at.toISOString(), condition: h.condition, km: h.odometerKm, note: h.note, by: h.createdBy?.name ?? null, photos: h.photos.map((p) => p.fileId),
  shots: h.photos.map((p) => ({ id: p.fileId, slot: p.slot, label: p.label, labelAr: p.labelAr })), fuel: h.fuel, clean: h.clean, place: h.place,
  parts: (h.parts ?? []) as PartState[], items: (h.items ?? []) as ItemState[], marks: (h.marks ?? []) as Mark[], signs: { driver: h.driverSignId, staff: h.staffSignId },
});

/** The same time with a car, with the condition at the start, in between and at the end. */
export function carTime(a: { id: string; startDate: Date; endDate: Date | null; dailyRent: unknown; notes: string | null; purpose: string | null; returnBy: Date | null; kmPerDay: number | null; handovers: ConditionRow[] }, car: CarBrief): CarTime {
  const h = a.handovers.map(conditionView);
  return {
    id: a.id, car, from: isoDay(a.startDate), to: a.endDate ? isoDay(a.endDate) : null, days: Math.max(1, daysBetween(a.startDate, a.endDate ?? todayUTC())),
    rent: a.dailyRent ? Number(a.dailyRent) : null, notes: a.notes, purpose: a.purpose, returnBy: a.returnBy ? isoDay(a.returnBy) : null, kmPerDay: a.kmPerDay,
    given: h.find((x) => x.kind === "GIVEN") ?? null, returned: h.findLast((x) => x.kind === "RETURNED") ?? null, checks: h.filter((x) => x.kind === "CHECK"),
  };
}

interface TxRow {
  id: string; date: Date; createdAt: Date; type: TransactionType; account: "CURRENT" | "LOAN"; amount: unknown; method: PaymentMethod | null; period: string | null; description: string | null;
  loanId: string | null; reversesId: string | null;
  loan: { type: LoanType } | null; reversedBy: { description: string | null } | null;
  payrollLine: { run: { id: string; period: string } } | null;
  cashEntry: { box: { id: string; period: string } } | null;
}

/**
 * The driver's account as a list with one running balance, newest first.
 * An entry that was undone stays visible but no longer counts, and its opposite entry is folded into it.
 * A loan part taken from pay is written on both accounts; it shows as one line that leaves the balance as it was.
 */
export function buildStatement(rows: TxRow[]): StatementRow[] {
  const used = new Set<string>();
  const out: StatementRow[] = [];
  let cents = 0;
  const live = rows.filter((r) => r.type !== "REVERSAL");
  for (const r of live) {
    if (used.has(r.id)) continue;
    const amount = Math.round(Number(r.amount) * 100);
    const undone = r.reversedBy ? (r.reversedBy.description ?? "") : null;
    let change = amount;
    if (r.type === "LOAN_REPAYMENT" && r.method === "DEDUCTION" && undone === null) {
      const twin = live.find((x) => x.id !== r.id && !used.has(x.id) && !x.reversedBy && x.type === r.type && x.loanId === r.loanId && x.account !== r.account && x.date.getTime() === r.date.getTime() && Math.round(Number(x.amount) * 100) === -amount);
      if (twin) {
        used.add(twin.id);
        change = 0;
      }
    }
    if (undone === null) cents += change;
    out.push({
      id: r.id, date: isoDay(r.date), type: r.type, change: change / 100, size: Math.abs(amount) / 100, balance: cents / 100, method: r.method, period: r.period, text: r.description,
      loan: r.loan?.type ?? null, cashBox: r.cashEntry ? r.cashEntry.box : null, payroll: r.payrollLine ? r.payrollLine.run : null, undone,
    });
  }
  return out.reverse();
}

export const txInclude = {
  loan: { select: { type: true } }, reversedBy: { select: { description: true } },
  payrollLine: { select: { run: { select: { id: true, period: true } } } },
  cashEntry: { select: { box: { select: { id: true, period: true } } } },
} as const;

export async function loadStatement(driverId: string): Promise<StatementRow[]> {
  return buildStatement(await db.driverTransaction.findMany({ where: { driverId }, orderBy: [{ date: "asc" }, { createdAt: "asc" }], include: txInclude }));
}

const file = (f: { id: string; mimeType: string } | null): PaperFile | null => (f ? { id: f.id, pdf: f.mimeType === "application/pdf" } : null);

export async function loadDriver(user: CurrentUser, id: string) {
  const organizationId = user.organizationId;
  const money = user.can("money.view");
  const d = await db.driver.findFirst({
    where: { id, company: { organizationId } },
    include: {
      company: true,
      documents: { orderBy: { createdAt: "desc" }, include: { file: { select: { id: true, mimeType: true } }, backFile: { select: { id: true, mimeType: true } } } },
      platformAccounts: { orderBy: { createdAt: "asc" }, include: { platform: { select: { id: true, name: true } }, uses: { where: { endDate: null }, include: { driver: { select: { id: true, fullNameEn: true } } } } } },
      accountUses: { orderBy: { startDate: "desc" }, include: { account: { include: { platform: { select: { name: true } }, driver: { select: { id: true, fullNameEn: true } } } } } },
      gear: { orderBy: [{ returnedAt: { sort: "desc", nulls: "first" } }, { givenAt: "desc" }] },
      supervisor: { select: { id: true, name: true } },
      vehicleAssignments: { orderBy: [{ startDate: "desc" }, { createdAt: "desc" }], include: { vehicle: true, handovers: conditionInclude } },
      incidents: { ...incidentInclude, orderBy: { at: "desc" } },
      statusHistory: { orderBy: { changedAt: "desc" } },
    },
  });
  if (!d) return null;
  const today = todayUTC();
  const period = currentPeriod();
  const [statement, loans, lines, people, costs, moves, salaries] = await Promise.all([
    money ? loadStatement(d.id) : null,
    money ? db.loan.findMany({ where: { driverId: d.id, type: { not: "ADVANCE" }, status: { not: "WRITTEN_OFF" } }, orderBy: { issueDate: "desc" }, include: { transactions: { where: { account: "LOAN" }, select: { amount: true } } } }) : null,
    money ? db.payrollLine.findMany({ where: { driverId: d.id, run: { status: "POSTED" } }, include: { run: { select: { id: true, period: true, platform: { select: { name: true } } } } }, orderBy: { run: { period: "desc" } } }) : null,
    db.user.findMany({ where: { organizationId }, select: { id: true, name: true } }),
    money ? loadCosts(user, d.id) : null,
    loadMoves(d.id, money),
    money ? loadSalaryHistory(d.id) : null,
  ]);
  const nameOf = new Map(people.map((p) => [p.id, p.name]));

  const papers = d.documents.map((x): Paper => {
    const daysLeft = x.expiryDate ? daysBetween(today, x.expiryDate) : null;
    const whole = x.expiryDate ? Math.max(1, x.issueDate ? daysBetween(x.issueDate, x.expiryDate) : 365) : null;
    return {
      id: x.id, type: x.type, number: x.number, issued: x.issueDate ? isoDay(x.issueDate) : null, expires: x.expiryDate ? isoDay(x.expiryDate) : null,
      state: expiryState(x.type, x.expiryDate, today), daysLeft, lifeLeft: daysLeft === null || !whole ? null : Math.max(0, Math.min(1, daysLeft / whole)),
      verified: x.verified, notes: x.notes, front: file(x.file), back: file(x.backFile), replaced: x.replacedAt ? isoDay(x.replacedAt) : null,
    };
  });
  const now = papers.filter((p) => !p.replaced);
  const inSlot = new Set<string>();
  const slots = FILE_SLOTS.map((s) => {
    const paper = now.find((p) => s.types.includes(p.type)) ?? null;
    if (paper) inSlot.add(paper.id);
    return { key: s.key, type: s.types[0], required: s.required && d.kind === "KAFALA", paper };
  });
  const cars = d.vehicleAssignments.map((a) => carTime(a, carBrief(a.vehicle)));
  const live = (statement ?? []).filter((r) => r.undone === null);
  const current = money ? await getBalancesFor([d.id]) : null;
  const b = current?.get(d.id);
  const due = current ? (await dueFor([d.id], current)).get(d.id)! : null;

  return {
    id: d.id, number: driverNumber(d.number), kind: d.kind, name: d.fullNameEn, nameAr: d.fullNameAr, photoId: d.photoFileId, status: d.status, statusNote: d.statusNote, review: d.needsReview, reviewReason: d.reviewReason,
    company: { id: d.company.id, code: d.company.code, name: d.company.nameEn, nameAr: d.company.nameAr, cr: d.company.crNumber },
    iqamaShown: d.iqamaNumber ?? (d.iqamaLast4 ? `…${d.iqamaLast4}` : null),
    age: d.dateOfBirth ? Math.floor(daysBetween(d.dateOfBirth, today) / 365.2425) : null,
    exitDate: d.exitDate ? isoDay(d.exitDate) : null,
    values: {
      id: d.id, companyId: d.companyId, photoFileId: d.photoFileId, fullNameEn: d.fullNameEn, fullNameAr: d.fullNameAr, iqamaNumber: d.iqamaNumber, employeeCode: d.employeeCode, nationality: d.nationality,
      dateOfBirth: d.dateOfBirth ? isoDay(d.dateOfBirth) : "", gender: d.gender, occupationOnIqama: d.occupationOnIqama, passportNumber: d.passportNumber, phone: d.phone, whatsapp: d.whatsapp, email: d.email, city: d.city,
      homeAddress: d.homeAddress, bankName: d.bankName, iban: d.iban, nafathStatus: d.nafathStatus as string, joinDate: d.joinDate ? isoDay(d.joinDate) : "", emergencyContactName: d.emergencyContactName, emergencyContactPhone: d.emergencyContactPhone, notes: d.notes,
      kind: d.kind as string, workArea: d.workArea, shift: d.shift, contractEnd: d.contractEnd ? isoDay(d.contractEnd) : "", payMethod: d.payMethod, referredBy: d.referredBy, supervisorId: d.supervisorId, languages: d.languages,
      bloodGroup: d.bloodGroup, uniformSize: d.uniformSize, extra: (d.extra ?? {}) as Record<string, string>,
    },
    supervisor: d.supervisor?.name ?? null,
    slots,
    otherPapers: now.filter((p) => !inSlot.has(p.id) && p.type !== "PHOTO"),
    olderPapers: papers.filter((p) => p.replaced),
    apps: d.platformAccounts.map((a) => ({ id: a.id, app: a.platform.name, externalId: a.externalId, city: a.city, status: a.status, since: a.startDate ? isoDay(a.startDate) : null, users: a.uses.map((u) => ({ id: u.id, driverId: u.driver.id, name: u.driver.fullNameEn, since: isoDay(u.startDate) })) })),
    worksOn: d.accountUses.map((u) => ({ id: u.id, app: u.account.platform.name, externalId: u.account.externalId, owner: u.account.driver.fullNameEn, ownerId: u.account.driver.id, since: isoDay(u.startDate), until: u.endDate ? isoDay(u.endDate) : null })),
    gear: d.gear.map((g) => ({ id: g.id, label: g.label, quantity: g.quantity, serial: g.serial, value: g.value ? Number(g.value) : null, since: isoDay(g.givenAt), back: g.returnedAt ? isoDay(g.returnedAt) : null, state: g.returnState, note: g.note })),
    costs, moves, salaries,
    carNow: cars.find((c) => !c.to) ?? null,
    incidents: await incidentViews(d.incidents),
    carsBefore: cars.filter((c) => c.to),
    money: statement && loans && b ? {
      net: Number(b.net), pay: Number(due!.pay), borrowedOpen: Number(due!.pay.minus(b.current)), loan: Number(b.loan),
      borrowed: live.filter((r) => r.date.startsWith(period) && (r.type === "ADVANCE" || r.type === "LOAN_DISBURSEMENT")).reduce((a, r) => a + r.size, 0),
      paid: live.filter((r) => r.date.startsWith(period) && r.type === "SALARY_PAYMENT").reduce((a, r) => a + r.size, 0),
      period, statement,
      loans: loans.map((l): LoanView => ({
        id: l.id, type: l.type, status: l.status, total: Number(l.principal), left: Math.max(0, -l.transactions.reduce((a, t) => a + Number(t.amount), 0)),
        monthly: l.monthlyInstalment ? Number(l.monthlyInstalment) : null, since: isoDay(l.issueDate), reason: l.reason,
      })),
    } : null,
    pay: lines?.map((l) => ({
      id: l.id, runId: l.run.id, period: l.run.period, app: l.run.platform.name, externalId: l.externalId, metrics: l.metrics as unknown as Record<string, number | boolean | string | null>,
      earnings: l.earnings as unknown as Record<string, number>, deductions: l.deductions as unknown as Record<string, unknown>,
      gross: Number(l.grossEarnings), off: Number(l.totalDeductions), net: Number(l.net),
    })) ?? null,
    statusHistory: d.statusHistory.map((h) => ({ id: h.id, from: h.fromStatus, to: h.toStatus, note: h.note, at: h.changedAt.toISOString(), by: h.changedBy ? (nameOf.get(h.changedBy) ?? null) : null })),
  };
}

export type DriverFile = NonNullable<Awaited<ReturnType<typeof loadDriver>>>;
