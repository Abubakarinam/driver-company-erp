/** Giving a car to a driver, looking at its condition, and taking it back. */
import type { Prisma, VehicleCondition } from "@prisma/client";
import { isoDay } from "../dates";
import { MARK_KINDS, MARK_SIZES, type ItemState, type LastState, type Mark, type PartState, type Shot } from "./marks";
import { ZONES } from "../draw/views";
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
  photos: { fileId: string; slot?: string | null; label?: string | null; labelAr?: string | null }[];
  fuel?: number | null;
  clean?: string | null;
  place?: string | null;
  parts?: PartState[];
  items?: ItemState[];
  marks?: unknown;
  /** A person said that fewer kilometres than last time are right. */
  kmOk?: boolean;
  driverSignId?: string | null;
  staffSignId?: string | null;
}

/** Reads marks that come from a form: only known kinds, places inside the drawing, and the first day a mark was seen stays. */
export function cleanMarks(raw: unknown, before: Mark[], day: string): Mark[] {
  if (!Array.isArray(raw)) return before;
  return raw.slice(0, 60).flatMap((m: Partial<Mark>) => {
    if (!m || typeof m.id !== "string" || !ZONES.includes(m.zone!) || !MARK_KINDS.includes(m.kind!) || !MARK_SIZES.includes(m.size!)) return [];
    const [x, y] = [Number(m.x), Number(m.y)];
    if (!(x >= 0 && x <= 1 && y >= 0 && y <= 1)) return [];
    return [{ id: m.id.slice(0, 40), zone: m.zone!, x, y, kind: m.kind!, size: m.size!, note: typeof m.note === "string" && m.note.trim() ? m.note.trim().slice(0, 200) : null, since: before.find((b) => b.id === m.id)?.since ?? day }];
  });
}

/** What was last seen of a car, whoever had it. New handovers start from here. */
export async function lastState(client: Tx | typeof db, vehicleId: string): Promise<LastState> {
  const [h, v] = await Promise.all([
    client.vehicleHandover.findFirst({ where: { assignment: { vehicleId } }, orderBy: [{ at: "desc" }, { createdAt: "desc" }], include: { photos: { orderBy: { position: "asc" } } } }),
    client.vehicle.findUnique({ where: { id: vehicleId }, select: { odometerKm: true, parkedAt: true } }),
  ]);
  return {
    marks: (h?.marks ?? []) as unknown as Mark[], items: (h?.items ?? []) as unknown as ItemState[], parts: (h?.parts ?? []) as unknown as PartState[], km: v?.odometerKm ?? h?.odometerKm ?? null, fuel: h?.fuel ?? null, clean: h?.clean ?? null,
    at: h ? isoDay(h.at) : null, place: v?.parkedAt ?? null, photos: (h?.photos ?? []).map((p): Shot => ({ id: p.fileId, slot: p.slot, label: p.label, labelAr: p.labelAr })),
  };
}

/** Everything that is checked and written the same way each time, and the car itself gets its newest kilometres and place. */
async function look(tx: Tx, actor: Actor, vehicleId: string, c: ConditionInput) {
  const last = await lastState(tx, vehicleId);
  if (c.odometerKm && last.km && c.odometerKm < last.km && !c.kmOk) throw new UserError("kmLower", { n: last.km });
  await tx.vehicle.update({ where: { id: vehicleId }, data: { ...(c.odometerKm ? { odometerKm: c.odometerKm, odometerAt: c.at } : {}), ...(c.place ? { parkedAt: c.place } : {}) } });
  return conditionData(actor, c, cleanMarks(c.marks, last.marks, isoDay(toDateOnly(c.at))));
}

const conditionData = (actor: Actor, c: ConditionInput, marks: Mark[]) => ({
  at: c.at,
  condition: c.condition,
  odometerKm: c.odometerKm ?? null,
  note: c.note || null,
  createdById: actor.userId,
  fuel: c.fuel ?? null,
  clean: c.clean || null,
  place: c.place || null,
  parts: (c.parts ?? []) as unknown as Prisma.InputJsonValue,
  items: (c.items ?? []) as unknown as Prisma.InputJsonValue,
  marks: marks as unknown as Prisma.InputJsonValue,
  driverSignId: c.driverSignId ?? null,
  staffSignId: c.staffSignId ?? null,
  photos: { create: c.photos.map((p, position) => ({ fileId: p.fileId, position, slot: p.slot ?? null, label: p.label ?? null, labelAr: p.labelAr ?? null })) },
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
  input: { vehicleId: string; driverId: string; dailyRent?: Prisma.Decimal | null; purpose?: string | null; returnBy?: Date | null; kmPerDay?: number | null } & ConditionInput,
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
    if (input.returnBy && input.returnBy < day) throw new UserError("returnBefore");
    const seen = await look(tx, actor, car.id, input);
    const a = await tx.vehicleAssignment.create({
      data: {
        vehicleId: car.id, driverId: driver.id, startDate: day, dailyRent: input.dailyRent ?? car.dailyRent,
        purpose: input.purpose || null, returnBy: input.returnBy ?? null, kmPerDay: input.kmPerDay ?? null,
        handovers: { create: { kind: "GIVEN", ...seen } },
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
    await tx.vehicleHandover.create({ data: { assignmentId: a.id, kind: "CHECK", ...(await look(tx, actor, a.vehicleId, input)) } });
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
    await tx.vehicleHandover.create({ data: { assignmentId: a.id, kind: "RETURNED", ...(await look(tx, actor, a.vehicleId, input)) } });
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
