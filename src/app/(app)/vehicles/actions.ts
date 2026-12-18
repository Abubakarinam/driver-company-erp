"use server";

import { Prisma, type VehicleExpenseCategory, type VehicleStatus } from "@prisma/client";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";
import { MONEY_ROLES, OPS_ROLES } from "@/lib/auth";
import { actorFor, attempt, opt, optDate, str } from "@/lib/actions";
import { storeFile } from "@/lib/storage";
import { toDateOnly } from "@/lib/dates";
import { D } from "@/lib/money";

const normalisePlate = (p: string) => p.toUpperCase().replace(/\s+/g, " ").trim();
const optInt = (fd: FormData, k: string) => (str(fd, k) ? Number.parseInt(str(fd, k), 10) : null);
const optMoney = (fd: FormData, k: string) => (str(fd, k) ? D(str(fd, k)).abs() : null);

function vehicleFields(fd: FormData) {
  const plateNumber = normalisePlate(str(fd, "plateNumber"));
  if (!plateNumber) throw new Error("Plate number is required");
  return {
    plateNumber,
    plateArabic: opt(fd, "plateArabic"),
    chassisNumber: opt(fd, "chassisNumber")?.toUpperCase() ?? null,
    make: opt(fd, "make"),
    model: opt(fd, "model"),
    year: optInt(fd, "year"),
    color: opt(fd, "color"),
    registrationType: opt(fd, "registrationType"),
    registrationSerial: opt(fd, "registrationSerial"),
    registrationExpiry: optDate(fd, "registrationExpiry"),
    insuranceCompany: opt(fd, "insuranceCompany"),
    insurancePolicy: opt(fd, "insurancePolicy"),
    insuranceExpiry: optDate(fd, "insuranceExpiry"),
    dailyRent: optMoney(fd, "dailyRent"),
    notes: opt(fd, "notes"),
  };
}

export async function createVehicle(fd: FormData) {
  const { actor } = await actorFor(OPS_ROLES);
  let id = "";
  try {
    const f = vehicleFields(fd);
    const company = await db.company.findFirst({ where: { id: str(fd, "companyId"), organizationId: actor.organizationId } });
    if (!company) throw new Error("Choose the owner company");
    const v = await db.vehicle.create({ data: { ...f, companyId: company.id } });
    await audit(db, { ...actor, action: "create", entity: "Vehicle", entityId: v.id });
    id = v.id;
  } catch (e) {
    const msg = e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002" ? "This plate already exists" : e instanceof Error ? e.message : "Error";
    redirect(`/vehicles/new?error=${encodeURIComponent(msg)}`);
  }
  redirect(`/vehicles/${id}?ok=${encodeURIComponent("Vehicle added")}`);
}

export async function updateVehicle(fd: FormData) {
  const { actor } = await actorFor(OPS_ROLES);
  const id = str(fd, "id");
  await attempt(`/vehicles/${id}`, async () => {
    const v = await db.vehicle.findFirst({ where: { id, company: { organizationId: actor.organizationId } } });
    if (!v) throw new Error("Vehicle not found");
    const status = (str(fd, "status") || v.status) as VehicleStatus;
    if (v.status === "ASSIGNED" && status !== "ASSIGNED") {
      const open = await db.vehicleAssignment.count({ where: { vehicleId: id, endDate: null } });
      if (open) throw new Error("End the driver's assignment before changing the status");
    }
    await db.vehicle.update({ where: { id }, data: { ...vehicleFields(fd), status } });
    await audit(db, { ...actor, action: "update", entity: "Vehicle", entityId: id });
  }, "Saved");
}

