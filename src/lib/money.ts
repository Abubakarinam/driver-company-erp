import { Prisma } from "@prisma/client";

export type Money = Prisma.Decimal;
export const D = (v: Prisma.Decimal.Value | null | undefined): Prisma.Decimal =>
  new Prisma.Decimal(v ?? 0);

/** Round half away from zero to 2 decimal places (halalas). */
export const round2 = (v: Prisma.Decimal.Value): Prisma.Decimal =>
  new Prisma.Decimal(v).toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);

export const sum = (values: Prisma.Decimal.Value[]): Prisma.Decimal =>
  values.reduce<Prisma.Decimal>((acc, v) => acc.plus(new Prisma.Decimal(v ?? 0)), new Prisma.Decimal(0));

export function formatSAR(v: Prisma.Decimal.Value | null | undefined, locale = "en"): string {
  const n = Number(new Prisma.Decimal(v ?? 0).toFixed(2));
  return new Intl.NumberFormat(locale === "ar" ? "ar-SA" : "en-SA", {
    style: "currency",
    currency: "SAR",
    minimumFractionDigits: 2,
  }).format(n);
}
