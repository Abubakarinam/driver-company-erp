/**
 * Reads one Excel with many drivers. It only reads and points things out: nothing is guessed, and nothing is saved here.
 * A value that is not completely clear stops its row, so the person can correct the Excel and upload it again.
 */
import ExcelJS from "exceljs";
import { cleanIban } from "../iban";
import { key, openWorkbook, raw, sameName, SheetError, shown } from "../salary/read";

export const IMPORT_FIELDS = ["name", "nameAr", "kind", "phone", "iqama", "iqamaEnds", "licenceEnds", "nationality", "born", "passport", "city", "joined", "bank", "iban", "courier", "app", "company", "note"] as const;
export type ImportField = (typeof IMPORT_FIELDS)[number];

/** The headings of the ready-made Excel. An own Excel may write them differently; NAMES below finds those. */
export const HEADINGS: Record<ImportField, string> = {
  name: "Name", nameAr: "Name in Arabic", kind: "Kafala or Freelancer", phone: "Mobile", iqama: "Iqama number", iqamaEnds: "Iqama ends on", licenceEnds: "Driving licence ends on", nationality: "Nationality",
  born: "Date of birth", passport: "Passport number", city: "City", joined: "Started on", bank: "Bank", iban: "IBAN", courier: "Courier ID", app: "App", company: "Company", note: "Note",
};
const DATES: ImportField[] = ["iqamaEnds", "licenceEnds", "born", "joined"];

/** Looked for in this order, and a heading is used only once: "iqama expiry" must be taken before "iqama". */
const NAMES: [ImportField, RegExp][] = [
  ["nameAr", /arabic|^الاسم (بال|ال)?عربي/], ["iqamaEnds", /^(iqama|residence|id)\b.*(end|expir|valid|until|date)|(انتهاء|صلاحيه).*(الاقامه|الهويه)/], ["licenceEnds", /licen[cs]e.*(end|expir|valid|until|date)|(انتهاء|صلاحيه).*الرخصه/],
  ["born", /birth|^dob\b|الميلاد/], ["joined", /^(started|start|join|joined|joining|hire|hired)\b|تاريخ (البدء|الالتحاق|المباشره)/], ["courier", /^(courier|rider|app|account)\s*(id|no|number|code)\b|معرف|رقم التطبيق/],
  ["iban", /iban|الايبان|ايبان/], ["bank", /^bank|البنك/], ["passport", /passport|الجواز/], ["iqama", /iqama|resident id|^(national )?id( (no|number))?$|الاقامه|الهويه/], ["phone", /mobile|phone|whats|contact|الجوال|الهاتف/],
  ["nationality", /national|country|الجنسيه/], ["kind", /kafala|kafeel|freelanc|^(type|kind)|الكفاله|النوع/], ["city", /^city|المدينه/], ["app", /^(app|platform|application)\b|^التطبيق/], ["company", /^(company|sponsor company)|^الشركه/],
  ["note", /^(note|remark|comment)|ملاحظ/], ["name", /^actual\s*user|^(full|driver|rider|courier|employee|staff)?\s*name\b|^الاسم|^اسم/],
];

export type ImportCode =
  | "NO_NAME" | "KIND" | "PHONE" | "IQAMA" | "DATE" | "HIJRI" | "IBAN" | "COURIER_ROUNDED" | "COURIER_APP" | "COMPANY" | "IQAMA_TWICE" // the row waits until the Excel is corrected
  | "HERE" // already in the system
  | "SAME_NAME" | "SAME_PHONE" | "NAME_TWICE" | "PHONE_TWICE" // a person decides
  | "NO_KIND" | "ENDED" | "COURIER_SHARED"; // good to know
export interface ImportPoint { code: ImportCode; field?: ImportField; a?: string }
export const STOPS: ImportCode[] = ["NO_NAME", "KIND", "PHONE", "IQAMA", "DATE", "HIJRI", "IBAN", "COURIER_ROUNDED", "COURIER_APP", "COMPANY", "IQAMA_TWICE", "HERE"];
const ASKS: ImportCode[] = ["SAME_NAME", "SAME_PHONE", "NAME_TWICE", "PHONE_TWICE"];

export interface ImportRow {
  rowNo: number;
  v: Partial<Record<ImportField, string>>;
  extra: Record<string, string>;
  points: ImportPoint[];
}
export interface ImportSheet { tabName: string; found: { field: ImportField | null; text: string; own?: boolean }[]; rows: ImportRow[] }

