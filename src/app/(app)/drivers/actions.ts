"use server";

import { Prisma, type DocumentType, type DriverStatus, type LoanType, type NafathStatus, type PaymentMethod, type TransactionType } from "@prisma/client";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";
import { MONEY_ROLES, OPS_ROLES } from "@/lib/auth";
import { actorFor, attempt, opt, optDate, str } from "@/lib/actions";
import { giveLoan, recordCharge, recordSalaryPayment, repayLoan, reverseTransaction } from "@/lib/ledger";
import { storeFile } from "@/lib/storage";
import { toDateOnly } from "@/lib/dates";

function driverFields(fd: FormData) {
  return {
    fullNameEn: str(fd, "fullNameEn"),
    fullNameAr: opt(fd, "fullNameAr"),
    iqamaNumber: opt(fd, "iqamaNumber"),
    nationality: opt(fd, "nationality"),
    dateOfBirth: optDate(fd, "dateOfBirth"),
    phone: opt(fd, "phone"),
    whatsapp: opt(fd, "whatsapp"),
    email: opt(fd, "email"),
    city: opt(fd, "city"),
    occupationOnIqama: opt(fd, "occupationOnIqama"),
    passportNumber: opt(fd, "passportNumber"),
    bankName: opt(fd, "bankName"),
    iban: opt(fd, "iban")?.replace(/\s+/g, "").toUpperCase() ?? null,
    joinDate: optDate(fd, "joinDate"),
    exitDate: optDate(fd, "exitDate"),
    nafathStatus: (str(fd, "nafathStatus") || "NOT_STARTED") as NafathStatus,
    emergencyContactName: opt(fd, "emergencyContactName"),
    emergencyContactPhone: opt(fd, "emergencyContactPhone"),
    homeAddress: opt(fd, "homeAddress"),
    employeeCode: opt(fd, "employeeCode"),
    notes: opt(fd, "notes"),
  };
}

function validate(f: ReturnType<typeof driverFields>) {
  if (!f.fullNameEn) throw new Error("Name is required");
  if (f.iqamaNumber && !/^[12]\d{9}$/.test(f.iqamaNumber)) throw new Error("Iqama or ID number must be 10 digits starting with 1 or 2");
  if (f.iban && !/^SA\d{22}$/.test(f.iban)) throw new Error("A Saudi IBAN is SA followed by 22 digits");
}

export async function createDriver(fd: FormData) {
  const { actor } = await actorFor(OPS_ROLES);
  const f = driverFields(fd);
  let id = "";
  try {
    validate(f);
    const company = await db.company.findFirst({ where: { id: str(fd, "companyId"), organizationId: actor.organizationId } });
    if (!company) throw new Error("Choose a company");
    const d = await db.driver.create({
      data: { ...f, companyId: company.id, iqamaLast4: f.iqamaNumber?.slice(-4) ?? null, status: (str(fd, "status") || "ONBOARDING") as DriverStatus },
    });
    await audit(db, { ...actor, action: "create", entity: "Driver", entityId: d.id });
    id = d.id;
  } catch (e) {
    const msg = e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002"
      ? "A driver with this iqama number already exists in this company"
      : e instanceof Error ? e.message : "Something went wrong";
    redirect(`/drivers/new?error=${encodeURIComponent(msg)}`);
  }
  redirect(`/drivers/${id}?ok=${encodeURIComponent("Driver created")}`);
}

export async function updateDriver(fd: FormData) {
  const { actor } = await actorFor(OPS_ROLES);
  const id = str(fd, "id");
  await attempt(`/drivers/${id}?tab=overview`, async () => {
    const f = driverFields(fd);
    validate(f);
    const before = await db.driver.findFirst({ where: { id, company: { organizationId: actor.organizationId } } });
    if (!before) throw new Error("Driver not found");
    const status = (str(fd, "status") || before.status) as DriverStatus;
    await db.$transaction(async (tx) => {
      await tx.driver.update({
        where: { id },
        data: { ...f, status, iqamaLast4: f.iqamaNumber?.slice(-4) ?? before.iqamaLast4, needsReview: fd.get("needsReview") === "on", reviewReason: opt(fd, "reviewReason") },
      });
      if (status !== before.status) {
        await tx.driverStatusChange.create({ data: { driverId: id, fromStatus: before.status, toStatus: status, note: opt(fd, "statusNote"), changedBy: actor.userId } });
      }
      await audit(tx, { ...actor, action: "update", entity: "Driver", entityId: id });
    });
  }, "Saved");
}

