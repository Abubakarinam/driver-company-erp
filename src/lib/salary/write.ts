/** Excel files that go back to the company: their own sheet with the Driver Numbers, and an empty one for the next month. */
import ExcelJS from "exceljs";
import { driverNumber } from "../driver-number";
import type { Columns, Heading } from "./read";

const HEAD: Partial<ExcelJS.Style> = { font: { bold: true }, fill: { type: "pattern", pattern: "solid", fgColor: { argb: "FFE6EBFF" } }, numFmt: "@" };

/** The same file, with one column filled in or added at the end. Every other cell stays as it was. */
export async function withNumbers(bytes: Buffer, s: { tabName: string; headerRow: number; columns: Columns; headers: Heading[] }, rows: { rowNo: number; number: number | null }[]) {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(bytes as unknown as ArrayBuffer);
  const ws = wb.getWorksheet(s.tabName) ?? wb.worksheets[0];
  const col = s.columns.number ?? Math.max(...s.headers.map((h) => h.col)) + 1;
  if (!s.columns.number) {
    const c = ws.getRow(s.headerRow).getCell(col);
    c.style = { ...ws.getRow(s.headerRow).getCell(col - 1).style };
    c.value = "Driver Number";
    ws.getColumn(col).width = 16;
  }
  for (const r of rows) {
    if (!r.number) continue;
    const c = ws.getRow(r.rowNo).getCell(col);
    c.value = driverNumber(r.number);
    c.numFmt = "@";
  }
  return Buffer.from(await wb.xlsx.writeBuffer());
}

export interface BlankRow { number: number; name: string; account: string | null; courierId: string | null; kind: string; owes: number | null }

/** A new month with every driver already in it. The headings are those of the last sheet, so formulas and habits stay. */
export async function blankSheet(title: string, last: { headers: Heading[]; columns: Columns } | null, rows: BlankRow[]) {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet(title, { views: [{ state: "frozen", ySplit: 1, xSplit: 1 }] });
  const old = (last?.headers ?? []).filter((h) => h.col !== last?.columns.number);
  const base = old.length ? old.map((h) => ({ text: h.text, from: h.col })) : [{ text: "Name", from: -1 }, { text: "Courier ID", from: -2 }, { text: "Net Salary", from: -3 }];
  const c = last?.columns;
  ws.addRow(["Driver Number", ...base.map((h) => h.text)]).eachCell((x) => { x.style = HEAD; });
  for (const r of rows) {
    ws.addRow([driverNumber(r.number), ...base.map((h) => {
      if (h.from === -1 || h.from === c?.name) return c?.name2 && r.account === null ? r.name : r.name;
      if (h.from === c?.name2) return r.account ?? r.name;
      if (h.from === -2 || h.from === c?.courier) return r.courierId ?? "";
      return null;
    })]);
  }
  ws.getColumn(1).width = 16;
  // Courier IDs are text: as a number Excel keeps only 15 digits.
  base.forEach((h, i) => { const x = ws.getColumn(i + 2); x.width = h.from === c?.name || h.from === c?.name2 || h.from === -1 ? 30 : h.from === c?.courier || h.from === -2 ? 24 : 16; if (h.from === c?.courier || h.from === -2) x.numFmt = "@"; });
  ws.getColumn(1).numFmt = "@";
  return Buffer.from(await wb.xlsx.writeBuffer());
}

/** Every driver with the Driver Number, to copy into a sheet the company already has. */
export async function numberList(rows: BlankRow[]) {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Drivers", { views: [{ state: "frozen", ySplit: 1 }] });
  const money = rows.some((r) => r.owes !== null);
  ws.addRow(["Driver Number", "Name", "Type", "Courier ID", ...(money ? ["Owes now (SAR)"] : [])]).eachCell((x) => { x.style = HEAD; });
  for (const r of rows) ws.addRow([driverNumber(r.number), r.name, r.kind, r.courierId ?? "", ...(money ? [r.owes] : [])]);
  [16, 34, 14, 24, 16].forEach((w, i) => { ws.getColumn(i + 1).width = w; });
  return Buffer.from(await wb.xlsx.writeBuffer());
}
