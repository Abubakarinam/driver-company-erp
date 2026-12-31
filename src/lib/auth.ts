import "server-only";
import { createHash } from "node:crypto";
import bcrypt from "bcryptjs";
import { SignJWT, jwtVerify } from "jose";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { db } from "./db";
import { can, rightsOf, type Right } from "./rights";

const COOKIE = "erp_session";
const MAX_AGE_SECONDS = 60 * 60 * 24 * 7;
const MAX_TRIES = 6;
const LOCK_MINUTES = 10;

function secret(): Uint8Array {
  const s = process.env.SESSION_SECRET;
  if (!s || s.length < 32) throw new Error("SESSION_SECRET must be set to at least 32 characters");
  return new TextEncoder().encode(s);
}

export const hashPassword = (password: string) => bcrypt.hash(password, 12);
export const checkPassword = (password: string, hash: string) => bcrypt.compare(password, hash);

/** "050 123 4567", "+966501234567" and "00966501234567" are the same number. */
export function normalisePhone(v: string): string {
  const digits = v.replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d))).replace(/\D/g, "").replace(/^00/, "");
  if (/^05\d{8}$/.test(digits)) return `+966${digits.slice(1)}`;
  if (/^5\d{8}$/.test(digits)) return `+966${digits}`;
  return digits ? `+${digits}` : "";
}

/** Changes with the password, so a new password signs every other device out. */
const passwordMark = (hash: string) => createHash("sha256").update(hash).digest("base64url").slice(0, 16);

export async function startSession(user: { id: string; passwordHash: string }) {
  const token = await new SignJWT({ uid: user.id, pw: passwordMark(user.passwordHash) })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${MAX_AGE_SECONDS}s`)
    .sign(secret());
  // "secure" follows the address in use, so phones on the office Wi-Fi can sign in over plain http.
  const https = (await headers()).get("x-forwarded-proto")?.split(",")[0] === "https";
  (await cookies()).set(COOKIE, token, { httpOnly: true, sameSite: "lax", secure: https, path: "/", maxAge: MAX_AGE_SECONDS });
}

export type LoginResult = { ok: true } | { ok: false; reason: "wrong" | "locked" | "blocked"; minutes?: number };

/** Signs in with an email or a mobile number. Too many wrong passwords lock the account for a few minutes. */
export async function login(identifier: string, password: string): Promise<LoginResult> {
  const id = identifier.trim().toLowerCase();
  const phone = id.includes("@") ? "" : normalisePhone(id);
  const user = await db.user.findFirst({ where: phone ? { phone } : { email: id } });
  if (!user) {
    await bcrypt.hash(password, 10); // same time as a real check, so nobody can find out which accounts exist
    return { ok: false, reason: "wrong" };
  }
  if (user.lockedUntil && user.lockedUntil > new Date()) {
    return { ok: false, reason: "locked", minutes: Math.ceil((user.lockedUntil.getTime() - Date.now()) / 60_000) };
  }
  if (!(await checkPassword(password, user.passwordHash))) {
    const tries = user.failedLogins + 1;
    const lock = tries >= MAX_TRIES;
    await db.user.update({
      where: { id: user.id },
      data: { failedLogins: lock ? 0 : tries, lockedUntil: lock ? new Date(Date.now() + LOCK_MINUTES * 60_000) : null },
    });
    return lock ? { ok: false, reason: "locked", minutes: LOCK_MINUTES } : { ok: false, reason: "wrong" };
  }
  if (!user.active) return { ok: false, reason: "blocked" };
  await db.user.update({ where: { id: user.id }, data: { failedLogins: 0, lockedUntil: null, lastSeenAt: new Date() } });
  await startSession(user);
  (await cookies()).set("lang", user.locale === "ar" ? "ar" : "en", { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax" });
  return { ok: true };
}

export async function logout() {
  (await cookies()).delete(COOKIE);
}

/** The signed-in person, read once per request. */
export const getCurrentUser = cache(async () => {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  let claims: { uid?: unknown; pw?: unknown };
  try {
    claims = (await jwtVerify<{ uid?: unknown; pw?: unknown }>(token, secret())).payload;
  } catch {
    return null;
  }
  const user = await db.user.findUnique({ where: { id: String(claims.uid) }, include: { organization: true } });
  if (!user?.active || claims.pw !== passwordMark(user.passwordHash)) return null;
  // Written at most every five minutes, so opening pages stays cheap.
  if (!user.lastSeenAt || Date.now() - user.lastSeenAt.getTime() > 5 * 60_000) {
    await db.user.update({ where: { id: user.id }, data: { lastSeenAt: new Date() } });
  }
  return { ...user, can: (right: Right) => can(user, right), allRights: rightsOf(user) };
});

export type CurrentUser = NonNullable<Awaited<ReturnType<typeof getCurrentUser>>>;

/** Opens a page only for signed-in people, and only with the given right when one is named. */
export async function requireUser(right?: Right): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (right && !user.can(right)) redirect("/?denied=1");
  return user;
}
