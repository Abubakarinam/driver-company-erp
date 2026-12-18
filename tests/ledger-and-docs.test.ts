import { describe, expect, it } from "vitest";
import { signedAmount } from "@/lib/ledger";
import { expiryState } from "@/lib/documents";
import { classifyDocumentFile, parseDriverCardText, parseDriverFolderName } from "@/lib/importers/classify";

describe("ledger sign convention", () => {
  it("credits earnings and debits charges", () => {
    expect(signedAmount("EARNING", "100").toNumber()).toBe(100);
    expect(signedAmount("CAR_RENT", "800.10").toNumber()).toBe(-800.1);
    expect(signedAmount("CASH_HANDED_IN", "-50").toNumber()).toBe(50);
    expect(signedAmount("ADJUSTMENT", "20", "debit").toNumber()).toBe(-20);
    expect(() => signedAmount("ADJUSTMENT", "20")).toThrow();
    expect(() => signedAmount("LOAN_REPAYMENT", "20")).toThrow();
  });
});

describe("document expiry", () => {
  const today = new Date(Date.UTC(2026, 11, 18));
  it("classifies expiry state", () => {
    expect(expiryState("IQAMA", new Date(Date.UTC(2026, 9, 5)), today)).toBe("expired");
    expect(expiryState("IQAMA", new Date(Date.UTC(2027, 0, 30)), today)).toBe("soon");
    expect(expiryState("IQAMA", new Date(Date.UTC(2028, 0, 1)), today)).toBe("valid");
    expect(expiryState("TGA_DRIVER_CARD", null, today)).toBe("missing");
    expect(expiryState("PHOTO", null, today)).toBe("not_applicable");
  });
});

describe("folder import helpers", () => {
  it("reads folder names", () => {
    expect(parseDriverFolderName("Test Rider Name-0441")).toEqual({ name: "Test Rider Name", iqamaLast4: "0441" });
    expect(parseDriverFolderName("Muhammed  Ahmed Test-2022")).toEqual({ name: "Muhammed Ahmed Test", iqamaLast4: "2022" });
    expect(parseDriverFolderName("No Number")).toEqual({ name: "No Number", iqamaLast4: null });
  });
  it("classifies files", () => {
    expect(classifyDocumentFile("Iqama.jpeg")).toBe("IQAMA");
    expect(classifyDocumentFile("Driver Card.jpg")).toBe("TGA_DRIVER_CARD");
    expect(classifyDocumentFile("License Light Transport.png")).toBe("LIGHT_TRANSPORT_LICENSE");
    expect(classifyDocumentFile("Licence 2.png")).toBe("LICENSE_UNCLASSIFIED");
    expect(classifyDocumentFile("Selfie.png")).toBe("PHOTO");
    expect(classifyDocumentFile("Screenshot 2026-08-02.png")).toBe("OTHER");
  });
  it("parses a TGA driver card text layout", () => {
    const text = [
      "Driver Card Number:  38.00000001  38.00000001",
      "Driver Id:  2000000001  2000000001",
      "Issue Date:  2026-07-23  2026-07-23",
      "Expiration Date:  2027-04-07  2027-04-07",
      "License Number:  38/00000001  38/00000001",
      "License City:  Jeddah  x",
      "Issue Date:  2024-05-04  2024-05-04",
      "Expiry Date:  2027-04-05  2027-04-05",
      "MOI Number:  7000000001  7000000001",
      "Name:  Test Company  x",
    ].join("\n");
    expect(parseDriverCardText(text)).toEqual({
      cardNumber: "38.00000001", driverId: "2000000001", issueDate: "2026-07-23", expiryDate: "2027-04-07",
      licenseNumber: "38/00000001", licenseCity: "Jeddah", licenseExpiry: "2027-04-05", moiNumber: "7000000001", companyName: "Test Company",
    });
  });
});
