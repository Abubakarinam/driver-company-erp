import { describe, expect, it } from "vitest";
import { cleanIban, groupIban } from "@/lib/iban";
import { normalisePlate, plateParts } from "@/lib/plate";

describe("number plates", () => {
  it("brings every way of typing a plate to one form", () => {
    for (const typed of ["2612 BTA", "2612bta", " 2612-B T A ", "2612 b.t.a"]) expect(normalisePlate(typed)).toBe("2612 BTA");
  });
  it("reads an Arabic plate from the right, so it is the same car", () => {
    expect(normalisePlate("ا ط ب ٢٦١٢")).toBe("2612 BTA");
    expect(normalisePlate("أ ط ب 2612")).toBe("2612 BTA");
    expect(normalisePlate("هـ ر د 77")).toBe("77 DRH");
  });
  it("puts each Arabic letter above its Latin letter", () => {
    expect(plateParts("2612 BTA")).toEqual({ digits: "2612", letters: "B T A", arabicDigits: "٢٦١٢", arabicLetters: "ا ط ب" });
    expect(plateParts("BTA 2612")?.digits).toBe("2612");
    expect(plateParts("CD 12-77")).toBeNull();
  });
});

describe("IBAN", () => {
  it("accepts a right number in any spacing and refuses a wrong one", () => {
    expect(cleanIban("SA03 8000 0000 6080 1016 7519")).toBe("SA0380000000608010167519");
    expect(cleanIban("sa0380000000608010167519")).toBe("SA0380000000608010167519");
    expect(cleanIban("SA0380000000608010167518")).toBeNull();
    expect(cleanIban("GB0380000000608010167519")).toBeNull();
    expect(groupIban("SA0380000000608010167519")).toBe("SA03 8000 0000 6080 1016 7519");
  });
});