const digits = (s: string) => s.replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)));
const iso = (y: number, m: number, d: number) => {
  const x = new Date(Date.UTC(y, m - 1, d));
  return x.getUTCFullYear() === y && x.getUTCMonth() === m - 1 && x.getUTCDate() === d ? x.toISOString().slice(0, 10) : null;
};

/** A real Excel date, 2027-06-05 or 05/06/2027 (day first, as in Saudi Arabia). The list shows the month as a word, so a person sees how it was read. */
export function readDay(cell: ExcelJS.CellValue): { day: string } | { bad: "DATE" | "HIJRI" } {
  const r = raw(cell);
  let y = 0, m = 0, d = 0;
  if (r.kind === "date") [y, m, d] = [r.d.getUTCFullYear(), r.d.getUTCMonth() + 1, r.d.getUTCDate()];
  else if (r.kind === "text") {
    const s = digits(r.s);
    const a = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/);
    const b = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/);
    const c = s.match(/^(\d{1,2})[ -]([a-z]{3})[a-z]*[ -,]+(\d{4})$/i);
    if (a) [y, m, d] = [+a[1], +a[2], +a[3]];
    else if (b) [y, m, d] = [+b[3], +b[2], +b[1]];
    else if (c) [y, m, d] = [+c[3], ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"].indexOf(c[2].toLowerCase()) + 1, +c[1]];
  }
  if (y >= 1300 && y < 1500) return { bad: "HIJRI" };
  const day = y >= 1930 && y < 2100 && m ? iso(y, m, d) : null;
  return day ? { day } : { bad: "DATE" };
}

export async function readDriverSheet(bytes: Buffer, own: { key: string; names: string[] }[] = []): Promise<ImportSheet> {
  const wb = await openWorkbook(bytes);
  let salary = false;
  let best: { ws: ExcelJS.Worksheet; row: number; map: Map<number, ImportField>; mine: Map<number, string>; found: ImportSheet["found"] } | null = null;
  for (const ws of wb.worksheets) {
    for (let r = 1; r <= Math.min(20, ws.rowCount); r++) {
      const heads: { col: number; text: string }[] = [];
      ws.getRow(r).eachCell((c, col) => { const x = raw(c.value); if (x.kind === "text") heads.push({ col, text: x.s }); });
      if (heads.some((h) => /^net\s*(salary|pay)/.test(key(h.text)))) salary = true;
      const mine = new Map(heads.flatMap((h) => { const o = own.find((x) => x.names.some((n) => key(n) === key(h.text))); return o ? [[h.col, o.key] as const] : []; }));
      const map = new Map<number, ImportField>();
      for (const [field, re] of NAMES) {
        const free = heads.filter((h) => !map.has(h.col) && !mine.has(h.col));
        const h = free.find((x) => key(x.text) === key(HEADINGS[field])) ?? free.find((x) => re.test(key(x.text)));
        if (h) map.set(h.col, field);
      }
      if (![...map.values()].includes("name")) continue;
      if (map.size + mine.size > (best ? best.map.size + best.mine.size : 0)) best = { ws, row: r, map, mine, found: heads.map((h) => ({ field: map.get(h.col) ?? null, text: h.text, own: mine.has(h.col) })) };
    }
  }
  if (salary) throw new SheetError("salary");
  if (!best) throw new SheetError("heading");
  const { ws, map, mine } = best;
  const rows: ImportRow[] = [];
  for (let n = best.row + 1; n <= ws.rowCount; n++) {
    const v: ImportRow["v"] = {}, extra: Record<string, string> = {}, points: ImportPoint[] = [];
    for (const [col, k] of mine) { const s = shown(ws.getRow(n).getCell(col).value); if (s) extra[k] = s.slice(0, 500); }
    for (const [col, field] of map) {
      const cell = ws.getRow(n).getCell(col).value;
      const r = raw(cell);
      if (r.kind === "empty") continue;
      const s = shown(cell);
      if (r.kind === "error") { points.push({ code: DATES.includes(field) ? "DATE" : field === "phone" ? "PHONE" : field === "iqama" ? "IQAMA" : "NO_NAME", field, a: s }); continue; }
      if (DATES.includes(field)) {
        const d = readDay(cell);
        if ("day" in d) v[field] = d.day; else points.push({ code: d.bad, field, a: s });
      } else if (field === "phone") {
        // Excel drops the first zero of a mobile number that is stored as a number.
        const p = mobile(s);
        if (p) v.phone = p; else points.push({ code: "PHONE", a: s });
      } else if (field === "iqama") {
        const i = digits(s).replace(/[\s-]/g, "");
        if (/^[12]\d{9}$/.test(i)) v.iqama = i; else points.push({ code: "IQAMA", a: s });
      } else if (field === "iban") {
        const i = cleanIban(digits(s));
        if (i) v.iban = i; else points.push({ code: "IBAN", a: s });
      } else if (field === "kind") {
        const k = key(s);
        if (/freelanc|^free\b|حر/.test(k)) v.kind = "FREELANCER";
        else if (/kafal|kafeel|sponsor|company|كفال/.test(k)) v.kind = "KAFALA";
        else points.push({ code: "KIND", a: s });
      } else if (field === "courier") {
        // Excel keeps only 15 digits of a number, so the last ones of a longer ID may be wrong.
        if (r.kind === "number" && s.replace(/\D/g, "").length > 15) points.push({ code: "COURIER_ROUNDED", a: s });
        else v.courier = s.replace(/\s/g, "");
      } else v[field] = field === "passport" ? s.toUpperCase().replace(/\s/g, "") : s.slice(0, 300);
    }
    if (!Object.keys(v).length && !points.length) continue;
    if (!v.name) {
      // A line of totals or a note under the list is not a driver.
      if (Object.keys(v).length + points.length < 2) continue;
      if (!points.some((p) => p.code === "NO_NAME")) points.push({ code: "NO_NAME" });
    }
    rows.push({ rowNo: n, v, extra, points });
  }
  if (!rows.length) throw new SheetError("empty");
  return { tabName: ws.name, found: best.found, rows };
}

