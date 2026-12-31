import ExcelJS from "exceljs";
import { driverNumber } from "../../src/lib/driver-number";

/** One line of the made-up company's own salary Excel. */
export interface SheetLine { number: number | null; courier: string; name: string; user?: string; days: number; orders: number; foodCut?: number; ruleCut?: number; lessOrders?: number; fine?: number; rent?: number; bonus?: number }

const HEAD = ["S/R", "Driver Number", "Courier ID", "Courier name", "Actual User", "Is valid", "Online Days", "Delivered Orders", "Deduction", "food compensation", "Basic Salary", "Extra Orders Incentive", "Less Orders Deduction", "Advance Paid", "Vehicle Rent", "Traffic Fine", "Bonus", "Net Salary", "Status"];

/** The pay rule of this sheet: 5,300 for 26 days and 450 orders, 7 more for every order above, 10 less for every order missing. */
export async function demoSheet(tab: string, lines: SheetLine[]): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet(tab);
  ws.addRow(HEAD).eachCell((c) => { c.font = { bold: true }; c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFE8ECFB" } }; });
  let total = 0;
  lines.forEach((l, i) => {
    const valid = l.orders >= 300;
    const basic = valid ? Math.round((5300 * Math.min(l.days, 26)) / 26) : l.orders * 6;
    const extra = valid ? Math.max(0, l.orders - 450) * 7 : 0;
    const less = valid ? -Math.min(1200, Math.max(0, 450 - l.orders) * 10) : 0;
    const net = basic + extra + less - (l.ruleCut ?? 0) - (l.foodCut ?? 0) - (l.rent ?? 0) - (l.fine ?? 0) + (l.bonus ?? 0);
    total += net;
    ws.addRow([i + 1, l.number ? driverNumber(l.number) : null, l.courier, l.name, l.user ?? null, valid ? "Valid" : "Not valid", l.days, l.orders, -(l.ruleCut ?? 0), -(l.foodCut ?? 0), basic, extra, less, 0, -(l.rent ?? 0), -(l.fine ?? 0), l.bonus ?? 0, net, "Ready"]);
  });
  ws.addRow([]);
  ws.getRow(ws.rowCount + 2).getCell(HEAD.indexOf("Net Salary") + 1).value = `Total ${total}`;
  HEAD.forEach((h, i) => { ws.getColumn(i + 1).width = Math.max(12, h.length + 2); });
  return Buffer.from(await wb.xlsx.writeBuffer());
}
