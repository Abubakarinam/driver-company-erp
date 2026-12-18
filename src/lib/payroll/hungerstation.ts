/**
 * HungerStation monthly report: parsing, pay calculation and reconciliation.
 *
 * The report has these sheets (names as HungerStation sends them):
 *  - "Co LVL"            company totals for the month
 *  - "Rider LVL"         one row per rider with earnings, penalties and "Rider Balance" (cash held)
 *  - "Breakdown"         raw metrics per rider: active flag, rate, hours, days, distance
 *  - "Supervisor Data"   rider roster: HungerStation ID, iqama, name, Nafath status
 *  - "Rider_Bonus_Wallet" bonuses per rider
 *
 * Columns that companies add by hand (e.g. "Actual user", "Salary", "Payable amount") are ignored,
 * except "Rent days", which is used as a fallback when no vehicle assignment exists in the system.
 * "Actual user" is never imported: one verified driver per app account.
 */
import type ExcelJS from "exceljs";
import { findSheet, idText, loadWorkbook, num, sheetToRows, type Row } from "./excel";

export const PENALTY_COLUMNS = [
  "acceptance_rate_penalties",
  "contact_rate_penalties",
  "stacking_deduction",
  "declined_penalties_day_logic",
  "late_penalty",
  "no_show_penalty",
  "no_show_penalty_special_cities",
  "daily_acceptance_rate_penalty",
  "missed_days_penalty",
  "working_days_penalty",
] as const;

export type PenaltyKey = (typeof PENALTY_COLUMNS)[number];

export interface HsRider {
  externalId: string;
  completedOrders: number;
  basicPayment: number;
  distancePayment: number;
  segmentPayment: number;
  courierBasicPayment: number;
  penalties: Record<PenaltyKey, number>;
  riderBalance: number; // cash the rider holds, deducted by HungerStation
  supervisorDeduction: number; // negative number when present
  rentDaysFromFile: number | null;
}

export interface HsBreakdown {
  externalId: string;
  isActive: boolean | null;
  city: string | null;
  vehicleType: string | null;
  basicRate: number | null;
  workingHours: number;
  workingDays: number;
  fullyWorkingDays: number;
  distancePayableKm: number;
  segment: string | null;
  segmentRate: number;
  contractStart: Date | null;
  inactiveReason: string | null;
}

export interface HsRosterEntry {
  externalId: string;
  iqamaNumber: string | null;
  name: string | null;
  nafathStatus: string | null;
}

export interface HsCompanyTotals {
  contractName: string | null;
  vatNumber: string | null;
  completedOrders: number;
  basicPayment: number;
  distancePayment: number;
  segmentPayment: number;
  penalties: Partial<Record<PenaltyKey, number>>;
  otherEarnings: Record<string, number>; // e.g. driver card support, growth program
  amountExclVat: number;
  vat: number;
  amountInclVat: number;
  riderBalance: number;
  totalDeduction: number;
  netPayable: number;
}

export interface HsReport {
  period: string | null; // YYYY-MM from the Breakdown sheet
  contractName: string | null;
  company: HsCompanyTotals | null;
  riders: HsRider[];
  breakdown: Map<string, HsBreakdown>;
  roster: HsRosterEntry[];
  bonuses: Map<string, number>;
  problems: string[];
}

const g = (r: Row, ...keys: string[]) => {
  for (const k of keys) if (r[k] !== undefined) return r[k];
  return undefined;
};

function toBool(v: unknown): boolean | null {
  if (typeof v === "boolean") return v;
  if (v === null || v === undefined || v === "") return null;
  const s = String(v).trim().toLowerCase();
  if (["true", "yes", "1"].includes(s)) return true;
  if (["false", "no", "0"].includes(s)) return false;
  return null;
}

export async function parseHungerStationReport(bytes: Buffer | ArrayBuffer): Promise<HsReport> {
  const wb = await loadWorkbook(bytes);
  return parseHungerStationWorkbook(wb);
}

