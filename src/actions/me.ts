"use server";

import { audit } from "@/lib/audit";
import { opt, run, str, type Result } from "@/lib/actions";
import { checkPassword, hashPassword, normalisePhone, startSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { UserError } from "@/lib/errors";
import { saveUpload } from "@/lib/storage";

/** Everybody can change their own name, mobile and photo. */
export async function saveMeAction(fd: FormData): Promise<Result> {
  return run(null, async (c) => {
    const name = str(fd, "name").replace(/\s+/g, " ");
    if (!name) throw new UserError("nameRequired");
    const phone = opt(fd, "phone") ? normalisePhone(str(fd, "phone")) : null;
    if (phone && !/^\+\d{9,15}$/.test(phone)) throw new UserError("phoneFormat");
    if (phone && (await db.user.findFirst({ where: { phone, NOT: { id: c.user.id } } }))) throw new UserError("phoneTaken");
    const photo = await saveUpload(c.actor.organizationId, fd.get("photo"));
    await db.user.update({ where: { id: c.user.id }, data: { name, phone, ...(photo ? { photoFileId: photo.id } : {}) } });
    return { message: c.t.me.done.saved };
  });
}

/** Other devices are signed out; this one stays signed in. */
export async function changePasswordAction(fd: FormData): Promise<Result> {
  return run(null, async (c) => {
    if (!(await checkPassword(str(fd, "present"), c.user.passwordHash))) throw new UserError("passwordWrong");
    const next = str(fd, "password");
    if (next.length < 8) throw new UserError("passwordShort");
    const user = await db.user.update({ where: { id: c.user.id }, data: { passwordHash: await hashPassword(next) } });
    await audit(db, { ...c.actor, action: "password", entity: "User", entityId: user.id, data: { name: user.name } });
    await startSession(user);
    return { message: c.t.me.done.password };
  });
}
