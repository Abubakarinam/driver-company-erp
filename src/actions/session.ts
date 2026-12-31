"use server";

import { redirect } from "next/navigation";
import { getCurrentUser, login, logout, startSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { fill } from "@/lib/format";
import { getI18n } from "@/lib/i18n";
import type { Result } from "@/lib/actions";

export async function loginAction(fd: FormData): Promise<Result> {
  const { t } = await getI18n();
  const r = await login(String(fd.get("identifier") ?? ""), String(fd.get("password") ?? ""));
  if (r.ok) return { ok: true };
  return { ok: false, error: r.reason === "locked" ? fill(t.errors.loginLocked, { n: r.minutes ?? 10 }) : r.reason === "blocked" ? t.errors.loginBlocked : t.errors.loginWrong };
}

/** One press sign-in to the sample company. Works only when the system was started with sample data. */
export async function demoLoginAction(userId: string): Promise<Result> {
  const { t } = await getI18n();
  if (process.env.DEMO_MODE !== "1") return { ok: false, error: t.errors.denied };
  const user = await db.user.findFirst({ where: { id: String(userId), active: true } });
  if (!user) return { ok: false, error: t.errors.loginWrong };
  await startSession(user);
  return { ok: true };
}

export async function signOutAction() {
  await logout();
  redirect("/login");
}

/** Keeps the chosen language on the account, so it is the same on every device. */
export async function rememberLanguage(locale: "en" | "ar") {
  const user = await getCurrentUser();
  if (user && user.locale !== locale) await db.user.update({ where: { id: user.id }, data: { locale: locale === "ar" ? "ar" : "en" } });
}