export function parseHungerStationWorkbook(wb: ExcelJS.Workbook): HsReport {
  const problems: string[] = [];
  const riderSheet = findSheet(wb, ["Rider LVL", "Rider Level"]);
  if (!riderSheet) throw new Error('The file has no "Rider LVL" sheet. Is it a HungerStation monthly report?');

  const riders: HsRider[] = [];
  const seen = new Set<string>();
  for (const r of sheetToRows(riderSheet)) {
    const externalId = idText(g(r, "rider_id", "rider id"));
    if (!externalId) continue;
    if (seen.has(externalId)) problems.push(`Rider ${externalId} appears more than once in "Rider LVL".`);
    seen.add(externalId);
    const penalties = Object.fromEntries(PENALTY_COLUMNS.map((k) => [k, num(r[k])])) as Record<PenaltyKey, number>;
    const rent = g(r, "rent days");
    riders.push({
      externalId,
      completedOrders: num(r["completed_orders"]),
      basicPayment: num(r["basic_payment"]),
      distancePayment: num(r["distance_payment"]),
      segmentPayment: num(r["segment_payment"]),
      courierBasicPayment: num(r["courier_basic_payment"]),
      penalties,
      riderBalance: num(r["rider balance"]),
      supervisorDeduction: -Math.abs(num(r["supervisor deduction"])),
      rentDaysFromFile: rent === undefined || rent === null || rent === "" ? null : num(rent),
    });
  }

  const breakdown = new Map<string, HsBreakdown>();
  let period: string | null = null;
  let contractName: string | null = null;
  const bSheet = findSheet(wb, ["Breakdown"]);
  if (bSheet) {
    for (const r of sheetToRows(bSheet)) {
      const externalId = idText(r["rider_id"]);
      if (!externalId) continue;
      const rm = r["report_month"];
      if (rm instanceof Date && !period) period = rm.toISOString().slice(0, 7);
      if (!contractName && r["contract name"]) contractName = String(r["contract name"]);
      const start = r["contract_start_date_local"];
      breakdown.set(externalId, {
        externalId,
        isActive: toBool(r["is_active"]),
        city: r["city_name"] ? String(r["city_name"]) : null,
        vehicleType: r["rider_vehicle_type"] ? String(r["rider_vehicle_type"]) : null,
        basicRate: r["basic_rate"] === undefined ? null : num(r["basic_rate"]),
        workingHours: num(r["working_hours"] ?? r["total_monthly_working_hours"]),
        workingDays: num(r["working_days"]),
        fullyWorkingDays: num(r["fully_working_days"]),
        distancePayableKm: num(r["manhattan_distance_payable"]),
        segment: r["segment"] ? String(r["segment"]) : null,
        segmentRate: num(r["segment_rate"]),
        contractStart: start instanceof Date ? start : null,
        inactiveReason: r["inactive_reason"] ? String(r["inactive_reason"]) : null,
      });
    }
  } else {
    problems.push('No "Breakdown" sheet, so rates and working days cannot be checked.');
  }

  const roster: HsRosterEntry[] = [];
  const sSheet = findSheet(wb, ["Supervisor Data"]);
  if (sSheet) {
    for (const r of sheetToRows(sSheet)) {
      const externalId = idText(g(r, "hunger id number", "rider_id", "rider id"));
      if (!externalId) continue;
      const iq = idText(g(r, "iqama number", "iqama"));
      roster.push({
        externalId,
        iqamaNumber: iq || null,
        name: g(r, "rider name") ? String(g(r, "rider name")).trim() : null,
        nafathStatus: g(r, "nafath status") ? String(g(r, "nafath status")).trim() : null,
      });
    }
  }

  const bonuses = new Map<string, number>();
  const bonusSheet = findSheet(wb, ["Rider_Bonus_Wallet", "Rider Bonus Wallet"]);
  if (bonusSheet) {
    for (const r of sheetToRows(bonusSheet)) {
      const id = idText(g(r, "rider id", "rider_id"));
      if (id) bonuses.set(id, (bonuses.get(id) ?? 0) + num(g(r, "bonus achieved", "bonus")));
    }
  }

  let company: HsCompanyTotals | null = null;
  const cSheet = findSheet(wb, ["Co LVL", "Company Level"]);
  if (cSheet) {
    const rows = sheetToRows(cSheet);
    if (rows.length > 1) problems.push('"Co LVL" has more than one contract row; only the first is checked.');
    const r = rows[0];
    if (r) {
      const known = new Set([
        "contract name", "vat no.", "completed_orders", "basic_payment", "distance_payment", "segment_payment",
        "amount excl. vat", "vat", "amount incl. vat", "courier_basic_payment", "rider balance", "total deduction",
        "net ftr", "beneficiary name", "iban", "bank name", ...PENALTY_COLUMNS,
      ]);
      const otherEarnings: Record<string, number> = {};
      for (const [k, v] of Object.entries(r)) {
        if (known.has(k)) continue;
        // Month-specific extras such as "Driver Card Support Oct 2026" or "Growth Program Oct 2026".
        // Deductions such as "CAR Deduction" / "TGA Deduction" are part of Total Deduction, not earnings.
        if (/deduction/.test(k)) continue;
        const n = num(v);
        if (typeof v === "number" || n !== 0) otherEarnings[k] = n;
      }
      company = {
        contractName: r["contract name"] ? String(r["contract name"]) : null,
        vatNumber: r["vat no."] ? idText(r["vat no."]) : null,
        completedOrders: num(r["completed_orders"]),
        basicPayment: num(r["basic_payment"]),
        distancePayment: num(r["distance_payment"]),
        segmentPayment: num(r["segment_payment"]),
        penalties: Object.fromEntries(PENALTY_COLUMNS.filter((k) => k in r).map((k) => [k, num(r[k])])),
        otherEarnings,
        amountExclVat: num(r["amount excl. vat"]),
        vat: num(r["vat"]),
        amountInclVat: num(r["amount incl. vat"]),
        riderBalance: num(r["rider balance"]),
        totalDeduction: num(r["total deduction"]),
        netPayable: num(r["net ftr"]),
      };
      contractName ??= company.contractName;
    }
  } else {
    problems.push('No "Co LVL" sheet, so company totals cannot be reconciled.');
  }

  return { period, contractName, company, riders, breakdown, roster, bonuses, problems };
}

