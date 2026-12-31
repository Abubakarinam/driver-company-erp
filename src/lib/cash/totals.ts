import type { CashEntryKind, CashHandoverStatus } from "@prisma/client";
import { Prisma } from "@prisma/client";
import { D } from "../money";
import { NOTES } from "./notes";

export { NOTES };

/** Groups shown on the month's money bar. */
export type SpendGroup = "drivers" | "salaries" | "office" | "cars";

export const GROUP_OF: Partial<Record<CashEntryKind, SpendGroup>> = {
  DRIVER_BORROWED: "drivers",
  DRIVER_SALARY: "salaries",
  OFFICE: "office",
  VEHICLE: "cars",
};

export interface BoxInput {
  /** Cash that was still in the box when this month started. */
  opening: Prisma.Decimal.Value;
  handovers: { amount: Prisma.Decimal.Value; status: CashHandoverStatus }[];
  entries: { kind: CashEntryKind; amount: Prisma.Decimal.Value; undone?: boolean }[];
}

export interface BoxTotals {
  opening: Prisma.Decimal;
  /** Money given by managers and confirmed by the holder. */
  given: Prisma.Decimal;
  /** Given but not yet confirmed. It is not in the box. */
  waiting: Prisma.Decimal;
  /** Money drivers paid back into the box. */
  paidBack: Prisma.Decimal;
  /** Everything that went out on drivers, salaries, office and cars. */
  spent: Prisma.Decimal;
  /** Left-over money given back to the manager when the month was closed. */
  returned: Prisma.Decimal;
  /** Short (negative) or over (positive), found when the cash was counted. */
  difference: Prisma.Decimal;
  /** What must be in the box at the end of this month, or now if the month is still running. */
  left: Prisma.Decimal;
  groups: Record<SpendGroup, Prisma.Decimal>;
}

/** Given − spent = left. Undone entries and their reversals cancel out, so both are skipped. */
export function boxTotals(box: BoxInput): BoxTotals {
  const groups: Record<SpendGroup, Prisma.Decimal> = { drivers: D(0), salaries: D(0), office: D(0), cars: D(0) };
  let given = D(0);
  let waiting = D(0);
  let paidBack = D(0);
  let returned = D(0);
  let difference = D(0);
  for (const h of box.handovers) {
    if (h.status === "CONFIRMED") given = given.plus(h.amount);
    if (h.status === "PENDING") waiting = waiting.plus(h.amount);
  }
  for (const e of box.entries) {
    if (e.undone || e.kind === "REVERSAL") continue;
    const group = GROUP_OF[e.kind];
    if (group) groups[group] = groups[group].minus(e.amount);
    else if (e.kind === "DRIVER_REPAID") paidBack = paidBack.plus(e.amount);
    else if (e.kind === "RETURNED") returned = returned.minus(e.amount);
    else if (e.kind === "DIFFERENCE") difference = difference.plus(e.amount);
  }
  const opening = D(box.opening);
  const spent = groups.drivers.plus(groups.salaries).plus(groups.office).plus(groups.cars);
  const left = opening.plus(given).plus(paidBack).minus(spent).minus(returned).plus(difference);
  return { opening, given, waiting, paidBack, spent, returned, difference, left, groups };
}


export function countedTotal(notes: Record<string, number>): Prisma.Decimal {
  return NOTES.reduce((acc, n) => {
    const qty = notes[String(n)] ?? 0;
    if (!Number.isInteger(qty) || qty < 0 || qty > 100_000) throw new Error("Invalid count");
    return acc.plus(D(n).times(qty));
  }, D(0));
}
