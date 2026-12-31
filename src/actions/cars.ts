"use server";

import type { VehicleExpenseCategory, VehicleStatus } from "@prisma/client";
import { audit } from "@/lib/audit";
import { amount, day, flag, momentOf, oneOf, opt, optAmount, optDay, run, str, type Result } from "@/lib/actions";
import { checkCar, CONDITIONS, giveCar, takeBackCar } from "@/lib/cars";
import { todayUTC } from "@/lib/dates";
import { db } from "@/lib/db";
import { BODY_TYPES } from "@/lib/draw/car";
import { UserError } from "@/lib/errors";
import { fill } from "@/lib/format";
import { driverIn, recordCharge } from "@/lib/ledger";
import { D } from "@/lib/money";
import { normalisePlate } from "@/lib/plate";
import { saveUpload } from "@/lib/storage";

const whole = (fd: FormData, k: string) => {
  const n = Number.parseInt(str(fd, k).replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d))).replace(/\D/g, ""), 10);
  return Number.isFinite(n) && n < 10_000_000 ? n : null;
};

/** Condition, kilometres, note and photos: the same small set when a car is given, looked at or taken back. */
async function conditionFrom(fd: FormData, organizationId: string) {
  const at = momentOf(fd, "date");
  const photoIds: string[] = [];
  for (const f of fd.getAll("photos").slice(0, 8)) {
    const saved = await saveUpload(organizationId, f);
    if (saved) photoIds.push(saved.id);
  }
  return { at, condition: oneOf(fd, "condition", CONDITIONS, "GOOD"), odometerKm: whole(fd, "km"), note: str(fd, "note"), photoIds };
}

export async function giveCarAction(fd: FormData): Promise<Result> {
  return run("cars.edit", async (c) => {
    if (!str(fd, "vehicleId")) throw new UserError("carRequired");
    if (!str(fd, "driverId")) throw new UserError("driverRequired");
    const a = await giveCar(c.actor, {
      vehicleId: str(fd, "vehicleId"), driverId: str(fd, "driverId"), dailyRent: optAmount(fd, "rent"),
      ...(await conditionFrom(fd, c.actor.organizationId)),
    });
    const v = await db.vehicleAssignment.findUniqueOrThrow({ where: { id: a.id }, select: { vehicle: { select: { plateNumber: true } }, driver: { select: { fullNameEn: true } } } });
    return { message: fill(c.t.cars.done.given, { plate: v.vehicle.plateNumber, name: v.driver.fullNameEn }) };
  });
}

export async function checkCarAction(fd: FormData): Promise<Result> {
  return run("cars.edit", async (c) => {
    await checkCar(c.actor, { assignmentId: str(fd, "assignmentId"), ...(await conditionFrom(fd, c.actor.organizationId)) });
    return { message: fill(c.t.cars.done.checked, { plate: str(fd, "plate") }) };
  });
}

export async function takeCarAction(fd: FormData): Promise<Result> {
  return run("cars.edit", async (c) => {
    const charge = flag(fd, "charge") && c.user.can("money.edit") ? optAmount(fd, "chargeAmount") : null;
    await takeBackCar(c.actor, { assignmentId: str(fd, "assignmentId"), toWorkshop: flag(fd, "toWorkshop"), charge, ...(await conditionFrom(fd, c.actor.organizationId)) });
    return { message: fill(c.t.cars.done.taken, { plate: str(fd, "plate") }) };
  });
}

export async function saveCarAction(fd: FormData): Promise<Result<{ id: string }>> {
  return run("cars.edit", async (c) => {
    const id = opt(fd, "id");
    const plateNumber = normalisePlate(str(fd, "plate"));
    if (plateNumber.length < 3) throw new UserError("plateRequired");
    const company = await db.company.findFirst({ where: { id: str(fd, "companyId"), organizationId: c.actor.organizationId } });
    if (!company) throw new UserError("companyRequired");
    const before = id ? await db.vehicle.findFirst({ where: { id, company: { organizationId: c.actor.organizationId } } }) : null;
    if (id && !before) throw new UserError("carRequired");
    const taken = await db.vehicle.findFirst({ where: { plateNumber, company: { organizationId: c.actor.organizationId }, NOT: { id: id ?? "" } } });
    if (taken) throw new UserError("plateTaken");
    const year = whole(fd, "year");
    const data = {
      companyId: company.id,
      plateNumber,
      make: opt(fd, "make"),
      model: opt(fd, "model"),
      year: year && year > 1950 && year < 2100 ? year : null,
      color: opt(fd, "color"),
      bodyType: oneOf(fd, "body", BODY_TYPES, "SEDAN"),
      registrationType: opt(fd, "registrationType"),
      chassisNumber: opt(fd, "chassis")?.toUpperCase() ?? null,
      registrationSerial: opt(fd, "serial"),
      registrationExpiry: optDay(fd, "registrationExpiry"),
      insuranceCompany: opt(fd, "insuranceCompany"),
      insurancePolicy: opt(fd, "insurancePolicy"),
      insuranceExpiry: optDay(fd, "insuranceExpiry"),
      dailyRent: optAmount(fd, "dailyRent"),
      notes: opt(fd, "notes"),
    };
    const v = await db.$transaction(async (tx) => {
      const saved = before ? await tx.vehicle.update({ where: { id: before.id }, data }) : await tx.vehicle.create({ data });
      await audit(tx, { ...c.actor, action: before ? "update" : "create", entity: "Vehicle", entityId: saved.id, data: { plate: plateNumber } });
      return saved;
    });
    return { message: before ? c.t.cars.done.saved : fill(c.t.cars.done.created, { plate: plateNumber }), data: { id: v.id } };
  });
}

