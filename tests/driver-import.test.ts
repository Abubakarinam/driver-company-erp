import ExcelJS from "exceljs";
import { describe, expect, it } from "vitest";
import { checkDriverRows, driverTemplate, mobile, readDay, readDriverSheet } from "@/lib/drivers/import";

const book = async (rows: unknown[][]) => {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("List");
  for (const r of rows) ws.addRow(r);
  return Buffer.from(await wb.xlsx.writeBuffer());
};
const world = { drivers: [{ name: "Old Driver", nameAr: null, names: [], iqama: "2000000009", phone: "+966500000009" }], companies: [{ id: "c1", names: ["AAA", "First Co."] }], apps: ["Keeta", "HungerStation"], accounts: [{ app: "Keeta", id: "77", name: "Old Driver" }], today: "2026-12-31" };
const check = async (rows: unknown[][]) => checkDriverRows(await readDriverSheet(await book(rows)), world);
const codes = (r: { points: { code: string }[] }) => r.points.map((p) => p.code);

describe("many drivers from one Excel", () => {
  it("reads the ready-made Excel, with the first zero of a mobile kept or lost", async () => {
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load((await driverTemplate({ own: ["Room number"], apps: ["Keeta"], companies: ["AAA"] })) as unknown as ArrayBuffer);
    const ws = wb.getWorksheet("Drivers")!;
    const head = (ws.getRow(1).values as string[]).slice(1);
    const set = (row: number, v: Record<string, ExcelJS.CellValue>) => { for (const [k, x] of Object.entries(v)) ws.getCell(row, head.indexOf(k) + 1).value = x; };
    set(2, { Name: "New  One", "Kafala or Freelancer": "Kafala", Mobile: "0500000001", "Iqama number": "2000000001", "Iqama ends on": new Date("2027-06-05T00:00:00Z"), "Courier ID": "1772000000000001", App: "Keeta", "Room number": "12" });
    set(3, { Name: "New Two", "Kafala or Freelancer": "Freelancer", Mobile: 500000002 });
    const sheet = await readDriverSheet(Buffer.from(await wb.xlsx.writeBuffer()), [{ key: "own1", names: ["Room number"] }]);
    expect(sheet.tabName).toBe("Drivers");
    const [a, b] = checkDriverRows(sheet, world);
    expect(a.v).toMatchObject({ name: "New One", kind: "KAFALA", phone: "+966500000001", iqama: "2000000001", iqamaEnds: "2027-06-05", courier: "1772000000000001" });
    expect(a).toMatchObject({ state: "good", app: "Keeta", extra: { own1: "12" } });
    expect(b).toMatchObject({ state: "good", v: { kind: "FREELANCER", phone: "+966500000002" } });
    expect(sheet.rows).toHaveLength(2);
  });
  it("reads an own list with its own headings", async () => {
    const [a] = await check([["My riders"], ["No", "Rider Name", "Contact No", "Iqama Expiry", "Iqama No", "Type"], [1, "Sample Person", "966500000003", "05/06/2027", 2000000003, "free lancer"], ["", "Total 1"]]);
    expect(a).toMatchObject({ state: "good", v: { name: "Sample Person", phone: "+966500000003", iqamaEnds: "2027-06-05", iqama: "2000000003", kind: "FREELANCER" } });
  });
  it("stops rows with a mistake, and never guesses", async () => {
    const rows = await check([
      ["Name", "Mobile", "Iqama", "Iqama expiry", "IBAN", "Courier ID", "App", "Type"],
      ["Bad Phone", "12345", null, null, null, null, null, "Kafala"], ["Bad Iqama", null, "123", null, null, null, null, "Kafala"], ["Hijri", null, null, "1448/05/01", null, null, null, "Kafala"], ["No Such Day", null, null, "31/02/2027", null, null, null, "Kafala"],
      ["Bad Iban", null, null, null, "SA0380000000608010167518", null, null, "Kafala"], ["Rounded", null, null, null, null, 1772000000000001, "Keeta", "Kafala"], ["No App", null, null, null, null, "55", null, "Kafala"], [null, "0500000004", "2000000004", null, null, null, null, "Kafala"], ["Strange", null, null, null, null, null, null, "maybe"],
    ]);
    expect(rows.map((r) => codes(r)[0])).toEqual(["PHONE", "IQAMA", "HIJRI", "DATE", "IBAN", "COURIER_ROUNDED", "COURIER_APP", "NO_NAME", "KIND"]);
    expect(rows.every((r) => r.state === "stop")).toBe(true);
  });
  it("finds people who are already there, and asks about the same name or mobile", async () => {
    const rows = await check([
      ["Name", "Mobile", "Iqama", "Courier ID", "App", "Type"],
      ["Other Writing", null, "2000000009", null, null, "Kafala"], ["Driver Old", null, null, null, null, "Kafala"], ["Old Driver", "0500000005", "2000000005", null, null, "Kafala"], ["Somebody", "0500000009", null, "77", "keeta", "Freelancer"],
      ["Twin", "0500000006", "2000000006", "88", "Keeta", "Freelancer"], ["Twin", "0500000006", "2000000006", "88", "Keeta", "Kafala"],
    ]);
    expect(rows.map((r) => r.state)).toEqual(["here", "here", "ask", "ask", "stop", "stop"]);
    expect(codes(rows[3])).toEqual(["SAME_PHONE", "COURIER_SHARED"]);
    expect(codes(rows[4])).toContain("COURIER_SHARED"); // the kafala driver owns the ID
    expect(codes(rows[5])).not.toContain("COURIER_SHARED");
  });
  it("refuses a salary sheet and a file without names", async () => {
    await expect(readDriverSheet(await book([["Courier Name", "Net Salary"], ["A", 1]]))).rejects.toMatchObject({ why: "salary" });
    await expect(readDriverSheet(await book([["X", "Y"], ["A", 1]]))).rejects.toMatchObject({ why: "heading" });
  });
  it("reads days and mobiles strictly", () => {
    expect(readDay("5 Jun 2027")).toEqual({ day: "2027-06-05" });
    expect(readDay("06/2027")).toEqual({ bad: "DATE" });
    expect(readDay(46000)).toEqual({ bad: "DATE" });
    expect([mobile("+92 300 1234567"), mobile("0301234567"), mobile("00966500000001"), mobile("05000")]).toEqual(["+923001234567", null, "+966500000001", null]);
  });
});
