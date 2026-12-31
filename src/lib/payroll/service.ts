import { Prisma } from "@prisma/client";
import { db } from "../db";
import { audit } from "../audit";
import { D } from "../money";
import { periodRange, todayUTC, toDateOnly } from "../dates";
import { UserError } from "../errors";
import { dueInstalments, repayLoan } from "../ledger";
import { readStoredFile, storeFile } from "../storage";
import {
  calculateHsLine,
  DEFAULT_HS_CONFIG,
  parseHungerStationReport,
  reconcileHsReport,
  type HsPayConfig,
} from "./hungerstation";

interface Actor {
  organizationId: string;
  userId: string;
}

/** Days and rent from vehicle assignments that overlap the period. */
export async function assignmentRentForPeriod(driverId: string, period: string) {
  const { start, end } = periodRange(period);
  const assignments = await db.vehicleAssignment.findMany({
    where: { driverId, startDate: { lte: end }, OR: [{ endDate: null }, { endDate: { gte: start } }] },
    include: { vehicle: true },
  });
  let days = 0;
  let amount = D(0);
  for (const a of assignments) {
    const rate = a.dailyRent ?? a.vehicle.dailyRent;
    if (!rate) continue;
    const from = a.startDate > start ? a.startDate : start;
    const to = a.endDate && a.endDate < end ? a.endDate : end;
    const d = Math.round((to.getTime() - from.getTime()) / 86_400_000) + 1;
    if (d <= 0) continue;
    days += d;
    amount = amount.plus(D(rate).times(d));
  }
  return days > 0 ? { days, amount: Number(amount.toFixed(2)) } : null;
}

export async function getHsConfig(companyId: string, platformId: string, period: string): Promise<HsPayConfig> {
  const { start } = periodRange(period);
  const rule = await db.payRule.findFirst({
    where: { companyId, platformId, effectiveFrom: { lte: start }, OR: [{ effectiveTo: null }, { effectiveTo: { gte: start } }] },
    orderBy: { effectiveFrom: "desc" },
  });
  return { ...DEFAULT_HS_CONFIG, ...((rule?.config as Partial<HsPayConfig>) ?? {}) };
}

/** Turns a parsed report into payroll lines, using linked app accounts, car assignments and due loan instalments. */
async function buildHsLines(companyId: string, platformId: string, period: string, report: Awaited<ReturnType<typeof parseHungerStationReport>>, config: HsPayConfig) {
  const accounts = await db.platformAccount.findMany({
    where: { platformId: platformId, externalId: { in: report.riders.map((r) => r.externalId) } },
  });
  const byExt = new Map(accounts.map((a) => [a.externalId, a]));

  const lines: Prisma.PayrollLineUncheckedCreateWithoutRunInput[] = [];
  for (const rider of report.riders) {
    const acc = byExt.get(rider.externalId);
    const assignmentRent = acc ? await assignmentRentForPeriod(acc.driverId, period) : null;
    const instalments = acc ? await dueInstalments(acc.driverId, period) : [];
    const result = calculateHsLine(
      { rider, breakdown: report.breakdown.get(rider.externalId), bonus: report.bonuses.get(rider.externalId), assignmentRent, instalments },
      config,
    );
    if (!acc) result.warnings.unshift("This app ID is not linked to any driver. Link it before posting.");
    if (acc && acc.companyId !== companyId) result.warnings.unshift("This app account belongs to a different company.");
    const b = report.breakdown.get(rider.externalId);
    lines.push({
      driverId: acc?.driverId ?? null,
      platformAccountId: acc?.id ?? null,
      externalId: rider.externalId,
      metrics: {
        completedOrders: rider.completedOrders,
        isActive: b?.isActive ?? null,
        basicRate: b?.basicRate ?? null,
        workingDays: b?.workingDays ?? null,
        workingHours: b?.workingHours ?? null,
        distanceKm: b?.distancePayableKm ?? null,
        city: b?.city ?? null,
      },
      earnings: result.earnings as unknown as Prisma.InputJsonValue,
      deductions: { penalties: result.penalties, ...result.deductions } as unknown as Prisma.InputJsonValue,
      grossEarnings: D(result.gross),
      totalDeductions: D(result.totalDeductions),
      net: D(result.net),
      warnings: result.warnings,
    });
  }

  return lines;
}

