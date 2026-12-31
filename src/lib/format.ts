/** Display helpers that are safe in the browser. Amounts and dates use 0–9 digits in both languages. */
import { TIME_ZONE } from "./dates";

export type Locale = "en" | "ar";
export type Plural = { one: string; two?: string; few?: string; many?: string; other: string };

const TAG: Record<Locale, string> = { en: "en-GB", ar: "ar-SA-u-ca-gregory-nu-latn" };

const money = new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const whole = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });

/** 7420.5 → "7,420.50" */
export const fmtMoney = (v: number) => money.format(v);
/** 7420 → "7,420", 7420.5 → "7,420.50" */
export const fmtShortMoney = (v: number) => (Number.isInteger(v) ? whole.format(v) : money.format(v));
export const fmtNumber = (v: number) => whole.format(v);

const asDate = (d: Date | string) => (typeof d === "string" ? new Date(d.length === 10 ? `${d}T00:00:00.000Z` : d) : d);

/** A calendar day stored as UTC midnight: "31 Dec 2026" */
export function fmtDate(d: Date | string | null | undefined, locale: Locale, style: "short" | "medium" | "long" = "medium"): string {
  if (!d) return "—";
  const options: Intl.DateTimeFormatOptions =
    style === "short" ? { day: "numeric", month: "short" }
    : style === "long" ? { weekday: "long", day: "numeric", month: "long", year: "numeric" }
    : { day: "numeric", month: "short", year: "numeric" };
  return new Intl.DateTimeFormat(TAG[locale], { ...options, timeZone: "UTC" }).format(asDate(d));
}

/** "Wed" */
export const fmtWeekday = (d: Date | string, locale: Locale) => new Intl.DateTimeFormat(TAG[locale], { weekday: locale === "ar" ? "long" : "short", timeZone: "UTC" }).format(asDate(d));

/** A moment, on the Riyadh clock: "31 Dec, 14:05" */
export function fmtMoment(d: Date | string, locale: Locale, withYear = false): string {
  return new Intl.DateTimeFormat(TAG[locale], {
    day: "numeric", month: "short", ...(withYear ? { year: "numeric" } : {}), hour: "2-digit", minute: "2-digit", hour12: false, timeZone: TIME_ZONE,
  }).format(asDate(d));
}

/** The Hijri date printed on iqamas: "22 Rajab 1448 AH" */
export function fmtHijri(d: Date | string, locale: Locale): string {
  return new Intl.DateTimeFormat(locale === "ar" ? "ar-SA-u-ca-islamic-umalqura-nu-latn" : "en-GB-u-ca-islamic-umalqura", {
    day: "numeric", month: "long", year: "numeric", timeZone: "UTC",
  }).format(asDate(d));
}

/** "2026-12" → "December 2026" */
export function fmtPeriod(period: string, locale: Locale, withYear = true): string {
  return new Intl.DateTimeFormat(TAG[locale], { month: "long", ...(withYear ? { year: "numeric" } : {}), timeZone: "UTC" }).format(new Date(`${period}-01T00:00:00.000Z`));
}

/** Keeps a plate or another Latin code in its own order inside an Arabic sentence. */
export const ltr = (s: string) => `\u2066${s}\u2069`;

/** Puts values into a sentence: fill("{n} left", { n: 3 }) */
export function fill(text: string, vars: Record<string, string | number> = {}): string {
  return text.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? (k === "plate" && vars[k] ? ltr(String(vars[k])) : String(vars[k])) : m));
}

/** Picks the right form for a number. Arabic has separate forms for 1, 2, 3–10 and 11 and up. */
export function plural(forms: Plural, n: number, locale: Locale, vars: Record<string, string | number> = {}): string {
  const rule = new Intl.PluralRules(locale).select(n) as keyof Plural;
  return fill(forms[rule] ?? forms.other, { n: fmtNumber(n), ...vars });
}

/** "+966520001100" → "052 000 1100". Numbers of other countries keep their code. */
export function fmtPhone(p: string): string {
  const m = p.match(/^\+966(5\d)(\d{3})(\d{4})$/);
  return m ? `0${m[1]} ${m[2]} ${m[3]}` : p.replace(/^(\+\d{2})(\d{3})(\d+)$/, "$1 $2 $3");
}

export const initials = (name: string) =>
  name.trim().split(/\s+/).filter(Boolean).slice(0, 2).map((w) => [...w][0]).join("").toUpperCase();

export const firstName = (name: string) => name.trim().split(/\s+/)[0] ?? name;

/** Reads an amount while it is being typed ("1,250.5", "٥٠"). Returns null when it is not an amount yet. */
export function parseAmount(text: string): number | null {
  const clean = text.replace(/[,\s]/g, "").replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d))).replace("٫", ".");
  if (!/^\d{1,10}(\.\d{1,2})?$/.test(clean)) return null;
  const v = Number(clean);
  return v > 0 ? v : null;
}

/** "SAR 1,250" for places that hold plain text only: messages, labels for screen readers, button captions. */
export const sar = (v: number, locale: Locale) => (locale === "ar" ? `${fmtShortMoney(v)}\u00a0ريال` : `SAR\u00a0${fmtShortMoney(v)}`);

/** Makes text easy to compare: small letters, one form for each Arabic letter, 0–9 digits. */
export const norm = (s: string) =>
  s.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f\u064b-\u065f\u0670\u0640]/g, "").replace(/[أإآٱ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه")
    .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)));

/** True when every typed word is somewhere in the text. "ali 2612" finds Ali who drives 2612. */
export const matches = (haystack: string, query: string) => {
  const h = norm(haystack);
  return norm(query).split(/\s+/).filter(Boolean).every((w) => h.includes(w));
};
