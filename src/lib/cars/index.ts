/** Giving a car to a driver, looking at its condition, and taking it back. */
import type { Prisma, VehicleCondition } from "@prisma/client";
import { db } from "../db";
import { audit } from "../audit";
import { D } from "../money";
import { UserError } from "../errors";
import { toDateOnly } from "../dates";
import { recordCharge, type Actor, type Tx } from "../ledger";

export const CONDITIONS: VehicleCondition[] = ["GOOD", "MINOR", "DAMAGED"];

export interface ConditionInput {
  at: Date;
  condition: VehicleCondition;
  odometerKm?: number | null;
  note?: string;
  photoIds: string[];
}

const conditionData = (actor: Actor, c: ConditionInput) => ({
  at: c.at,
  condition: c.condition,
  odometerKm: c.odometerKm ?? null,
  note: c.note || null,
  createdById: actor.userId,
  photos: { create: c.photoIds.map((fileId, position) => ({ fileId, position })) },
});

async function carIn(tx: Tx, actor: Actor, vehicleId: string) {
  const car = await tx.vehicle.findFirst({ where: { id: vehicleId, company: { organizationId: actor.organizationId } } });
  if (!car) throw new UserError("carRequired");
  await tx.$queryRaw`SELECT id FROM "Vehicle" WHERE id = ${vehicleId} FOR UPDATE`;
  return car;
}

async function openAssignment(tx: Tx, actor: Actor, id: string) {
  const a = await tx.vehicleAssignment.findFirst({
    where: { id, vehicle: { company: { organizationId: actor.organizationId } } },
    include: { vehicle: true, driver: { select: { fullNameEn: true } }, handovers: { orderBy: { at: "desc" }, take: 1 } },
  });
  if (!a) throw new UserError("carRequired");
  if (a.endDate) throw new UserError("alreadyReturned");
  return a;
}

export async function giveCar(
  actor: Actor,
  input: { vehicleId: string; driverId: string; dailyRent?: Prisma.Decimal | null } & ConditionInput,
) {
  return db.$transaction(async (tx) => {
    const car = await carIn(tx, actor, input.vehicleId);
    if (car.status === "SOLD" || car.status === "OUT_OF_SERVICE") throw new UserError("carNotFree", { plate: car.plateNumber });
    const driver = await tx.driver.findFirst({ where: { id: input.driverId, company: { organizationId: actor.organizationId } } });
    if (!driver) throw new UserError("driverRequired");
    const withDriver = await tx.vehicleAssignment.findFirst({ where: { vehicleId: car.id, endDate: null }, include: { driver: true } });
    if (withDriver) throw new UserError("carHasDriver", { plate: car.plateNumber, driver: withDriver.driver.fullNameEn });
    const other = await tx.vehicleAssignment.findFirst({ where: { driverId: driver.id, endDate: null }, include: { vehicle: true } });
    if (other) throw new UserError("driverHasCar", { driver: driver.fullNameEn, plate: other.vehicle.plateNumber });
    const last = await tx.vehicleAssignment.findFirst({ where: { vehicleId: car.id }, orderBy: { endDate: "desc" } });
    const day = toDateOnly(input.at);
    if (last?.endDate && day < last.endDate) throw new UserError("carStillOut", { plate: car.plateNumber });
    const a = await tx.vehicleAssignment.create({
      data: {
        vehicleId: car.id, driverId: driver.id, startDate: day, dailyRent: input.dailyRent ?? car.dailyRent,
        handovers: { create: { kind: "GIVEN", ...conditionData(actor, input) } },
      },
    });
    await tx.vehicle.update({ where: { id: car.id }, data: { status: "ASSIGNED" } });
    await audit(tx, { ...actor, action: "giveCar", entity: "Vehicle", entityId: car.id, data: { plate: car.plateNumber, driver: driver.fullNameEn } });
    return a;
  });
}

/** Photos and condition of a car while the driver still has it. */
export async function checkCar(actor: Actor, input: { assignmentId: string } & ConditionInput) {
  return db.$transaction(async (tx) => {
    const a = await openAssignment(tx, actor, input.assignmentId);
    if (toDateOnly(input.at) < a.startDate) throw new UserError("beforeGiven");
    await tx.vehicleHandover.create({ data: { assignmentId: a.id, kind: "CHECK", ...conditionData(actor, input) } });
    await audit(tx, { ...actor, action: "checkCar", entity: "Vehicle", entityId: a.vehicleId, data: { plate: a.vehicle.plateNumber, driver: a.driver.fullNameEn, condition: input.condition } });
  });
}

export async function takeBackCar(
  actor: Actor,
  input: { assignmentId: string; toWorkshop: boolean; charge?: Prisma.Decimal | null } & ConditionInput,
) {
  return db.$transaction(async (tx) => {
    const a = await openAssignment(tx, actor, input.assignmentId);
    const day = toDateOnly(input.at);
    if (day < a.startDate) throw new UserError("beforeGiven");
    await tx.vehicleAssignment.update({ where: { id: a.id }, data: { endDate: day } });
    await tx.vehicleHandover.create({ data: { assignmentId: a.id, kind: "RETURNED", ...conditionData(actor, input) } });
    await tx.vehicle.update({ where: { id: a.vehicleId }, data: { status: input.toWorkshop ? "IN_WORKSHOP" : "AVAILABLE" } });
    if (input.charge && D(input.charge).gt(0)) {
      await recordCharge(tx, actor, {
        driverId: a.driverId, type: "VEHICLE_DAMAGE", amount: input.charge, date: day,
        description: [a.vehicle.plateNumber, input.note].filter(Boolean).join(": "),
      });
    }
    await audit(tx, { ...actor, action: "takeCar", entity: "Vehicle", entityId: a.vehicleId, data: { plate: a.vehicle.plateNumber, driver: a.driver.fullNameEn, condition: input.condition } });
  });
}