// ─── Pay calculation ────────────────────────────────────────────────────────

export interface HsPayConfig {
  activeOrderRate: number; // 8
  inactiveOrderRate: number; // 6
  activeKmRate: number; // 1.15
  inactiveKmRate: number; // 0.90
  carRentPerDay: number; // 26.67 — used only when no assignment rent applies
  includeBonusWallet: boolean;
}

export const DEFAULT_HS_CONFIG: HsPayConfig = {
  activeOrderRate: 8,
  inactiveOrderRate: 6,
  activeKmRate: 1.15,
  inactiveKmRate: 0.9,
  carRentPerDay: 26.67,
  includeBonusWallet: true,
};

export interface LineInput {
  rider: HsRider;
  breakdown?: HsBreakdown;
  bonus?: number;
  /** Car rent for the period from vehicle assignments in the system (already computed), if any. */
  assignmentRent?: { days: number; amount: number } | null;
  /** Loan instalments due this period. */
  instalments?: { loanId: string; amount: number }[];
}

export interface LineResult {
  earnings: Record<string, number>;
  penalties: Record<string, number>;
  deductions: { cashHeld: number; carRent: number; carRentDays: number; carRentSource: string; supervisor: number; loans: { loanId: string; amount: number }[] };
  gross: number; // earnings only
  totalDeductions: number; // penalties + deductions, as a positive number
  net: number; // may be negative
  warnings: string[];
}

const r2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