/** Rebuilds a draft run from its stored file, after riders were linked or cars assigned. */
export async function recalculatePayrollRun(actor: Actor, runId: string) {
  const run = await db.payrollRun.findFirst({
    where: { id: runId, company: { organizationId: actor.organizationId } },
    include: { importBatch: { include: { file: true } } },
  });
  if (!run) throw new UserError("payrollNotFound");
  if (run.status !== "DRAFT") throw new UserError("payrollOnlyDraft");
  const file = run.importBatch?.file;
  if (!file) throw new UserError("payrollFileMissing");
  const report = await parseHungerStationReport(await readStoredFile(file.storageKey));
  const config = await getHsConfig(run.companyId, run.platformId, run.period);
  const lines = await buildHsLines(run.companyId, run.platformId, run.period, report, config);
  await db.$transaction(async (tx) => {
    await tx.payrollLine.deleteMany({ where: { runId: run.id } }); // draft lines only: nothing was posted yet
    await tx.payrollRun.update({ where: { id: run.id }, data: { lines: { create: lines } } });
    await audit(tx, { ...actor, action: "recalculate", entity: "PayrollRun", entityId: run.id, data: { period: run.period } });
  });
}

/** Links an app ID from a draft run to a driver (creates the app account), then recalculates the run. */
export async function linkRiderAndRecalculate(actor: Actor, input: { runId: string; externalId: string; driverId: string }) {
  const run = await db.payrollRun.findFirst({ where: { id: input.runId, company: { organizationId: actor.organizationId } } });
  if (!run) throw new UserError("payrollNotFound");
  const driver = await db.driver.findFirst({ where: { id: input.driverId, company: { organizationId: actor.organizationId } } });
  if (!driver) throw new UserError("driverRequired");
  const taken = await db.platformAccount.findUnique({ where: { platformId_externalId: { platformId: run.platformId, externalId: input.externalId } }, include: { driver: { select: { fullNameEn: true } } } });
  if (taken) throw new UserError("appIdTaken", { name: taken.driver.fullNameEn });
  await db.$transaction(async (tx) => {
    const acc = await tx.platformAccount.create({ data: { companyId: driver.companyId, platformId: run.platformId, driverId: driver.id, externalId: input.externalId } });
    await audit(tx, { ...actor, action: "create", entity: "PlatformAccount", entityId: acc.id, data: { name: driver.fullNameEn } });
  });
  await recalculatePayrollRun(actor, run.id);
}

/**
 * Imports a HungerStation monthly report as a DRAFT payroll run.
 * Nothing touches driver balances until the run is approved and posted.
 */
export async function importHungerStationReport(
  actor: Actor,
  input: { companyId: string; fileName: string; bytes: Buffer; periodOverride?: string },
) {
  const company = await db.company.findFirst({ where: { id: input.companyId, organizationId: actor.organizationId } });
  if (!company) throw new UserError("companyRequired");
  const platform = await db.platform.findFirst({ where: { organizationId: actor.organizationId, code: "HUNGERSTATION" } });
  if (!platform) throw new UserError("payrollNoApp");

  const report = await parseHungerStationReport(input.bytes).catch(() => { throw new UserError("payrollFile"); });
  if (!report.riders.length) throw new UserError("payrollFile");
  const period = input.periodOverride || report.period;
  if (!period) throw new UserError("payrollNoMonth");

  const existing = await db.payrollRun.findFirst({
    where: { companyId: company.id, platformId: platform.id, period, status: { in: ["DRAFT", "APPROVED", "POSTED"] } },
  });
  if (existing) throw new UserError("payrollExists", { period, company: company.code });

  const file = await storeFile(actor.organizationId, input.fileName, input.bytes);
  const config = await getHsConfig(company.id, platform.id, period);
  const recon = reconcileHsReport(report);

  const lines = await buildHsLines(company.id, platform.id, period, report, config);

  return db.$transaction(async (tx) => {
    const batch = await tx.importBatch.create({
      data: {
        companyId: company.id,
        kind: "HUNGERSTATION_MONTHLY",
        fileId: file.id,
        status: "PARSED",
        summary: { period, riders: report.riders.length, contractName: report.contractName, problems: report.problems },
        createdBy: actor.userId,
      },
    });
    const run = await tx.payrollRun.create({
      data: {
        companyId: company.id,
        platformId: platform.id,
        period,
        status: "DRAFT",
        importBatchId: batch.id,
        reconciled: recon.ok,
        totals: { checks: recon.checks, company: report.company, problems: report.problems } as unknown as Prisma.InputJsonValue,
        lines: { create: lines },
      },
    });
    await audit(tx, { ...actor, action: "import", entity: "PayrollRun", entityId: run.id, data: { period, file: input.fileName } });
    return run;
  });
}

