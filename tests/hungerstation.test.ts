import { describe, expect, it } from "vitest";
import { calculateHsLine, parseHungerStationReport, reconcileHsReport } from "@/lib/payroll/hungerstation";
import { buildHsWorkbook } from "./fixtures";

describe("HungerStation report", () => {
  it("parses riders, breakdown, roster and bonuses, ignoring 'Actual user'", async () => {
    const r = await parseHungerStationReport(await buildHsWorkbook());
    expect(r.period).toBe("2026-10");
    expect(r.riders).toHaveLength(3);
    expect(r.riders[0].externalId).toBe("1000001");
    expect(r.riders[1].penalties.declined_penalties_day_logic).toBe(-100);
    expect(r.riders[1].supervisorDeduction).toBe(-50);
    expect(r.roster[0]).toMatchObject({ externalId: "1000001", iqamaNumber: "2000000001", nafathStatus: "Done" });
    expect(JSON.stringify(r)).not.toContain("SOMEONE ELSE");
    expect(r.bonuses.get("1000003")).toBe(90);
    expect(r.company?.otherEarnings).toEqual({ "driver card support oct 2026": 500 });
  });

  it("reconciles rider lines with company totals", async () => {
    const ok = reconcileHsReport(await parseHungerStationReport(await buildHsWorkbook()));
    expect(ok.ok).toBe(true);
    const bad = reconcileHsReport(await parseHungerStationReport(await buildHsWorkbook({ breakCompanyTotal: true })));
    expect(bad.ok).toBe(false);
    expect(bad.checks.find((c) => c.name === "Amount excluding VAT")?.ok).toBe(false);
  });

  it("calculates pay with every penalty, cash held, rent and instalments, and keeps negative pay", async () => {
    const r = await parseHungerStationReport(await buildHsWorkbook());
    const two = calculateHsLine({ rider: r.riders[1], breakdown: r.breakdown.get("1000002") });
    // earnings 120 + 45 + 35 = 200; penalties -110; cash 250; rent 30 × 26.67 = 800.10; supervisor -50
    expect(two.gross).toBe(200);
    expect(two.deductions.carRent).toBe(800.1);
    expect(two.net).toBe(-1010.1);
    expect(two.warnings.some((w) => w.includes("negative"))).toBe(true);
    expect(two.warnings.some((w) => w.includes("30 days but the rider worked 4"))).toBe(true);

    const three = calculateHsLine({
      rider: r.riders[2], breakdown: r.breakdown.get("1000003"), bonus: 90,
      assignmentRent: { days: 10, amount: 300 }, instalments: [{ loanId: "L1", amount: 200 }],
    });
    // 900 + 540 + 90 bonus = 1530; -8 stacking; rent 300 from the assignment; loan 200
    expect(three.gross).toBe(1530);
    expect(three.deductions.carRentSource).toBe("vehicle assignment");
    expect(three.net).toBe(1530 - 8 - 300 - 200);
  });

  it("warns when the rate does not match the rider's status", async () => {
    const r = await parseHungerStationReport(await buildHsWorkbook());
    const b = { ...r.breakdown.get("1000001")!, basicRate: 6 };
    const line = calculateHsLine({ rider: { ...r.riders[0], basicPayment: 2400 }, breakdown: b });
    expect(line.warnings.some((w) => w.includes("configured rate for active riders is 8"))).toBe(true);
  });
});
