/**
 * Reads the company's own salary Excel. It only reads: no amount is ever worked out again or corrected here.
 * Anything that is not completely clear is written down as a note, and a person has to look at it.
 */
import ExcelJS from "exceljs";
import { Prisma } from "@prisma/client";
import { norm } from "../format";

type Dec = Prisma.Decimal;
const D = (v: string | number) => new Prisma.Decimal(v);

export interface Heading { col: number; text: string }
export interface Columns { number: number | null; name: number | null; name2: number | null; courier: number | null; net: number | null; advance: number | null }
export const COLUMN_KEYS = ["number", "name", "name2", "courier", "net", "advance"] as const;

export type NoteCode = "NET_MISSING" | "NET_UNREADABLE" | "NET_DECIMALS" | "PARTS_DIFFER" | "ID_ROUNDED" | "NUMBER_IS_DATE" | "ADVANCE_UNREADABLE" | "NO_NAME" | "DAYS_TOO_MANY";
export interface RowNote { code: NoteCode; a?: string; b?: string }

export interface ReadRow {
  rowNo: number;
  numberText: string | null;
  name: string | null;
  name2: string | null;
  courierId: string | null;
  net: Dec | null;
  netText: string | null;
  advance: Dec | null;
  cells: { h: string; v: string }[];
  notes: RowNote[];
}

export interface ReadSheet {
  tabName: string;
  headerRow: number;
  headers: Heading[];
  columns: Columns;
  rows: ReadRow[];
  rowsTotal: Dec;
  /** The total written under the rows, when there is one. */
  fileTotal: Dec | null;
}

/** Headings as companies really write them, spelling mistakes included. The first one that fits wins. */
const NAMES: Record<keyof Columns, RegExp[]> = {
  number: [/^driver\s*(number|no|id|code)\b/, /^rider\s*(number|no|code)\b/, /رقم السا/],
  name: [/^actual\s*user/, /^(driver|rider|courier|employee)\s*name/, /^name\b/, /اسم/],
  name2: [/^(courier|rider|driver|account)\s*name/, /^name\b/],
  courier: [/^(courier|rider|app|account)\s*id/, /^id$/, /معرف|رقم التطبيق/],
  net: [/^net\s*(salary|pay|amount|total)?\b/, /^(final|total)\s*(salary|pay)\b/, /صافي/],
  advance: [/^advance/, /سلف/],
};
/** The columns that make up the Net in this kind of sheet. Used only to point out a row that does not add up. */
const PARTS = [/^deduction$/, /^food/, /^basic/, /^extra orders/, /^less orders/, /^experience incentive deduction/, /^invalid per order/, /^advance/, /^vehicle rent/, /^hr /, /^traffic/, /^bonus/, /^old adj/, /^protection/];

export const clean = (s: string) => s.replace(/[\u200e\u200f\u2066-\u2069\u00a0]/g, " ").replace(/\s+/g, " ").trim();
export const key = (s: string) => norm(clean(s));

type Raw = { kind: "empty" } | { kind: "number"; n: number } | { kind: "text"; s: string } | { kind: "date"; d: Date } | { kind: "error"; s: string };

export function raw(v: ExcelJS.CellValue): Raw {
  if (v === null || v === undefined || v === "") return { kind: "empty" };
  if (typeof v === "number") return { kind: "number", n: v };
  if (v instanceof Date) return { kind: "date", d: v };
  if (typeof v === "boolean") return { kind: "text", s: v ? "TRUE" : "FALSE" };
  if (typeof v === "string") return clean(v) ? { kind: "text", s: clean(v) } : { kind: "empty" };
  if ("error" in v) return { kind: "error", s: String(v.error) };
  if ("richText" in v) return raw(v.richText.map((x) => x.text).join(""));
  if ("text" in v) return raw(typeof v.text === "string" ? v.text : String(v.text));
  // A formula: the value Excel saved with it. Without a saved value nobody knows what Excel showed.
  if ("result" in v && v.result !== undefined) return raw(v.result as ExcelJS.CellValue);
  if ("formula" in v || "sharedFormula" in v) return { kind: "error", s: "formula" };
  return { kind: "error", s: "?" };
}

/** The shortest text that means exactly the same number, without 1e+21 shapes. */
const plain = (n: number) => D(String(n)).toFixed();

export function shown(v: ExcelJS.CellValue): string {
  const r = raw(v);
  return r.kind === "empty" ? "" : r.kind === "number" ? plain(Math.abs(n8(r.n) - r.n) < 1e-7 ? n8(r.n) : r.n) : r.kind === "date" ? r.d.toISOString().slice(0, 10) : r.s;
}
const n8 = (n: number) => Math.round(n * 1e4) / 1e4;