/** Posts an approved run to driver balances. Every line becomes itemised ledger entries. */
export async function postPayrollRun(actor: Actor, runId: string) {
  return db.$transaction(
    async (tx) => {
      const run = await tx.payrollRun.findFirst({
        where: { id: runId, company: { organizationId: actor.organizationId } },
        include: { lines: true },
      });
      if (!run) throw new UserError("payrollNotFound");
      if (run.status !== "DRAFT" && run.status !== "APPROVED") throw new UserError("payrollPosted");
      const unlinked = run.lines.filter((l) => !l.driverId);
      if (unlinked.length) throw new UserError("payrollUnlinked", { n: unlinked.length });

      const { end } = periodRange(run.period);
      const date = toDateOnly(end);
      for (const line of run.lines) {
        const base = { companyId: run.companyId, driverId: line.driverId!, date, period: run.period, payrollLineId: line.id, createdBy: actor.userId };
        const ded = line.deductions as {
          penalties: Record<string, number>; cashHeld: number; carRent: number; carRentDays: number; supervisor: number; loans: { loanId: string; amount: number }[];
        };
        const entries: Prisma.DriverTransactionCreateManyInput[] = [];
        entries.push({ ...base, type: "EARNING", account: "CURRENT", amount: line.grossEarnings, description: "HungerStation earnings" });
        const penaltyTotal = Object.values(ded.penalties ?? {}).reduce((a, v) => a + v, 0);
        if (penaltyTotal) entries.push({ ...base, type: "PLATFORM_PENALTY", account: "CURRENT", amount: D(penaltyTotal).toDecimalPlaces(2), description: Object.keys(ded.penalties).join(", ") });
        if (ded.cashHeld) entries.push({ ...base, type: "CASH_COLLECTED", account: "CURRENT", amount: D(ded.cashHeld).neg(), description: "Rider balance deducted by HungerStation" });
        if (ded.carRent) entries.push({ ...base, type: "CAR_RENT", account: "CURRENT", amount: D(ded.carRent).neg(), description: `${ded.carRentDays} days` });
        if (ded.supervisor) entries.push({ ...base, type: "COMPANY_FINE", account: "CURRENT", amount: D(ded.supervisor), description: "Supervisor deduction" });
        await tx.driverTransaction.createMany({ data: entries });
        for (const l of ded.loans ?? []) {
          await repayLoan(tx, actor, { loanId: l.loanId, amount: l.amount, date, method: "DEDUCTION", period: run.period, payrollLineId: line.id });
        }
      }
      const posted = await tx.payrollRun.update({
        where: { id: run.id },
        data: { status: "POSTED", approvedAt: new Date(), approvedBy: actor.userId, postedAt: new Date() },
      });
      await tx.importBatch.updateMany({ where: { id: run.importBatchId ?? "" }, data: { status: "APPLIED" } });
      await audit(tx, { ...actor, action: "post", entity: "PayrollRun", entityId: run.id, data: { period: run.period } });
      return posted;
    },
    { timeout: 60_000 },
  );
}

/** Cancels a run. A posted run is undone with reversal entries, never by deleting. */
export async function cancelPayrollRun(actor: Actor, runId: string) {
  return db.$transaction(
    async (tx) => {
      const run = await tx.payrollRun.findFirst({ where: { id: runId, company: { organizationId: actor.organizationId } } });
      if (!run) throw new UserError("payrollNotFound");
      if (run.status === "CANCELLED") return run;
      if (run.status === "POSTED") {
        const posted = await tx.driverTransaction.findMany({ where: { payrollLine: { runId: run.id }, type: { not: "REVERSAL" } } });
        const today = todayUTC();
        for (const t of posted) {
          await tx.driverTransaction.create({
            data: {
              companyId: t.companyId, driverId: t.driverId, date: today, type: "REVERSAL", account: t.account,
              amount: D(t.amount).neg(), reversesId: t.id, period: t.period, loanId: t.loanId,
              description: `Payroll ${run.period} cancelled`, createdBy: actor.userId,
            },
          });
          if (t.loanId) await tx.loan.update({ where: { id: t.loanId }, data: { status: "ACTIVE" } });
        }
      }
      const r = await tx.payrollRun.update({ where: { id: run.id }, data: { status: "CANCELLED" } });
      await audit(tx, { ...actor, action: "cancel", entity: "PayrollRun", entityId: run.id, data: { period: run.period } });
      return r;
    },
    { timeout: 60_000 },
  );
}
