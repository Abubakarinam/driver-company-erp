import ExcelJS from "exceljs";

export type Row = Record<string, unknown>;

/** Normalises an ExcelJS cell value: formula results, rich text, hyperlinks, dates. */
export function cellValue(v: ExcelJS.CellValue): unknown {
  if (v === null || v === undefined) return null;
  if (v instanceof Date) return v;
  if (typeof v === "object") {
    if ("result" in v) return cellValue((v as ExcelJS.CellFormulaValue).result as ExcelJS.CellValue);
    if ("richText" in v) return (v as ExcelJS.CellRichTextValue).richText.map((r) => r.text).join("");
    if ("text" in v) return (v as ExcelJS.CellHyperlinkValue).text;
    if ("error" in v) return null;
  }
  return v;
}

/** Header keys are trimmed and lower-cased so " completed_orders" and "Completed_Orders" match. */
export const headerKey = (h: unknown) => String(h ?? "").trim().toLowerCase().replace(/\s+/g, " ");

export function sheetToRows(ws: ExcelJS.Worksheet): Row[] {
  const header = ws.getRow(1);
  const keys: string[] = [];
  header.eachCell({ includeEmpty: true }, (cell, col) => {
    keys[col] = headerKey(cellValue(cell.value));
  });
  const rows: Row[] = [];
  ws.eachRow({ includeEmpty: false }, (row, rowNumber) => {
    if (rowNumber === 1) return;
    const obj: Row = {};
    let hasValue = false;
    row.eachCell({ includeEmpty: false }, (cell, col) => {
      const k = keys[col];
      if (!k) return;
      const val = cellValue(cell.value);
      if (val !== null && val !== "") hasValue = true;
      obj[k] = val;
    });
    if (hasValue) rows.push(obj);
  });
  return rows;
}

export function num(v: unknown): number {
  if (v === null || v === undefined || v === "") return 0;
  if (typeof v === "number") return Number.isFinite(v) ? v : 0;
  const cleaned = String(v).replace(/[^0-9.\-]/g, "");
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : 0;
}

/** IDs are always text. Numbers are converted without scientific notation. */
export function idText(v: unknown): string {
  if (v === null || v === undefined) return "";
  if (typeof v === "number") return BigInt(Math.round(v)).toString();
  return String(v).trim();
}

export async function loadWorkbook(bytes: Buffer | ArrayBuffer) {
  const wb = new ExcelJS.Workbook();
  // ExcelJS's type for load() expects a Node Buffer
  await wb.xlsx.load(bytes as unknown as Parameters<typeof wb.xlsx.load>[0]);
  return wb;
}

export function findSheet(wb: ExcelJS.Workbook, names: string[]): ExcelJS.Worksheet | undefined {
  const wanted = names.map((n) => n.trim().toLowerCase());
  return wb.worksheets.find((ws) => wanted.includes(ws.name.trim().toLowerCase()));
}
