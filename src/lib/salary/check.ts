/**
 * Decides which rows of a salary sheet still need a person. Pure functions: the same input always gives the same answer.
 * "must" points have to be put right. The others can be accepted by a person, whose name is kept with the row.
 */
import { Prisma } from "@prisma/client";
import { readDriverNumber } from "../driver-number";
import { sameName, type NoteCode, type RowNote } from "./read";

type Dec = Prisma.Decimal;
const D = (v: Prisma.Decimal.Value) => new Prisma.Decimal(v);

export type PointCode =
  | NoteCode | "NUMBER_SHAPE" | "NUMBER_DIGIT" | "NUMBER_UNKNOWN" | "NO_DRIVER" | "NAME_DIFFERENT" | "LEFT" | "TWICE" | "ZERO" | "NEGATIVE" | "BIG" | "SMALL" | "OTHER_SHEET";
export interface Point { code: PointCode; must: boolean; accepted: boolean; a?: string; b?: string }

export interface CheckDriver { id: string; number: number; name: string; nameAr: string | null; sheetNames: string[]; left: boolean; lastNet: Dec | null; otherSheet: string | null }
export interface CheckRow {
  id: string; rowNo: number; numberText: string | null; name: string | null; name2: string | null; courierId: string | null; net: Dec | null; notes: RowNote[];
  driverId: string | null; skip: boolean; accepted: { code: string }[];
}

/** These cannot be waved through: the row has no person or no amount. */
const MUST: PointCode[] = ["NO_DRIVER", "NUMBER_SHAPE", "NUMBER_DIGIT", "NUMBER_UNKNOWN", "NET_MISSING", "NET_UNREADABLE", "ADVANCE_UNREADABLE", "NUMBER_IS_DATE"];
/** Good to know, but never a reason to stop. */
export const ONLY_INFO: PointCode[] = ["ID_ROUNDED", "NO_NAME"];

export function median(list: Dec[]): Dec | null {
  if (!list.length) return null;
  const s = [...list].sort((a, b) => a.comparedTo(b));
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : s[m - 1].plus(s[m]).div(2);
}

export function knownName(d: Pick<CheckDriver, "name" | "nameAr" | "sheetNames">, name: string | null) {
  return Boolean(name) && [d.name, d.nameAr, ...d.sheetNames].some((n) => n && sameName(n, name!));
}

export function checkRows(rows: CheckRow[], drivers: Map<string, CheckDriver>, known: Set<number>): Map<string, Point[]> {
  const live = rows.filter((r) => !r.skip);
  const mid = median(live.flatMap((r) => (r.net?.gt(0) ? [r.net] : [])));
  const count = new Map<string, number>();
  for (const r of live) if (r.driverId) count.set(r.driverId, (count.get(r.driverId) ?? 0) + 1);
  const out = new Map<string, Point[]>();
  for (const r of rows) {
    if (r.skip) { out.set(r.id, []); continue; }
    const list: Point[] = [];
    const add = (code: PointCode, a?: string, b?: string) => list.push({ code, must: MUST.includes(code), accepted: r.accepted.some((x) => x.code === code), a, b });
    const d = r.driverId ? drivers.get(r.driverId) : null;
    if (!d) {
      const n = readDriverNumber(r.numberText);
      if (r.notes.some((x) => x.code === "NUMBER_IS_DATE")) add("NUMBER_IS_DATE");
      else if (n.ok) add(known.has(n.number) ? "NO_DRIVER" : "NUMBER_UNKNOWN", r.numberText!);
      else add(n.why === "empty" ? "NO_DRIVER" : n.why === "digit" ? "NUMBER_DIGIT" : "NUMBER_SHAPE", r.numberText ?? undefined);
    } else {
      if (r.name && !knownName(d, r.name)) add("NAME_DIFFERENT", r.name, d.name);
      if (d.left) add("LEFT", d.name);
      if ((count.get(d.id) ?? 0) > 1) add("TWICE", String(count.get(d.id)));
      if (d.otherSheet) add("OTHER_SHEET", d.otherSheet);
    }
    for (const n of r.notes) if (n.code !== "NUMBER_IS_DATE") add(n.code, n.a, n.b);
    if (r.net) {
      if (r.net.isZero()) add("ZERO");
      else if (r.net.lt(0)) add("NEGATIVE", r.net.abs().toFixed(2));
      else {
        // One zero too many or too few: compared with this driver's last salary, or with the middle of this sheet.
        const last = d?.lastNet?.gt(0) ? d.lastNet : null;
        const base = last ?? mid;
        if (base && r.net.gte(base.times(last ? 2.5 : 3)) && r.net.minus(base).gte(1000)) add("BIG", base.toFixed(2), last ? "last" : "mid");
        else if (base && r.net.lte(base.div(last ? 4 : 6)) && base.minus(r.net).gte(300)) add("SMALL", base.toFixed(2), last ? "last" : "mid");
      }
    }
    out.set(r.id, list);
  }
  return out;
}

export const isOpen = (p: Point) => !p.accepted && !ONLY_INFO.includes(p.code);

// ─── What is owed and what is taken ─────────────────────────────────────────

export interface OwedLoan { loanId: string; left: Dec; monthly: Dec | null }
export interface Owed { current: Dec; loans: OwedLoan[] }
export interface Part { loanId: string | null; amount: string }

export const owedTotal = (o: Owed) => o.loans.reduce((a, l) => a.plus(l.left), o.current);

/** Spreads an amount over what is owed: first what was borrowed or charged without a plan, then the loans, oldest first. */
export function split(amount: Dec, owed: Owed): Part[] {
  let rest = D(amount);
  const parts: Part[] = [];
  for (const x of [{ loanId: null as string | null, left: owed.current }, ...owed.loans]) {
    const v = Prisma.Decimal.min(rest, x.left);
    if (v.gt(0)) { parts.push({ loanId: x.loanId, amount: v.toFixed(2) }); rest = rest.minus(v); }
  }
  return parts;
}

export type DecisionProblem = "tooMuchForSalary" | "tooMuchForDebt" | "partsDiffer";

/** Checks a chosen amount against the salary and against what is owed now. */
export function checkDecision(net: Dec, already: Dec, take: Dec, parts: Part[], owed: Owed): DecisionProblem | null {
  if (take.lt(0) || already.lt(0)) return "partsDiffer";
  if (take.gt(Prisma.Decimal.max(net, 0))) return "tooMuchForSalary";
  const left = new Map<string | null, Dec>([[null, owed.current], ...owed.loans.map((l): [string, Dec] => [l.loanId, l.left])]);
  let sum = D(0);
  for (const p of parts) {
    const v = D(p.amount);
    if (v.lte(0) || v.gt(left.get(p.loanId) ?? D(0))) return "tooMuchForDebt";
    left.set(p.loanId, left.get(p.loanId)!.minus(v));
    sum = sum.plus(v);
  }
  if (already.plus(take).gt(owedTotal(owed))) return "tooMuchForDebt";
  return sum.equals(already.plus(take)) ? null : "partsDiffer";
}

/** What is paid out, and what is owed afterwards. A salary below zero pays nothing and is added to what is owed. */
export function outcome(net: Dec, already: Dec, take: Dec, owedBefore: Dec) {
  const pay = Prisma.Decimal.max(net, 0).minus(take);
  const owedAfter = owedBefore.minus(already).minus(take).plus(net.lt(0) ? net.abs() : 0);
  return { pay, owedAfter };
}
