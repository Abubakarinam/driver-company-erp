import ExcelJS from "exceljs";
import { Prisma } from "@prisma/client";
import { describe, expect, it } from "vitest";
import { driverNumber, readDriverNumber } from "@/lib/driver-number";
import { checkDecision, checkRows, isOpen, outcome, split, type CheckDriver, type CheckRow } from "@/lib/salary/check";
import { readMoney, readSalarySheet, sameName } from "@/lib/salary/read";
import { monthIn } from "@/lib/salary/month";
import { withNumbers } from "@/lib/salary/write";

const D = (v: number | string) => new Prisma.Decimal(v);

describe("Driver Number", () => {
  it("never lets a typing mistake point at another driver", () => {
    for (let n = 1001; n < 3200; n += 7) {
      const s = driverNumber(n);
      expect(readDriverNumber(s)).toEqual({ ok: true, number: n });
      const digits = s.replace(/\D/g, "");
      for (let i = 0; i < digits.length; i++) {
        for (let d = 0; d < 10; d++) if (String(d) !== digits[i]) expect(readDriverNumber(digits.slice(0, i) + d + digits.slice(i + 1)).ok).toBe(false);
        if (i && digits[i] !== digits[i - 1]) expect(readDriverNumber(digits.slice(0, i - 1) + digits[i] + digits[i - 1] + digits.slice(i + 1)).ok).toBe(false);
      }
    }
  });
  it("reads the ways people write it", () => {
    const s = driverNumber(1047);
    for (const t of [s, s.toLowerCase(), s.slice(1), s.replace("-", ""), ` ${s} `, s.replace("-", "–")]) expect(readDriverNumber(t)).toEqual({ ok: true, number: 1047 });
    expect(readDriverNumber("1047")).toMatchObject({ ok: false });
    expect(readDriverNumber("")).toEqual({ ok: false, why: "empty" });
  });
});

describe("amounts in the Excel", () => {
  it("reads clear amounts exactly and refuses unclear ones", () => {
    expect(readMoney("SAR 5,374.02").value?.toFixed(2)).toBe("5374.02");
    expect(readMoney(5374.02).value?.toFixed(2)).toBe("5374.02");
    expect(readMoney(0.1 + 0.2)).toMatchObject({ exact: true });
    expect(readMoney("(347)").value?.toFixed(2)).toBe("-347.00");
    expect(readMoney("٣٠٠٠").value?.toFixed(2)).toBe("3000.00");
    expect(readMoney({ formula: "A1*2", result: 3000 } as ExcelJS.CellValue).value?.toFixed(2)).toBe("3000.00");
    for (const bad of ["3.000,50", "3,0", "30 00x", "abc", "1.234.567"]) expect(readMoney(bad).value).toBeNull();
    expect(readMoney({ formula: "A1*2" } as ExcelJS.CellValue).value).toBeNull();
    expect(readMoney(3000.456)).toMatchObject({ exact: false });
  });
});

const HEADERS = ["S/R", "Courier ID", "Courier name", "Actual User", "Online Days-Valid", "Deduction", "food compensation", "Basic Salary", "Extra Orders Incentive", "Less Orders Deduction", "Advance Paid", "Vehicle Rent", "Bonus", "Net Salary"];
type Line = [string | null, string, string | null, number, number, number, number, number, number, number, number, number, number];
async function book(lines: Line[], total?: string, number?: (string | null)[]) {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Nov");
  ws.addRow(number ? [...HEADERS, "Driver Number"] : HEADERS);
  lines.forEach((l, i) => ws.addRow([i + 1, ...l, ...(number ? [number[i]] : [])]));
  ws.addRow([]);
  if (total) ws.getRow(ws.rowCount + 1).getCell(14).value = total;
  return Buffer.from(await wb.xlsx.writeBuffer());
}
const row = (id: string | null, name: string, user: string | null, basic: number, advance: number, net = basic - advance, days = 26): Line => [id, name, user, days, 0, 0, basic, 0, 0, -advance, 0, 0, net];

describe("reading the company's sheet", () => {
  const lines = [row("1111111111111111-1", "Sample One", null, 5300, 0, 5300, 20), row("1111111111111111-2", "Sample One", "Sample Two", 3000, 500, 2500, 20), row("22", "Sample Three", null, 4100, 0), row(null, "Sample Four", null, 800, 0), row("55", "Sample Five", null, 3000, 0, 30000), row("66", "Sample Six", null, -347, 0)];
  it("adds up exactly, finds the total under the rows and points at the row that does not add up", async () => {
    const s = await readSalarySheet(await book(lines, "Total 42353"), "2026-11");
    expect(s.rows).toHaveLength(6);
    expect(s.rowsTotal.toFixed(2)).toBe("42353.00");
    expect(s.fileTotal?.toFixed(2)).toBe("42353.00");
    expect(s.rows[1]).toMatchObject({ name: "Sample Two", name2: "Sample One", courierId: "1111111111111111-2" });
    expect(s.rows[1].advance?.toFixed(2)).toBe("500.00");
    expect(s.rows[4].notes).toContainEqual({ code: "PARTS_DIFFER", a: "3000.00", b: "30000.00" });
    expect(s.rows[0].notes.map((n) => n.code)).toContain("DAYS_TOO_MANY"); // 20 + 20 days on one account in November
  });
  it("gives the same file back with the numbers, which it can read again", async () => {
    const bytes = await book(lines, "Total 42353");
    const s = await readSalarySheet(bytes, "2026-11");
    const back = await readSalarySheet(await withNumbers(bytes, s, s.rows.map((r, i) => ({ rowNo: r.rowNo, number: 1001 + i }))), "2026-11");
    expect(back.columns.number).toBe(15);
    expect(back.rows.map((r) => r.numberText)).toEqual([1001, 1002, 1003, 1004, 1005, 1006].map(driverNumber));
    expect(back.rowsTotal.equals(s.rowsTotal)).toBe(true);
    expect(back.rows.map((r) => r.cells.filter((c) => c.h !== "Driver Number"))).toEqual(s.rows.map((r) => r.cells));
  });
});

