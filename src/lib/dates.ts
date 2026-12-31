/** The companies work in Saudi Arabia, so "today" is the date in Riyadh wherever the server or the browser is. */
export const TIME_ZONE = "Asia/Riyadh";

/** Dates are stored as UTC midnight for @db.Date columns. */
export function toDateOnly(input: string | Date): Date {
  const d = typeof input === "string" ? new Date(input) : input;
  if (Number.isNaN(d.getTime())) throw new Error("Invalid date");
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
}

/** "2026-12-31" for a moment, as the calendar in Riyadh shows it. */
export function dayInRiyadh(at: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: TIME_ZONE, year: "numeric", month: "2-digit", day: "2-digit" }).format(at);
}

export function todayUTC(): Date {
  return new Date(`${dayInRiyadh()}T00:00:00.000Z`);
}

export const isoDay = (d: Date) => d.toISOString().slice(0, 10);

/** "2026-12" */
export const currentPeriod = () => dayInRiyadh().slice(0, 7);

export function daysBetween(a: Date, b: Date): number {
  return Math.round((toDateOnly(b).getTime() - toDateOnly(a).getTime()) / 86_400_000);
}

/** "2026-10" → first and last day of that month (UTC). */
export function periodRange(period: string): { start: Date; end: Date } {
  const [y, m] = period.split("-").map(Number);
  if (!y || !m || m < 1 || m > 12) throw new Error(`Invalid period: ${period}`);
  return { start: new Date(Date.UTC(y, m - 1, 1)), end: new Date(Date.UTC(y, m, 0)) };
}

export function addMonths(period: string, n: number): string {
  const [y, m] = period.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 7);
}

export function isValidPeriod(period: string): boolean {
  return /^\d{4}-(0[1-9]|1[0-2])$/.test(period);
}
