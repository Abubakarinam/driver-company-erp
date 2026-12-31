import { describe, expect, it } from "vitest";
import { boxTotals, countedTotal } from "@/lib/cash/totals";

describe("petty cash of a month", () => {
  const box = {
    opening: "482.75",
    handovers: [{ amount: 5000, status: "CONFIRMED" as const }, { amount: 2500, status: "PENDING" as const }, { amount: 900, status: "REJECTED" as const }],
    entries: [
      { kind: "DRIVER_BORROWED" as const, amount: -50 }, { kind: "OFFICE" as const, amount: "-35.50" }, { kind: "VEHICLE" as const, amount: -110 }, { kind: "DRIVER_SALARY" as const, amount: -1000 },
      { kind: "DRIVER_REPAID" as const, amount: 20 }, { kind: "OFFICE" as const, amount: -999, undone: true }, { kind: "REVERSAL" as const, amount: 999 },
    ],
  };

  it("takes every item off what was given, and only counts confirmed money", () => {
    const t = boxTotals(box);
    expect(t.given.toFixed(2)).toBe("5000.00");
    expect(t.waiting.toFixed(2)).toBe("2500.00");
    expect(t.spent.toFixed(2)).toBe("1195.50");
    expect(t.left.toFixed(2)).toBe("4307.25");
  });

  it("adds up counted notes and coins exactly", () => {
    expect(countedTotal({ "500": 8, "100": 3, "5": 1, "0.5": 4, "0.25": 1 }).toFixed(2)).toBe("4307.25");
    expect(() => countedTotal({ "100": -1 })).toThrow();
  });
});
