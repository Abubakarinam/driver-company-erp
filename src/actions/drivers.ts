"use server";

import type { DriverStatus, NafathStatus, Prisma } from "@prisma/client";
import { audit } from "@/lib/audit";
import { flag, oneOf, opt, optDay, run, str, type Result } from "@/lib/actions";
import { normalisePhone } from "@/lib/auth";
import { todayUTC } from "@/lib/dates";
import { db } from "@/lib/db";
import { UserError } from "@/lib/errors";
import { fill } from "@/lib/format";
import { cleanIban } from "@/lib/iban";
import { saveUpload } from "@/lib/storage";

const STATUSES: DriverStatus[] = ["ONBOARDING", "ACTIVE", "ON_LEAVE", "SUSPENDED", "ABROAD", "EXITED"];
const NAFATH: NafathStatus[] = ["NOT_STARTED", "PENDING", "DONE", "CANCELLED"];

const latinDigits = (s: string) => s.replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)));

function phone(fd: FormData, k: string) {
  const v = str(fd, k);
  if (!v) return null;
  const p = normalisePhone(v);
  if (!/^\+\d{9,15}$/.test(p)) throw new UserError("phoneFormat");
  return p;
}

export async function saveDriverAction(fd: FormData): Promise<Result<{ id: string }>> {
  return run("drivers.edit", async (c) => {
    const organizationId = c.actor.organizationId;
    const id = opt(fd, "id");
    const before = id ? await db.driver.findFirst({ where: { id, company: { organizationId } } }) : null;
    if (id && !before) throw new UserError("driverNotFound");

    const fullNameEn = str(fd, "fullNameEn").replace(/\s+/g, " ") || str(fd, "fullNameAr").replace(/\s+/g, " ");
    if (!fullNameEn) throw new UserError("nameRequired");
    const company = await db.company.findFirst({ where: { id: str(fd, "companyId"), organizationId } });
    if (!company) throw new UserError("companyRequired");
    const iqamaNumber = latinDigits(str(fd, "iqamaNumber")).replace(/\s/g, "") || null;
    if (iqamaNumber) {
      if (!/^[12]\d{9}$/.test(iqamaNumber)) throw new UserError("iqamaFormat");
      const taken = await db.driver.findFirst({ where: { iqamaNumber, company: { organizationId }, NOT: { id: id ?? "" } } });
      if (taken) throw new UserError("iqamaTaken", { name: taken.fullNameEn });
    }
    const mobile = phone(fd, "phone");
    if (mobile && !flag(fd, "phoneOk") && mobile !== before?.phone) {
      const twin = await db.driver.findFirst({ where: { phone: mobile, status: { not: "EXITED" }, company: { organizationId }, NOT: { id: id ?? "" } } });
      if (twin) throw new UserError("phoneUsed", { name: twin.fullNameEn });
    }
    const supervisorId = opt(fd, "supervisorId");
    if (supervisorId && !(await db.user.count({ where: { id: supervisorId, organizationId } }))) throw new UserError("generic");
    // Fields the company added itself. A field that was switched off later keeps its old value.
    const extra: Record<string, string> = { ...((before?.extra ?? {}) as Record<string, string>) };
    for (const [k, v] of fd.entries()) if (k.startsWith("x:") && typeof v === "string") { if (v.trim()) extra[k.slice(2)] = v.trim().slice(0, 500); else delete extra[k.slice(2)]; }
    const iban = str(fd, "iban") ? cleanIban(str(fd, "iban")) : null;
    if (str(fd, "iban") && !iban) throw new UserError("ibanFormat");
    const photo = await saveUpload(organizationId, fd.get("photo"));

    const data = {
      companyId: company.id,
      fullNameEn,
      fullNameAr: opt(fd, "fullNameAr"),
      iqamaNumber,
      iqamaLast4: iqamaNumber?.slice(-4) ?? before?.iqamaLast4 ?? null,
      employeeCode: opt(fd, "employeeCode"),
      nationality: opt(fd, "nationality"),
      dateOfBirth: optDay(fd, "dateOfBirth"),
      gender: opt(fd, "gender"),
      occupationOnIqama: opt(fd, "occupationOnIqama"),
      passportNumber: opt(fd, "passportNumber")?.toUpperCase() ?? null,
      phone: mobile,
      kind: oneOf(fd, "kind", ["KAFALA", "FREELANCER"] as const, before?.kind ?? "KAFALA"),
      workArea: opt(fd, "workArea"),
      shift: opt(fd, "shift"),
      contractEnd: optDay(fd, "contractEnd"),
      payMethod: opt(fd, "payMethod"),
      referredBy: opt(fd, "referredBy"),
      supervisorId,
      languages: opt(fd, "languages"),
      bloodGroup: opt(fd, "bloodGroup"),
      uniformSize: opt(fd, "uniformSize"),
      extra: extra as Prisma.InputJsonValue,
      whatsapp: phone(fd, "whatsapp"),
      email: opt(fd, "email"),
      city: opt(fd, "city"),
      homeAddress: opt(fd, "homeAddress"),
      bankName: opt(fd, "bankName"),
      iban,
      nafathStatus: oneOf(fd, "nafathStatus", NAFATH, before?.nafathStatus ?? "NOT_STARTED"),
      joinDate: optDay(fd, "joinDate"),
      emergencyContactName: opt(fd, "emergencyContactName"),
      emergencyContactPhone: opt(fd, "emergencyContactPhone"),
      notes: opt(fd, "notes"),
      ...(photo ? { photoFileId: photo.id } : {}),
    };
    const saved = await db.$transaction(async (tx) => {
      const d = before
        ? await tx.driver.update({ where: { id: before.id }, data })
        : await tx.driver.create({ data: { ...data, status: oneOf(fd, "status", STATUSES, "ONBOARDING") } });
      if (!before) await tx.driverStatusChange.create({ data: { driverId: d.id, toStatus: d.status, changedBy: c.actor.userId } });
      await audit(tx, { ...c.actor, action: before ? "update" : "create", entity: "Driver", entityId: d.id, data: { name: d.fullNameEn } });
      return d;
    });
    return { message: before ? c.t.drivers.done.saved : fill(c.t.drivers.done.created, { name: saved.fullNameEn }), data: { id: saved.id } };
  });
}

