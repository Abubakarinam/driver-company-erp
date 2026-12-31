import { Prisma } from "@prisma/client";

export type Money = Prisma.Decimal;
export const D = (v: Prisma.Decimal.Value | null | undefined): Prisma.Decimal => new Prisma.Decimal(v ?? 0);

/** Round half away from zero to 2 decimal places (halalas). */
export const round2 = (v: Prisma.Decimal.Value): Prisma.Decimal =>
  new Prisma.Decimal(v).toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);

export const sum = (values: (Prisma.Decimal.Value | null | undefined)[]): Prisma.Decimal =>
  values.reduce<Prisma.Decimal>((acc, v) => acc.plus(new Prisma.Decimal(v ?? 0)), new Prisma.Decimal(0));

/** Reads an amount typed by a person ("1,250.5"). Returns null when it is not a positive amount with at most 2 decimals. */
export function readAmount(text: string): Prisma.Decimal | null {
  const clean = text.replace(/[,\s]/g, "").replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d))).replace("٫", ".");
  if (!/^\d{1,10}(\.\d{1,2})?$/.test(clean)) return null;
  const v = new Prisma.Decimal(clean);
  return v.gt(0) ? v : null;
}
