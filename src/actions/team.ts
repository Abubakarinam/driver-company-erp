"use server";

import type { User } from "@prisma/client";
import { NO_EMAIL } from "@/lib/ago";
import { audit } from "@/lib/audit";
import { flag, oneOf, opt, run, str, type Context, type Result } from "@/lib/actions";
import { hashPassword, normalisePhone } from "@/lib/auth";
import { cashInHand } from "@/lib/cash";
import { db } from "@/lib/db";
import { UserError } from "@/lib/errors";
import { fill } from "@/lib/format";
import { RIGHTS, rightsOf, ROLES, type Right, type Role } from "@/lib/rights";
import { saveUpload } from "@/lib/storage";

async function accountOf(c: Context, id: string): Promise<User> {
  const u = await db.user.findFirst({ where: { id, organizationId: c.actor.organizationId } });
  if (!u) throw new UserError("generic");
  if (u.role === "OWNER" && c.user.role !== "OWNER") throw new UserError("ownerOnly");
  return u;
}

/** A company always keeps one owner who can sign in. */
async function keepsAnOwner(c: Context, without: string) {
  if (!(await db.user.count({ where: { organizationId: c.actor.organizationId, role: "OWNER", active: true, NOT: { id: without } } }))) throw new UserError("lastOwner");
}

/** Cash must not stay with somebody who can no longer account for it. */
async function holdsNothing(u: { id: string; name: string }) {
  const left = await cashInHand(u.id);
  if (!left.isZero()) throw new UserError("holderHasCash", { name: u.name, left: left.toFixed(2) });
}

const goodPassword = (v: string) => {
  if (v.length < 8) throw new UserError("passwordShort");
  return v;
};

export async function saveAccountAction(fd: FormData): Promise<Result<{ id: string }>> {
  return run("team.manage", async (c) => {
    const id = opt(fd, "id");
    const before = id ? await accountOf(c, id) : null;
    const name = str(fd, "name").replace(/\s+/g, " ");
    if (!name) throw new UserError("nameRequired");
    const phone = str(fd, "phone") ? normalisePhone(str(fd, "phone")) : null;
    if (phone && !/^\+\d{9,15}$/.test(phone)) throw new UserError("phoneFormat");
    const typed = str(fd, "email").toLowerCase();
    if (typed && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(typed)) throw new UserError("emailFormat");
    if (!typed && !phone) throw new UserError("contactRequired");
    const email = typed || `${phone!.slice(1)}${NO_EMAIL}`;
    if (await db.user.findFirst({ where: { email, NOT: { id: id ?? "" } } })) throw new UserError(typed ? "emailTaken" : "phoneTaken");
    if (phone && (await db.user.findFirst({ where: { phone, NOT: { id: id ?? "" } } }))) throw new UserError("phoneTaken");

    const role = oneOf(fd, "role", before?.role === "ADMIN" ? (["ADMIN", ...ROLES] as const) : ROLES) as Role;
    if (role === "OWNER" && c.user.role !== "OWNER") throw new UserError("ownerOnly");
    const customRights = role !== "OWNER" && flag(fd, "customRights");
    const rights = customRights ? RIGHTS.filter((r) => fd.getAll("rights").includes(r)) : [];
    const next = rightsOf({ role, rights, customRights });
    const had = before ? rightsOf(before) : [];
    // A manager can hand on what a manager may do, and can choose who keeps the petty cash. More than that only an owner gives.
    const mayGive = (r: Right) => c.user.role === "OWNER" || c.user.can(r) || r === "cash.hold" || had.includes(r);
    if (!next.every(mayGive)) throw new UserError("rightsTooHigh");
    if (before?.role === "OWNER" && role !== "OWNER") await keepsAnOwner(c, before.id);
    if (before && had.includes("cash.hold") && !next.includes("cash.hold")) await holdsNothing(before);

    const photo = await saveUpload(c.actor.organizationId, fd.get("photo"));
    const data = { name, email, phone, role, customRights, rights, locale: str(fd, "locale") === "ar" ? "ar" : "en", ...(photo ? { photoFileId: photo.id } : {}) };
    const passwordHash = before ? null : await hashPassword(goodPassword(str(fd, "password")));
    const saved = await db.$transaction(async (tx) => {
      const u = before
        ? await tx.user.update({ where: { id: before.id }, data })
        : await tx.user.create({ data: { ...data, organizationId: c.actor.organizationId, passwordHash: passwordHash! } });
      await audit(tx, { ...c.actor, action: before ? "update" : "create", entity: "User", entityId: u.id, data: { name: u.name, role: u.role } });
      return u;
    });
    return { message: before ? c.t.team.done.saved : fill(c.t.team.done.created, { name }), data: { id: saved.id } };
  });
}

/** A new password also signs the person out everywhere. */
export async function setPasswordAction(fd: FormData): Promise<Result> {
  return run("team.manage", async (c) => {
    const u = await accountOf(c, str(fd, "id"));
    const passwordHash = await hashPassword(goodPassword(str(fd, "password")));
    await db.user.update({ where: { id: u.id }, data: { passwordHash, failedLogins: 0, lockedUntil: null } });
    await audit(db, { ...c.actor, action: "password", entity: "User", entityId: u.id, data: { name: u.name } });
    return { message: fill(c.t.team.done.password, { name: u.name }) };
  });
}

export async function setAccountActiveAction(fd: FormData): Promise<Result> {
  return run("team.manage", async (c) => {
    const u = await accountOf(c, str(fd, "id"));
    const active = flag(fd, "active");
    if (!active) {
      if (u.id === c.user.id) throw new UserError("notYourself");
      if (u.role === "OWNER") await keepsAnOwner(c, u.id);
      await holdsNothing(u);
    }
    await db.user.update({ where: { id: u.id }, data: { active, failedLogins: 0, lockedUntil: null } });
    await audit(db, { ...c.actor, action: active ? "unblock" : "block", entity: "User", entityId: u.id, data: { name: u.name } });
    return { message: fill(active ? c.t.team.done.unblocked : c.t.team.done.blocked, { name: u.name }) };
  });
}