/** An amount in a cell. "SAR 3,000.50" is an amount; "3.000,50" and "3,0" are not clear, so they are refused. */
export function readMoney(v: ExcelJS.CellValue): { value: Dec | null; exact: boolean; text: string } {
  const r = raw(v);
  const text = shown(v);
  if (r.kind === "number") {
    const value = D(String(r.n)).toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);
    return { value, exact: value.minus(D(String(r.n))).abs().lt("0.0005"), text };
  }
  if (r.kind !== "text") return { value: null, exact: false, text };
  const s = r.s.replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d))).replace("٫", ".").replace(/٬/g, ",").replace(/sar|sr|ريال|ر\.س\.?|\u20c1/gi, "").replace(/−/g, "-").replace(/\s/g, "");
  const m = s.match(/^(\()?([-+])?(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d{1,2}))?(\))?$/);
  if (!m || Boolean(m[1]) !== Boolean(m[5])) return { value: null, exact: false, text };
  const value = D(`${m[3].replace(/,/g, "")}.${m[4] ?? "0"}`);
  return { value: m[1] || m[2] === "-" ? value.neg() : value, exact: true, text };
}

function findColumns(headers: Heading[]): Columns {
  const out: Columns = { number: null, name: null, name2: null, courier: null, net: null, advance: null };
  const find = (k: keyof Columns, not: (number | null)[] = []) => {
    for (const re of NAMES[k]) {
      const h = headers.find((x) => re.test(key(x.text)) && !not.includes(x.col));
      if (h) return h.col;
    }
    return null;
  };
  out.number = find("number");
  out.name = find("name", [out.number]);
  out.name2 = find("name2", [out.number, out.name]);
  out.courier = find("courier", [out.number]);
  // "Net Salary" stands at the end; when several headings fit, the last one is the result.
  for (const re of NAMES.net) {
    const h = headers.findLast((x) => re.test(key(x.text)));
    if (h) { out.net = h.col; break; }
  }
  out.advance = find("advance");
  return out;
}

export class SheetError extends Error {
  constructor(public why: "file" | "heading" | "empty" | "salary") { super(why); }
}

export async function openWorkbook(bytes: Buffer) {
  const wb = new ExcelJS.Workbook();
  try {
    await wb.xlsx.load(bytes as unknown as ArrayBuffer);
  } catch {
    throw new SheetError("file");
  }
  return wb;
}