/** Free, workshop, out of use or sold. A car that is with a driver has to come back first. */
export async function setCarStatusAction(vehicleId: string, status: VehicleStatus): Promise<Result> {
  return run("cars.edit", async (c) => {
    if (!["AVAILABLE", "IN_WORKSHOP", "OUT_OF_SERVICE", "SOLD"].includes(status)) throw new UserError("generic");
    const v = await db.vehicle.findFirst({
      where: { id: String(vehicleId), company: { organizationId: c.actor.organizationId } },
      include: { assignments: { where: { endDate: null }, include: { driver: { select: { fullNameEn: true } } } } },
    });
    if (!v) throw new UserError("carRequired");
    const now = v.assignments[0];
    if (now) throw new UserError("carHasDriver", { plate: v.plateNumber, driver: now.driver.fullNameEn });
    await db.$transaction(async (tx) => {
      await tx.vehicle.update({ where: { id: v.id }, data: { status } });
      await audit(tx, { ...c.actor, action: "status", entity: "Vehicle", entityId: v.id, data: { plate: v.plateNumber, status } });
    });
    return { message: c.t.cars.done.saved };
  });
}

const COSTS = ["FUEL", "MAINTENANCE", "TYRES", "BREAKDOWN", "ACCIDENT", "TRAFFIC_FINE", "REGISTRATION", "INSURANCE", "CLEANING", "OTHER"] as const satisfies VehicleExpenseCategory[];

/** A bill paid by bank. Money from the box is recorded under petty cash instead. */
export async function addCarCostAction(fd: FormData): Promise<Result> {
  return run("money.edit", async (c) => {
    const value = amount(fd);
    const date = day(fd, "date");
    if (date > todayUTC()) throw new UserError("dateInFuture");
    const share = flag(fd, "driverPays") ? (optAmount(fd, "chargeAmount") ?? D(0)) : D(0);
    if (share.gt(value)) throw new UserError("chargeTooMuch");
    const receipt = await saveUpload(c.actor.organizationId, fd.get("receipt"));
    const category = oneOf(fd, "category", COSTS, "OTHER");
    await db.$transaction(async (tx) => {
      const v = await tx.vehicle.findFirst({ where: { id: str(fd, "vehicleId"), company: { organizationId: c.actor.organizationId } } });
      if (!v) throw new UserError("carRequired");
      const driver = share.gt(0) ? await driverIn(tx, str(fd, "chargeDriverId"), c.actor.organizationId) : null;
      const e = await tx.vehicleExpense.create({
        data: {
          companyId: v.companyId, vehicleId: v.id, driverId: driver?.id ?? null, date, category, amount: value, vendor: opt(fd, "vendor"),
          description: opt(fd, "description"), chargeToDriver: share, fileId: receipt?.id ?? null, createdBy: c.actor.userId,
        },
      });
      if (driver) {
        await recordCharge(tx, c.actor, {
          driverId: driver.id, type: category === "TRAFFIC_FINE" ? "TRAFFIC_FINE" : "VEHICLE_DAMAGE", amount: share, date,
          description: [v.plateNumber, str(fd, "description")].filter(Boolean).join(": "), reference: `vehicle-expense:${e.id}`,
        });
      }
      await audit(tx, { ...c.actor, action: "cost", entity: "Vehicle", entityId: v.id, data: { plate: v.plateNumber, amount: value.toFixed(2) } });
    });
    return { message: c.t.cars.done.cost };
  });
}
