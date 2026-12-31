/**
 * The Driver Number: the only thing that decides whose salary a row is.
 *
 * People see it as D1047-3. The digit after the dash is worked out from the others (Damm's method), so one wrong
 * digit, or two digits typed the wrong way round, never points at another driver: it simply does not fit.
 * The letter in front is there for Excel, which would turn "1950-3" into a date.
 */
const DAMM = [
  [0, 3, 1, 7, 5, 9, 8, 6, 4, 2], [7, 0, 9, 2, 1, 5, 4, 8, 6, 3], [4, 2, 0, 6, 8, 7, 1, 3, 5, 9], [1, 7, 5, 0, 9, 8, 3, 4, 2, 6], [6, 1, 2, 3, 0, 4, 5, 9, 7, 8],
  [3, 6, 7, 4, 2, 0, 9, 5, 8, 1], [5, 8, 6, 9, 7, 2, 0, 1, 3, 4], [8, 9, 4, 5, 3, 6, 2, 0, 1, 7], [9, 4, 3, 8, 6, 1, 7, 2, 0, 5], [2, 5, 8, 1, 4, 3, 6, 7, 9, 0],
];

export const checkDigit = (digits: string) => [...digits].reduce((a, d) => DAMM[a][Number(d)], 0);

/** 1047 → "D1047-3" */
export const driverNumber = (n: number) => `D${n}-${checkDigit(String(n))}`;

export type ReadNumber = { ok: true; number: number } | { ok: false; why: "empty" | "shape" | "digit" };

/** Reads what a person typed: "D1047-3", "d1047 3", "1047-3" or "10473". A number without its last digit is not accepted. */
export function readDriverNumber(text: string | null | undefined): ReadNumber {
  const s = (text ?? "").replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d))).replace(/[\s\u200e\u200f\u2066-\u2069]/g, "").replace(/[‐-―−]/g, "-").toUpperCase();
  if (!s) return { ok: false, why: "empty" };
  const m = s.match(/^D?-?([1-9]\d{3,8})-?(\d)$/);
  if (!m) return { ok: false, why: "shape" };
  return checkDigit(m[1]) === Number(m[2]) ? { ok: true, number: Number(m[1]) } : { ok: false, why: "digit" };
}