export async function setDriverStatusAction(fd: FormData): Promise<Result> {
  return run("drivers.edit", async (c) => {
    const d = await db.driver.findFirst({
      where: { id: str(fd, "driverId"), company: { organizationId: c.actor.organizationId } },
      include: { vehicleAssignments: { where: { endDate: null }, include: { vehicle: { select: { plateNumber: true } } } } },
    });
    if (!d) throw new UserError("driverNotFound");
    const status = oneOf(fd, "status", STATUSES);
    const car = d.vehicleAssignments[0];
    if (status === "EXITED" && car) throw new UserError("leaverHasCar", { name: d.fullNameEn, plate: car.vehicle.plateNumber });
    if (status !== d.status) {
      await db.$transaction(async (tx) => {
        await tx.driver.update({ where: { id: d.id }, data: { status, statusNote: opt(fd, "note"), exitDate: status === "EXITED" ? todayUTC() : null } });
        await tx.driverStatusChange.create({ data: { driverId: d.id, fromStatus: d.status, toStatus: status, note: opt(fd, "note"), changedBy: c.actor.userId } });
        await audit(tx, { ...c.actor, action: "status", entity: "Driver", entityId: d.id, data: { name: d.fullNameEn, status } });
      });
    }
    return { message: fill(c.t.drivers.done.status, { name: d.fullNameEn, status: c.t.labels.status[status] }) };
  });
}

export async function markCheckedAction(driverId: string): Promise<Result> {
  return run("drivers.edit", async (c) => {
    const d = await db.driver.findFirst({ where: { id: String(driverId), company: { organizationId: c.actor.organizationId } } });
    if (!d) throw new UserError("driverNotFound");
    await db.driver.update({ where: { id: d.id }, data: { needsReview: false, reviewReason: null } });
    await audit(db, { ...c.actor, action: "checked", entity: "Driver", entityId: d.id, data: { name: d.fullNameEn } });
    return { message: c.t.drivers.done.checked };
  });
}

/** One courier ID is written on the driver who owns it. Who else works on it is kept beside it (AccountUse). */
export async function addAppAccountAction(fd: FormData): Promise<Result> {
  return run("drivers.edit", async (c) => {
    const organizationId = c.actor.organizationId;
    const d = await db.driver.findFirst({ where: { id: str(fd, "driverId"), company: { organizationId } } });
    if (!d) throw new UserError("driverNotFound");
    const platform = await db.platform.findFirst({ where: { id: str(fd, "platformId"), organizationId } });
    if (!platform) throw new UserError("generic");
    const externalId = latinDigits(str(fd, "externalId"));
    if (!externalId) throw new UserError("appIdRequired");
    const taken = await db.platformAccount.findUnique({ where: { platformId_externalId: { platformId: platform.id, externalId } }, include: { driver: { select: { fullNameEn: true } } } });
    if (taken) throw new UserError("appIdTaken", { name: taken.driver.fullNameEn });
    await db.platformAccount.create({ data: { companyId: d.companyId, platformId: platform.id, driverId: d.id, externalId, city: opt(fd, "city"), startDate: optDay(fd, "startDate") } });
    await audit(db, { ...c.actor, action: "create", entity: "AppAccount", entityId: d.id, data: { app: platform.name, name: d.fullNameEn } });
    return { message: c.t.drivers.done.app };
  });
}

export async function setAppAccountAction(fd: FormData): Promise<Result> {
  return run("drivers.edit", async (c) => {
    const a = await db.platformAccount.findFirst({
      where: { id: str(fd, "id"), company: { organizationId: c.actor.organizationId } },
      include: { platform: true, driver: { select: { id: true, fullNameEn: true } } },
    });
    if (!a) throw new UserError("generic");
    const active = flag(fd, "active");
    await db.platformAccount.update({ where: { id: a.id }, data: { status: active ? "ACTIVE" : "INACTIVE", endDate: active ? null : todayUTC() } });
    await audit(db, { ...c.actor, action: "status", entity: "AppAccount", entityId: a.driver.id, data: { app: a.platform.name, name: a.driver.fullNameEn } });
    return { message: c.t.drivers.done.app };
  });
}