export async function addDocument(fd: FormData) {
  const { actor } = await actorFor(OPS_ROLES);
  const driverId = str(fd, "driverId");
  await attempt(`/drivers/${driverId}?tab=documents`, async () => {
    const driver = await db.driver.findFirst({ where: { id: driverId, company: { organizationId: actor.organizationId } } });
    if (!driver) throw new Error("Driver not found");
    const upload = fd.get("file");
    let fileId: string | null = null;
    if (upload instanceof File && upload.size > 0) {
      if (upload.size > 15 * 1024 * 1024) throw new Error("File is larger than 15 MB");
      const asset = await storeFile(actor.organizationId, upload.name, Buffer.from(await upload.arrayBuffer()));
      fileId = asset.id;
    }
    const doc = await db.driverDocument.create({
      data: {
        driverId, type: str(fd, "type") as DocumentType, number: opt(fd, "number"),
        issueDate: optDate(fd, "issueDate"), expiryDate: optDate(fd, "expiryDate"), fileId, notes: opt(fd, "notes"),
        verified: fd.get("verified") === "on",
      },
    });
    if (doc.type === "PHOTO" && fileId) await db.driver.update({ where: { id: driverId }, data: { photoFileId: fileId } });
    await audit(db, { ...actor, action: "create", entity: "DriverDocument", entityId: doc.id });
  }, "Document added");
}

export async function updateDocument(fd: FormData) {
  const { actor } = await actorFor(OPS_ROLES);
  const id = str(fd, "id");
  const back = str(fd, "back") || "/documents";
  await attempt(back, async () => {
    const doc = await db.driverDocument.findFirst({ where: { id, driver: { company: { organizationId: actor.organizationId } } } });
    if (!doc) throw new Error("Document not found");
    await db.driverDocument.update({
      where: { id },
      data: {
        type: str(fd, "type") as DocumentType, number: opt(fd, "number"),
        issueDate: optDate(fd, "issueDate"), expiryDate: optDate(fd, "expiryDate"),
        verified: fd.get("verified") === "on", notes: opt(fd, "notes"),
      },
    });
    await audit(db, { ...actor, action: "update", entity: "DriverDocument", entityId: id });
  }, "Saved");
}

export async function linkPlatformAccount(fd: FormData) {
  const { actor } = await actorFor(OPS_ROLES);
  const driverId = str(fd, "driverId");
  await attempt(`/drivers/${driverId}?tab=apps`, async () => {
    const driver = await db.driver.findFirst({ where: { id: driverId, company: { organizationId: actor.organizationId } } });
    if (!driver) throw new Error("Driver not found");
    const platform = await db.platform.findFirst({ where: { id: str(fd, "platformId"), organizationId: actor.organizationId } });
    if (!platform) throw new Error("Choose an app");
    const externalId = str(fd, "externalId");
    if (!externalId) throw new Error("App ID is required");
    const taken = await db.platformAccount.findUnique({ where: { platformId_externalId: { platformId: platform.id, externalId } } });
    if (taken) throw new Error("This app ID is already linked to a driver. One app account can belong to one driver only.");
    const acc = await db.platformAccount.create({
      data: { companyId: driver.companyId, platformId: platform.id, driverId, externalId, city: opt(fd, "city"), vehicleType: opt(fd, "vehicleType"), startDate: optDate(fd, "startDate") },
    });
    await audit(db, { ...actor, action: "create", entity: "PlatformAccount", entityId: acc.id });
  }, "App account linked");
}

export async function recordPaymentAction(fd: FormData) {
  const { actor } = await actorFor(MONEY_ROLES);
  const driverId = str(fd, "driverId");
  await attempt(`/drivers/${driverId}?tab=money`, () =>
    recordSalaryPayment(actor, {
      driverId, amount: str(fd, "amount"), date: str(fd, "date"), method: str(fd, "method") as PaymentMethod,
      period: str(fd, "period"), reference: str(fd, "reference"), description: str(fd, "description"),
    }), "Payment recorded");
}