describe("checks before anything is saved", () => {
  const driver = (id: string, number: number, name: string, more: Partial<CheckDriver> = {}): [string, CheckDriver] => [id, { id, number, name, nameAr: null, sheetNames: [], left: false, lastNet: null, otherSheet: null, ...more }];
  const drivers = new Map([driver("a", 1001, "Sample One"), driver("b", 1002, "Sample Two", { lastNet: D(3000) })]);
  const r = (id: string, driverId: string | null, name: string, net: number | null, more: Partial<CheckRow> = {}): CheckRow => ({ id, rowNo: 2, numberText: null, name, name2: null, courierId: null, net: net === null ? null : D(net), notes: [], driverId, skip: false, accepted: [], ...more });
  const codes = (rows: CheckRow[], id: string) => checkRows(rows, drivers, new Set([1001, 1002])).get(id)!.map((p) => p.code);
  it("stops at a missing, mistyped, unknown or different person", () => {
    expect(codes([r("1", null, "Sample One", 10)], "1")).toContain("NO_DRIVER");
    expect(codes([r("1", null, "X", 10, { numberText: "D1001-0" })], "1").some((c) => c === "NUMBER_DIGIT")).toBe(driverNumber(1001) !== "D1001-0");
    expect(codes([r("1", null, "X", 10, { numberText: driverNumber(1999) })], "1")).toContain("NUMBER_UNKNOWN");
    expect(codes([r("1", "a", "Somebody Else", 10)], "1")).toContain("NAME_DIFFERENT");
    expect(codes([r("1", "a", "ONE  sample", 10)], "1")).not.toContain("NAME_DIFFERENT");
  });
  it("stops at one zero too many, too few, twice, zero and below zero", () => {
    expect(codes([r("1", "b", "Sample Two", 30000)], "1")).toContain("BIG");
    expect(codes([r("1", "b", "Sample Two", 300)], "1")).toContain("SMALL");
    expect(codes([r("1", "b", "Sample Two", 3100)], "1")).toEqual([]);
    expect(codes([r("1", "a", "Sample One", 1000), r("2", "a", "Sample One", 900)], "2")).toContain("TWICE");
    expect(codes([r("1", "a", "Sample One", 0)], "1")).toContain("ZERO");
    expect(codes([r("1", "a", "Sample One", -347)], "1")).toContain("NEGATIVE");
  });
  it("a person can accept a point, but never a row without a driver", () => {
    const p = checkRows([r("1", "b", "Sample Two", 30000, { accepted: [{ code: "BIG" }] }), r("2", null, "?", 5, { accepted: [{ code: "NO_DRIVER" }] })], drivers, new Set());
    expect(p.get("1")!.filter(isOpen)).toEqual([]);
    expect(p.get("2")!.find((x) => x.code === "NO_DRIVER")?.must).toBe(true);
  });
  it("knows a name in any order and with other capitals", () => {
    expect(sameName("KHAN, Sample  Ali", "Ali Sample Khan")).toBe(true);
    expect(sameName("Ali Khan", "Ali Khan Sample")).toBe(false);
  });
});

describe("what is taken from a salary", () => {
  const owed = { current: D(150), loans: [{ loanId: "L1", left: D(500), monthly: D(200) }, { loanId: "L2", left: D(1000), monthly: null }] };
  it("pays the oldest debts first and never invents or loses a halala", () => {
    const parts = split(D("700.55"), owed);
    expect(parts).toEqual([{ loanId: null, amount: "150.00" }, { loanId: "L1", amount: "500.00" }, { loanId: "L2", amount: "50.55" }]);
    expect(checkDecision(D(3000), D(0), D("700.55"), parts, owed)).toBeNull();
  });
  it("cannot take more than the salary or more than what is owed", () => {
    expect(checkDecision(D(500), D(0), D(600), split(D(600), owed), owed)).toBe("tooMuchForSalary");
    expect(checkDecision(D(9000), D(0), D(1700), split(D(1700), owed), owed)).toBe("tooMuchForDebt");
    expect(checkDecision(D(-347), D(0), D(1), split(D(1), owed), owed)).toBe("tooMuchForSalary");
  });
  it("carries on what was not taken, also from a salary below zero", () => {
    const a = outcome(D(3000), D(500), D(200), D(1650));
    expect([a.pay.toFixed(2), a.owedAfter.toFixed(2)]).toEqual(["2800.00", "950.00"]);
    const b = outcome(D(-347), D(0), D(0), D(1650));
    expect([b.pay.toFixed(2), b.owedAfter.toFixed(2)]).toEqual(["0.00", "1997.00"]);
  });
});

describe("the month in a file name", () => {
  it("is found in the ways companies write it, and never made up", () => {
    expect(["November 2026 salary (new management) (1).xlsx", "salary_2026-11.xlsx", "Dec-2026.xlsx", "Riders 2026.xlsx", "salary.xlsx"].map(monthIn)).toEqual(["2026-11", "2026-11", "2026-12", null, null]);
  });
});