export async function readSalarySheet(bytes: Buffer, period: string, chosen?: Partial<Columns>): Promise<ReadSheet> {
  const wb = await openWorkbook(bytes);
  let best: { ws: ExcelJS.Worksheet; row: number; headers: Heading[]; columns: Columns; score: number } | null = null;
  for (const ws of wb.worksheets) {
    for (let r = 1; r <= Math.min(20, ws.rowCount); r++) {
      const headers: Heading[] = [];
      ws.getRow(r).eachCell((c, col) => {
        const x = raw(c.value);
        if (x.kind === "text") headers.push({ col, text: x.s });
      });
      const columns = findColumns(headers);
      const score = columns.net && columns.name ? Object.values(columns).filter(Boolean).length : 0;
      if (score > (best?.score ?? 0)) best = { ws, row: r, headers, columns, score };
    }
  }
  if (!best) throw new SheetError("heading");
  const { ws, headers } = best;
  const known = new Set(headers.map((h) => h.col));
  const columns = { ...best.columns };
  for (const k of COLUMN_KEYS) {
    const v = chosen?.[k];
    if (v !== undefined) columns[k] = v === null ? null : known.has(v) ? v : columns[k];
  }
  if (!columns.net || !columns.name) throw new SheetError("heading");

  const cell = (row: ExcelJS.Row, col: number | null) => (col ? row.getCell(col).value : null);
  const text = (row: ExcelJS.Row, col: number | null) => clean(shown(cell(row, col))) || null;
  const parts = headers.filter((h) => PARTS.some((re) => re.test(key(h.text))));
  const daysCol = headers.find((h) => /online days/.test(key(h.text)))?.col ?? null;

  const rows: ReadRow[] = [];
  const sums: { row: ReadRow; sum: Dec }[] = [];
  let fileTotal: Dec | null = null;
  let sum = D(0);
  for (let r = best.row + 1; r <= ws.rowCount; r++) {
    const row = ws.getRow(r);
    const cells = headers.map((h) => ({ h: h.text, v: shown(row.getCell(h.col).value) })).filter((c) => c.v !== "");
    if (!cells.length) continue;
    const name1 = text(row, columns.name);
    const name2 = text(row, columns.name2);
    const courierId = text(row, columns.courier);
    const numberRaw = raw(cell(row, columns.number));
    const numberText = text(row, columns.number);
    const net = readMoney(cell(row, columns.net));

    // The line under the rows: no person in it, and the word "total" or the sum of everything above.
    if (!name1 && !name2 && !courierId && !numberText) {
      const word = net.text.match(/^(?:grand\s*)?(?:total|net|المجموع|الإجمالي|الاجمالي|مجموع)\s*[:=]?\s*(.+)$/i);
      const v = word ? readMoney(word[1]).value : net.value;
      if (v && (word || v.minus(sum).abs().lt(1) || (rows.length > 2 && v.abs().gte(sum.abs().div(2))))) { fileTotal = v; continue; }
      if (!net.text) continue;
    }
    const advance = columns.advance ? readMoney(cell(row, columns.advance)) : null;
    const notes: RowNote[] = [];
    if (!net.text) notes.push({ code: "NET_MISSING" });
    else if (!net.value) notes.push({ code: "NET_UNREADABLE", a: net.text });
    else if (!net.exact) notes.push({ code: "NET_DECIMALS", a: net.text, b: net.value.toFixed(2) });
    if (advance?.text && !advance.value) notes.push({ code: "ADVANCE_UNREADABLE", a: advance.text });
    if (!name1 && !name2) notes.push({ code: "NO_NAME" });
    if (numberRaw.kind === "date") notes.push({ code: "NUMBER_IS_DATE" });
    const id = raw(cell(row, columns.courier));
    if (id.kind === "number" && Math.abs(id.n) >= 1e15) notes.push({ code: "ID_ROUNDED", a: courierId ?? "" });
    const x: ReadRow = {
      rowNo: r, numberText: numberRaw.kind === "date" ? null : numberText, name: name1 ?? name2, name2: name1 && name2 && key(name1) !== key(name2) ? name2 : null,
      courierId, net: net.value, netText: net.text || null, advance: advance?.value && !advance.value.isZero() ? advance.value.abs() : null, cells, notes,
    };
    rows.push(x);
    if (net.value) sum = sum.plus(net.value);
    if (net.value && parts.length >= 5) {
      const p = parts.map((h) => readMoney(row.getCell(h.col).value));
      if (p.some((v) => v.value)) sums.push({ row: x, sum: p.reduce((a, v) => (v.value ? a.plus(v.value) : a), D(0)) });
    }
  }
  if (!rows.length) throw new SheetError("empty");

  // Do the parts of each row add up to its Net? Only asked when that is clearly how this sheet works.
  const off = sums.filter((s) => s.sum.minus(s.row.net!).abs().gte(1));
  if (sums.length >= 5 && off.length <= sums.length * 0.3) for (const s of off) s.row.notes.push({ code: "PARTS_DIFFER", a: s.sum.toFixed(2), b: s.row.net!.toFixed(2) });

  // Days on one courier account, also when two people share it as …-1 and …-2.
  if (daysCol) {
    const max = new Date(Date.UTC(Number(period.slice(0, 4)), Number(period.slice(5, 7)), 0)).getUTCDate();
    const by = new Map<string, ReadRow[]>();
    for (const x of rows) if (x.courierId) by.set(x.courierId.replace(/-\d$/, ""), [...(by.get(x.courierId.replace(/-\d$/, "")) ?? []), x]);
    for (const list of by.values()) {
      const days = list.reduce((a, x) => a + (Number(shown(ws.getRow(x.rowNo).getCell(daysCol).value)) || 0), 0);
      if (days > max) for (const x of list) x.notes.push({ code: "DAYS_TOO_MANY", a: String(days), b: String(max) });
    }
  }
  return { tabName: ws.name, headerRow: best.row, headers, columns, rows, rowsTotal: sum, fileTotal };
}

/** Names from two places that surely mean the same person: the same words, in any order, whatever the capitals. */
export const sameName = (a: string, b: string) => {
  const w = (s: string) => key(s).replace(/[^\p{L}\p{N} ]/gu, " ").split(/\s+/).filter(Boolean).sort().join(" ");
  return w(a) !== "" && w(a) === w(b);
};

/** How much two names look alike, 0 to 1. Only used to put the likely driver first in a list. */
export function nameLikeness(a: string, b: string): number {
  const w = (s: string) => new Set(key(s).replace(/[^\p{L}\p{N} ]/gu, " ").split(/\s+/).filter((x) => x.length > 1));
  const x = w(a), y = w(b);
  if (!x.size || !y.size) return 0;
  let hit = 0;
  for (const p of x) if (y.has(p)) hit += 1; else if ([...y].some((q) => q.length > 3 && p.length > 3 && (q.startsWith(p.slice(0, 4)) || p.startsWith(q.slice(0, 4))))) hit += 0.5;
  return hit / Math.max(x.size, y.size);
}