export function mobile(text: string): string | null {
  const d = digits(text).replace(/\D/g, "").replace(/^00/, "");
  const p = /^05\d{8}$/.test(d) ? d.slice(1) : /^5\d{8}$/.test(d) ? d : null;
  if (p) return `+966${p}`;
  return /^9665\d{8}$/.test(d) || (/^\s*(\+|00)/.test(text) && /^\d{9,15}$/.test(d)) ? `+${d}` : null;
}

export interface KnownDriver { name: string; nameAr: string | null; names: string[]; iqama: string | null; phone: string | null }

export const firstOwner = <R extends { v: ImportRow["v"] }>(rows: R[]) => rows.find((o) => o.v.kind === "KAFALA") ?? rows[0];

/** Everything that needs the whole list or the drivers who are already in the system. */
export function checkDriverRows(sheet: ImportSheet, x: { drivers: KnownDriver[]; companies: { id: string; names: string[] }[]; apps: string[]; accounts: { app: string; id: string; name: string }[]; today: string }) {
  return sheet.rows.map((r) => {
    const points = [...r.points];
    const others = sheet.rows.filter((o) => o !== r);
    const add = (code: ImportCode, a?: string, field?: ImportField) => points.push({ code, a, field });
    const { name, iqama, phone, courier, app, company } = r.v;
    const byId = iqama ? x.drivers.find((d) => d.iqama === iqama) : undefined;
    if (byId) add("HERE", byId.name);
    if (iqama && others.some((o) => o.v.iqama === iqama)) add("IQAMA_TWICE", iqama);
    if (name && !byId) {
      const d = x.drivers.find((k) => [k.name, k.nameAr, ...k.names].some((n) => n && sameName(n, name)));
      // The same name and the same mobile, or the same name with nothing that tells them apart, is the same person.
      if (d && ((phone && d.phone === phone) || (!phone && !iqama))) add("HERE", d.name);
      else if (d) add("SAME_NAME", d.name);
      const p = phone && !(d && d.phone === phone) ? x.drivers.find((k) => k.phone === phone) : undefined;
      if (p) add("SAME_PHONE", p.name);
      const twin = others.find((o) => o.v.name && sameName(o.v.name, name));
      if (twin) add("NAME_TWICE", String(twin.rowNo));
    }
    const samePhone = phone ? others.find((o) => o.v.phone === phone) : undefined;
    if (samePhone) add("PHONE_TWICE", String(samePhone.rowNo));
    const theApp = app ? x.apps.find((a) => key(a).replace(/\W/g, "") === key(app).replace(/\W/g, "")) : undefined;
    if (courier && !theApp) add("COURIER_APP", app);
    if (courier && theApp) {
      // The ID is written on its owner: somebody already in the system, else the first kafala driver in the list.
      const all = sheet.rows.filter((o) => o.v.courier === courier && o.v.app === app);
      const owner = x.accounts.find((a) => a.app === theApp && a.id === courier)?.name ?? (firstOwner(all) === r ? undefined : firstOwner(all)?.v.name);
      if (owner) add("COURIER_SHARED", owner);
    }
    const c = company ? x.companies.find((k) => k.names.some((n) => key(n) === key(company))) : undefined;
    if (company && !c) add("COMPANY", company);
    if (!r.v.kind && !points.some((p) => p.code === "KIND")) add("NO_KIND");
    if (r.v.iqamaEnds && r.v.iqamaEnds < x.today) add("ENDED", undefined, "iqamaEnds");
    if (r.v.licenceEnds && r.v.licenceEnds < x.today) add("ENDED", undefined, "licenceEnds");
    const state = points.some((p) => p.code === "HERE") ? "here" as const : points.some((p) => STOPS.includes(p.code)) ? "stop" as const : points.some((p) => ASKS.includes(p.code)) ? "ask" as const : "good" as const;
    return { ...r, points, state, companyId: c?.id ?? null, app: theApp ?? null };
  });
}
export type CheckedRow = ReturnType<typeof checkDriverRows>[number];

