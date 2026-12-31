import "server-only";
import { Prisma } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { getCurrentUser, type CurrentUser } from "./auth";
import { UserError } from "./errors";
import { getI18n } from "./i18n";
import { readAmount } from "./money";
import { todayUTC } from "./dates";
import { fill, fmtPeriod, sar, type Locale } from "./format";
import type { Dict } from "@/i18n";
import type { Actor } from "./ledger";
import type { Right } from "./rights";

export type Result<T = unknown> = { ok: true; message?: string; data?: T } | { ok: false; error: string };

export interface Context {
  user: CurrentUser;
  actor: Actor;
  t: Dict;
  locale: Locale;
  /** An amount as words for a message: "SAR 1,250" */
  money: (v: Prisma.Decimal.Value) => string;
}

/**
 * Runs a change for a signed-in person who has the right to make it.
 * Mistakes come back as a sentence in the person's language; nothing half-done is saved.
 */
export async function run<T>(right: Right | null, fn: (c: Context) => Promise<{ message?: string; data?: T } | void>): Promise<Result<T>> {
  const { t, locale } = await getI18n();
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: t.errors.signedOut };
  if (right && !user.can(right)) return { ok: false, error: t.errors.denied };
  try {
    const r = await fn({
      user, t, locale,
      actor: { organizationId: user.organizationId, userId: user.id },
      money: (v) => sar(Number(v), locale),
    });
    revalidatePath("/", "layout");
    return { ok: true, ...(r ?? {}) };
  } catch (e) {
    if (e instanceof UserError) {
      const vars = { ...e.vars };
      if (typeof vars.period === "string") vars.period = fmtPeriod(vars.period, locale);
      return { ok: false, error: fill(t.errors[e.key], vars) };
    }
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") return { ok: false, error: t.errors.duplicate };
    console.error(e);
    return { ok: false, error: t.errors.generic };
  }
}

// ─── Reading forms ──────────────────────────────────────────────────────────

export const str = (fd: FormData, k: string) => {
  const v = fd.get(k);
  return typeof v === "string" ? v.trim() : "";
};
export const opt = (fd: FormData, k: string) => str(fd, k) || null;
export const flag = (fd: FormData, k: string) => ["on", "1", "true"].includes(str(fd, k));

const dayFrom = (v: string) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) throw new UserError("dateRequired");
  const d = new Date(`${v}T00:00:00.000Z`);
  if (Number.isNaN(d.getTime())) throw new UserError("dateRequired");
  return d;
};
export const day = (fd: FormData, k: string) => dayFrom(str(fd, k));
export const optDay = (fd: FormData, k: string) => (str(fd, k) ? dayFrom(str(fd, k)) : null);

/** The chosen day, with the time of now when the day is today. Used for "when was the car given". */
export function momentOf(fd: FormData, k: string): Date {
  const d = day(fd, k);
  if (d > todayUTC()) throw new UserError("dateInFuture");
  return d.getTime() === todayUTC().getTime() ? new Date() : new Date(d.getTime() + 9 * 3_600_000);
}

export function amount(fd: FormData, k = "amount") {
  const v = readAmount(str(fd, k));
  if (!v) throw new UserError("amount");
  return v;
}
export function optAmount(fd: FormData, k: string) {
  return str(fd, k) ? amount(fd, k) : null;
}
export function oneOf<T extends string>(fd: FormData, k: string, allowed: readonly T[], fallback?: T): T {
  const v = str(fd, k) as T;
  if (allowed.includes(v)) return v;
  if (fallback !== undefined) return fallback;
  throw new UserError("generic");
}