export async function addVehicleExpense(fd: FormData) {
  const { actor } = await actorFor(MONEY_ROLES);
  const vehicleId = str(fd, "vehicleId");
  await attempt(`/vehicles/${vehicleId}`, async () => {
    const v = await db.vehicle.findFirst({ where: { id: vehicleId, company: { organizationId: actor.organizationId } } });
    if (!v) throw new Error("Vehicle not found");
    const amount = D(str(fd, "amount") || "0").abs();
    if (amount.lte(0)) throw new Error("Enter the amount");
    const vat = D(str(fd, "vatAmount") || "0").abs();
    const charge = D(str(fd, "chargeToDriver") || "0").abs();
    const driverId = opt(fd, "driverId");
    if (charge.gt(0) && !driverId) throw new Error("Choose the driver to charge");
    if (charge.gt(amount.plus(vat))) throw new Error("The driver cannot be charged more than the cost");
    const date = toDateOnly(str(fd, "date"));
    const category = str(fd, "category") as VehicleExpenseCategory;
    const upload = fd.get("file");
    let fileId: string | null = null;
    if (upload instanceof File && upload.size > 0) {
      fileId = (await storeFile(actor.organizationId, upload.name, Buffer.from(await upload.arrayBuffer()))).id;
    }
    await db.$transaction(async (tx) => {
      if (driverId) {
        const d = await tx.driver.findFirst({ where: { id: driverId, company: { organizationId: actor.organizationId } } });
        if (!d) throw new Error("Driver not found");
      }
      const e = await tx.vehicleExpense.create({
        data: {
          companyId: v.companyId, vehicleId, driverId, date, category, amount, vatAmount: vat,
          vendor: opt(fd, "vendor"), description: opt(fd, "description"), chargeToDriver: charge, fileId, createdBy: actor.userId,
        },
      });
      if (charge.gt(0) && driverId) {
        const d = await tx.driver.findUniqueOrThrow({ where: { id: driverId } });
        await tx.driverTransaction.create({
          data: {
            companyId: d.companyId, driverId, date,
            type: category === "TRAFFIC_FINE" ? "TRAFFIC_FINE" : "VEHICLE_DAMAGE",
            account: "CURRENT", amount: charge.neg(), period: date.toISOString().slice(0, 7),
            description: `${v.plateNumber}: ${opt(fd, "description") ?? category}`, reference: `vehicle-expense:${e.id}`, createdBy: actor.userId,
          },
        });
      }
      if (category === "ACCIDENT" || category === "BREAKDOWN") {
        if (fd.get("toWorkshop") === "on") await tx.vehicle.update({ where: { id: vehicleId }, data: { status: v.status === "ASSIGNED" ? "ASSIGNED" : "IN_WORKSHOP" } });
      }
      await audit(tx, { ...actor, action: "create", entity: "VehicleExpense", entityId: e.id, data: { amount: amount.toString(), charge: charge.toString() } });
    });
  }, "Expense added");
}

export async function assignFromVehicle(fd: FormData) {
  const { actor } = await actorFor(OPS_ROLES);
  const vehicleId = str(fd, "vehicleId");
  await attempt(`/vehicles/${vehicleId}`, async () => {
    const v = await db.vehicle.findFirst({ where: { id: vehicleId, company: { organizationId: actor.organizationId } } });
    const d = await db.driver.findFirst({ where: { id: str(fd, "driverId"), company: { organizationId: actor.organizationId } } });
    if (!v || !d) throw new Error("Choose a driver");
    if (await db.vehicleAssignment.count({ where: { vehicleId, endDate: null } })) throw new Error("This vehicle is already assigned");
    const other = await db.vehicleAssignment.findFirst({ where: { driverId: d.id, endDate: null }, include: { vehicle: true } });
    if (other) throw new Error(`${d.fullNameEn} already has ${other.vehicle.plateNumber}. End that first.`);
    await db.$transaction(async (tx) => {
      const a = await tx.vehicleAssignment.create({
        data: { vehicleId, driverId: d.id, startDate: toDateOnly(str(fd, "startDate")), dailyRent: optMoney(fd, "dailyRent") ?? v.dailyRent },
      });
      await tx.vehicle.update({ where: { id: vehicleId }, data: { status: "ASSIGNED" } });
      await audit(tx, { ...actor, action: "assign", entity: "VehicleAssignment", entityId: a.id });
    });
  }, "Vehicle assigned");
}
