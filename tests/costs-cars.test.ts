import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { cleanMarks } from "@/lib/cars";
import { newMarks, type Mark } from "@/lib/cars/marks";
import { iqamaEnough, schedule, transferPrice } from "@/lib/costs/kinds";
import { mergeList } from "@/lib/lists";

describe("taking a driver's part back", () => {
  it("always adds up to the exact amount", () => {
    for (const cents of [200_000, 100_001, 99_999, 1, 333_333, 65_000]) for (const months of [1, 2, 3, 5, 7, 12, 60]) {
      const parts = schedule(cents, "MONTHS", months);
      expect(parts.reduce((a, b) => a + b, 0)).toBe(cents);
      expect(parts.length).toBeLessThanOrEqual(months);
      expect(Math.min(...parts)).toBeGreaterThan(0);
    }
    expect(schedule(200_000, "MONTHS", 2)).toEqual([100_000, 100_000]);
    expect(schedule(200_000, "ONCE", 9)).toEqual([200_000]);
    expect(schedule(200_000, "LATER", 3)).toEqual([]);
    expect(schedule(0, "MONTHS", 3)).toEqual([]);
  });
  it("knows the usual transfer fee and when an iqama is too short", () => {
    expect([1, 2, 3, 4].map(transferPrice)).toEqual([2000, 4000, 6000, 6000]);
    expect(iqamaEnough(89, 3)).toBe(false);
    expect(iqamaEnough(90, 3)).toBe(true);
  });
});

describe("damage on the drawing of a car", () => {
  const old: Mark = { id: "a", zone: "LEFT", x: 0.5, y: 0.5, kind: "SCRATCH", size: "S", note: null, since: "2026-01-02" };
  it("keeps the first day of an old mark and dates a new one, whatever the form says", () => {
    const now = cleanMarks([{ ...old, since: "2020-01-01" }, { ...old, id: "b", since: "2020-01-01" }], [old], "2026-05-05");
    expect(now.map((m) => m.since)).toEqual(["2026-01-02", "2026-05-05"]);
    expect(newMarks([old], now).map((m) => m.id)).toEqual(["b"]);
  });
  it("drops marks that make no sense and keeps the old ones when nothing was sent", () => {
    expect(cleanMarks([{ ...old, x: 4 }, { ...old, kind: "BOOM" }, { ...old, zone: "MOON" }, null], [old], "2026-05-05")).toEqual([]);
    expect(cleanMarks(null, [old], "2026-05-05")).toEqual([old]);
  });
});

describe("the company's own lists", () => {
  it("switches built-in entries off, adds own ones and keeps Other at the end", () => {
    const base = { active: true, must: false, labelAr: null, position: 0 };
    const l = mergeList("GEAR", [{ ...base, list: "GEAR", key: "HELMET", label: null, active: false }, { ...base, list: "GEAR", key: "own_1", label: "Rain coat" }, { ...base, list: "ITEM", key: "own_2", label: "Not here" }]);
    expect(l.find((x) => x.key === "HELMET")?.on).toBe(false);
    expect(l.slice(-2).map((x) => x.key)).toEqual(["own_1", "OTHER"]);
    expect(l.some((x) => x.key === "own_2")).toBe(false);
  });
});