/** The ready-made Excel: headings, one example on a second tab, lists to choose from, and text cells so no zero or digit is lost. */
export async function driverTemplate(x: { own: string[]; apps: string[]; companies: string[] }) {
  const wb = new ExcelJS.Workbook();
  const fields = IMPORT_FIELDS.filter((f) => f !== "company" || x.companies.length > 1);
  const heads = [...fields.map((f) => HEADINGS[f]), ...x.own];
  const fill = (argb: string): ExcelJS.Fill => ({ type: "pattern", pattern: "solid", fgColor: { argb } });
  const make = (title: string) => {
    const ws = wb.addWorksheet(title, { views: [{ state: "frozen", ySplit: 1, xSplit: 1 }] });
    ws.addRow(heads).eachCell((c, i) => { c.font = { bold: true, color: { argb: i === 1 ? "FFFFFFFF" : "FF14161A" } }; c.fill = fill(i === 1 ? "FF2440F0" : "FFE6EBFF"); });
    heads.forEach((h, i) => { const c = ws.getColumn(i + 1); c.width = Math.max(16, h.length + 4, i < 2 ? 28 : 0, fields[i] === "iban" || fields[i] === "courier" ? 28 : 0); c.numFmt = DATES.includes(fields[i]) ? "dd mmm yyyy" : "@"; });
    return ws;
  };
  const ws = make("Drivers");
  const pick = (f: ImportField, list: string[]) => { const i = fields.indexOf(f); const text = `"${list.map((a) => a.replace(/[",]/g, " ")).join(",")}"`; if (i >= 0 && list.length && text.length < 250) for (let r = 2; r <= 501; r++) ws.getCell(r, i + 1).dataValidation = { type: "list", allowBlank: true, formulae: [text] }; };
  pick("kind", ["Kafala", "Freelancer"]); pick("app", x.apps); pick("company", x.companies);
  const day = (s: string) => new Date(`${s}T00:00:00Z`);
  const sample = (v: Partial<Record<ImportField, ExcelJS.CellValue>>) => fields.map((f) => v[f] ?? null);
  const ex = make("Example");
  ex.addRow(sample({ name: "Sample Kafala Driver", kind: "Kafala", phone: "0500000001", iqama: "2000000001", iqamaEnds: day("2027-06-05"), licenceEnds: day("2028-01-20"), nationality: "Pakistan", born: day("1995-03-14"), city: "Riyadh", joined: day("2026-11-01"), courier: "1772000000000001", app: x.apps[0] ?? "" }));
  ex.addRow(sample({ name: "Sample Freelancer", kind: "Freelancer", phone: "0500000002", city: "Riyadh" }));
  return Buffer.from(await wb.xlsx.writeBuffer());
}