export function calculateHsLine(input: LineInput, config: HsPayConfig = DEFAULT_HS_CONFIG): LineResult {
  const { rider, breakdown: b } = input;
  const warnings: string[] = [];

  const earnings: Record<string, number> = {
    basic_payment: rider.basicPayment,
    distance_payment: r2(rider.distancePayment),
    segment_payment: rider.segmentPayment,
  };
  if (rider.courierBasicPayment) earnings.courier_basic_payment = rider.courierBasicPayment;
  if (config.includeBonusWallet && input.bonus) earnings.bonus_wallet = input.bonus;

  const penalties: Record<string, number> = {};
  for (const [k, v] of Object.entries(rider.penalties)) if (v) penalties[k] = v;

  // Car rent: vehicle assignments in the system take priority over the "Rent days" column.
  let carRent = 0;
  let carRentDays = 0;
  let carRentSource = "none";
  if (input.assignmentRent && input.assignmentRent.days > 0) {
    carRent = r2(input.assignmentRent.amount);
    carRentDays = input.assignmentRent.days;
    carRentSource = "vehicle assignment";
  } else if (rider.rentDaysFromFile) {
    carRentDays = rider.rentDaysFromFile;
    carRent = r2(carRentDays * config.carRentPerDay);
    carRentSource = "report rent days";
  }

  const loans = input.instalments ?? [];
  const loanTotal = loans.reduce((a, l) => a + l.amount, 0);

  const gross = r2(Object.values(earnings).reduce((a, v) => a + v, 0));
  const penaltyTotal = r2(Object.values(penalties).reduce((a, v) => a + v, 0)); // negative
  const supervisor = rider.supervisorDeduction; // negative or 0
  const totalDeductions = r2(-penaltyTotal + rider.riderBalance + carRent - supervisor + loanTotal);
  const net = r2(gross - totalDeductions);

  // Checks against HungerStation's own rules.
  if (b) {
    if (b.basicRate !== null && Math.abs(rider.completedOrders * b.basicRate - rider.basicPayment) > 0.01) {
      warnings.push(`Basic pay ${rider.basicPayment} does not equal ${rider.completedOrders} orders × ${b.basicRate}.`);
    }
    const expectedRate = b.isActive ? config.activeOrderRate : config.inactiveOrderRate;
    if (b.isActive !== null && b.basicRate !== null && b.basicRate !== expectedRate) {
      warnings.push(`Rate per order is ${b.basicRate} but the configured rate for ${b.isActive ? "active" : "inactive"} riders is ${expectedRate}.`);
    }
    if (b.distancePayableKm > 0 && b.isActive !== null) {
      const kmRate = rider.distancePayment / b.distancePayableKm;
      const expectedKm = b.isActive ? config.activeKmRate : config.inactiveKmRate;
      if (Math.abs(kmRate - expectedKm) > 0.01) {
        warnings.push(`Distance pay works out to ${kmRate.toFixed(3)} SAR per km, expected ${expectedKm}.`);
      }
    }
    if (carRentDays > 0 && b.workingDays > 0 && carRentDays - b.workingDays >= 10) {
      warnings.push(`Car rent charged for ${carRentDays} days but the rider worked ${b.workingDays} days.`);
    }
  }
  if (net < 0) warnings.push(`Net pay is negative (${net}). It will be carried forward as money the driver owes.`);

  return {
    earnings,
    penalties,
    deductions: { cashHeld: rider.riderBalance, carRent, carRentDays, carRentSource, supervisor, loans },
    gross,
    totalDeductions,
    net,
    warnings,
  };
}

// ─── Reconciliation ─────────────────────────────────────────────────────────

export interface ReconCheck {
  name: string;
  report: number;
  ours: number;
  ok: boolean;
}

export function reconcileHsReport(report: HsReport, tolerance = 0.05): { ok: boolean; checks: ReconCheck[] } {
  const c = report.company;
  if (!c) return { ok: false, checks: [] };
  const s = (f: (r: HsRider) => number) => r2(report.riders.reduce((a, r) => a + f(r), 0));
  const checks: ReconCheck[] = [];
  const add = (name: string, reportValue: number, ours: number) =>
    checks.push({ name, report: r2(reportValue), ours: r2(ours), ok: Math.abs(reportValue - ours) <= tolerance });

  add("Completed orders", c.completedOrders, s((r) => r.completedOrders));
  add("Basic payment", c.basicPayment, s((r) => r.basicPayment));
  add("Distance payment", c.distancePayment, s((r) => r.distancePayment));
  add("Segment payment", c.segmentPayment, s((r) => r.segmentPayment));
  for (const [k, v] of Object.entries(c.penalties)) add(k.replace(/_/g, " "), v ?? 0, s((r) => r.penalties[k as PenaltyKey] ?? 0));
  add("Rider balance (cash held)", c.riderBalance, s((r) => r.riderBalance));

  const riderTotal =
    s((r) => r.basicPayment + r.distancePayment + r.segmentPayment + r.courierBasicPayment) +
    s((r) => Object.values(r.penalties).reduce((a, v) => a + v, 0));
  const extras = Object.values(c.otherEarnings).reduce((a, v) => a + v, 0);
  add("Amount excluding VAT", c.amountExclVat, riderTotal + extras);
  add("VAT at 15%", c.vat, c.amountExclVat * 0.15);
  add("Net payable (incl. VAT − deductions)", c.netPayable, c.amountInclVat - c.totalDeduction);

  return { ok: checks.every((x) => x.ok), checks };
}