export async function giveLoanAction(fd: FormData) {
  const { actor } = await actorFor(MONEY_ROLES);
  const driverId = str(fd, "driverId");
  await attempt(`/drivers/${driverId}?tab=money`, () =>
    giveLoan(actor, {
      driverId, type: str(fd, "type") as LoanType, amount: str(fd, "amount"), date: str(fd, "date"),
      monthlyInstalment: str(fd, "monthlyInstalment"), firstDeductionPeriod: str(fd, "firstDeductionPeriod"),
      method: (str(fd, "method") || undefined) as PaymentMethod | undefined, paidByStaff: str(fd, "paidByStaff"), reason: str(fd, "reason"),
    }), "Saved");
}

export async function chargeAction(fd: FormData) {
  const { actor } = await actorFor(MONEY_ROLES);
  const driverId = str(fd, "driverId");
  await attempt(`/drivers/${driverId}?tab=money`, () =>
    recordCharge(actor, {
      driverId, type: str(fd, "type") as TransactionType, amount: str(fd, "amount"),
      direction: (str(fd, "direction") || undefined) as "credit" | "debit" | undefined,
      date: str(fd, "date"), period: str(fd, "period"), description: str(fd, "description"),
      method: (str(fd, "method") || undefined) as PaymentMethod | undefined, paidByStaff: str(fd, "paidByStaff"),
    }), "Saved");
}

export async function cashRepaymentAction(fd: FormData) {
  const { actor } = await actorFor(MONEY_ROLES);
  const driverId = str(fd, "driverId");
  await attempt(`/drivers/${driverId}?tab=money`, () =>
    db.$transaction((tx) =>
      repayLoan(tx, actor, { loanId: str(fd, "loanId"), amount: str(fd, "amount"), date: toDateOnly(str(fd, "date")), method: str(fd, "method") === "BANK_TRANSFER" ? "BANK_TRANSFER" : "CASH" }),
    ), "Repayment recorded");
}

export async function reverseAction(fd: FormData) {
  const { actor } = await actorFor(MONEY_ROLES);
  const driverId = str(fd, "driverId");
  await attempt(`/drivers/${driverId}?tab=money`, () => reverseTransaction(actor, str(fd, "transactionId"), str(fd, "reason") || "Entered by mistake"), "Reversed");
}

export async function assignVehicleAction(fd: FormData) {
  const { actor } = await actorFor(OPS_ROLES);
  const driverId = str(fd, "driverId");
  await attempt(`/drivers/${driverId}?tab=vehicle`, async () => {
    const driver = await db.driver.findFirst({ where: { id: driverId, company: { organizationId: actor.organizationId } } });
    const vehicle = await db.vehicle.findFirst({ where: { id: str(fd, "vehicleId"), company: { organizationId: actor.organizationId } } });
    if (!driver || !vehicle) throw new Error("Choose a vehicle");
    const start = toDateOnly(str(fd, "startDate"));
    const open = await db.vehicleAssignment.findFirst({ where: { vehicleId: vehicle.id, endDate: null } });
    if (open) throw new Error(`${vehicle.plateNumber} is already assigned. End that assignment first.`);
    const rent = str(fd, "dailyRent");
    await db.$transaction(async (tx) => {
      const a = await tx.vehicleAssignment.create({ data: { vehicleId: vehicle.id, driverId, startDate: start, dailyRent: rent ? rent : vehicle.dailyRent } });
      await tx.vehicle.update({ where: { id: vehicle.id }, data: { status: "ASSIGNED" } });
      await audit(tx, { ...actor, action: "assign", entity: "VehicleAssignment", entityId: a.id });
    });
  }, "Vehicle assigned");
}

export async function endAssignmentAction(fd: FormData) {
  const { actor } = await actorFor(OPS_ROLES);
  const back = str(fd, "back");
  await attempt(back, async () => {
    const a = await db.vehicleAssignment.findFirst({ where: { id: str(fd, "assignmentId"), vehicle: { company: { organizationId: actor.organizationId } } } });
    if (!a) throw new Error("Assignment not found");
    const end = toDateOnly(str(fd, "endDate"));
    if (end < a.startDate) throw new Error("End date is before the start date");
    await db.$transaction(async (tx) => {
      await tx.vehicleAssignment.update({ where: { id: a.id }, data: { endDate: end } });
      await tx.vehicle.update({ where: { id: a.vehicleId }, data: { status: "AVAILABLE" } });
      await audit(tx, { ...actor, action: "end", entity: "VehicleAssignment", entityId: a.id });
    });
  }, "Assignment ended");
}
