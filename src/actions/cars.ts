"use server";

import type { IncidentKind, Prisma, VehicleExpenseCategory, VehicleStatus } from "@prisma/client";
import { audit } from "@/lib/audit";
import { amount, day, flag, momentOf, oneOf, opt, optAmount, optDay, run, str, type Context, type Result } from "@/lib/actions";
import { PART_STATES } from "@/lib/cars/marks";
import { wordOf } from "@/lib/lists";
import { loadLists } from "@/lib/lists-db";
import { checkCar, CONDITIONS, giveCar, takeBackCar } from "@/lib/cars";
import { todayUTC } from "@/lib/dates";
import { db } from "@/lib/db";
import { BODY_TYPES } from "@/lib/draw/car";
import { UserError } from "@/lib/errors";
import { fill, fmtNumber } from "@/lib/format";
import { driverIn, recordCharge } from "@/lib/ledger";
import { D } from "@/lib/money";
import { normalisePlate } from "@/lib/plate";
import { saveUpload } from "@/lib/storage";

const whole = (fd: FormData, k: string) => {
  const n = Number.parseInt(str(fd, k).replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d))).replace(/\D/g, ""), 10);
  return Number.isFinite(n) && n < 10_000_000 ? n : null;
};

const parsed = (s: string): unknown => { try { return JSON.parse(s); } catch { return null; } };

/** Photos by place, damage on the drawing, parts, kilometres, fuel and what goes along: the same set when a car is given, looked at or taken back. */
async function conditionFrom(fd: FormData, c: Context, needed: boolean) {
  const at = momentOf(fd, "date");
  const lists = await loadLists(c.actor.organizationId);
  const places = lists.PHOTO.filter((p) => p.on);
  const has = (k: string) => { const f = fd.get(k); return f instanceof File && f.size > 0; };
  if (needed) {
    const missing = places.filter((p) => p.must && !has(`slot:${p.key}`));
    if (missing.length) throw new UserError("photoNeeded", { what: missing.map((p) => wordOf(p, c.locale)).join(", ") });
  }
  const photos: { fileId: string; slot?: string; label?: string; labelAr?: string }[] = [];
  const keep = async (f: FormDataEntryValue | null, slot?: string, p?: { en: string; ar: string }) => { const saved = await saveUpload(c.actor.organizationId, f); if (saved) photos.push({ fileId: saved.id, slot, label: p?.en, labelAr: p?.ar }); };
  for (const p of places) await keep(fd.get(`slot:${p.key}`), p.key, p);
  for (const f of fd.getAll("photos").slice(0, 12)) await keep(f);
  for (const [k, f] of fd.entries()) if (k.startsWith("mark:")) await keep(f, k);
  const parts = lists.PART.filter((p) => p.on).flatMap((p) => { const state = str(fd, `part:${p.key}`) as "GOOD"; return PART_STATES.includes(state) ? [{ key: p.key, label: p.en, labelAr: p.ar, state }] : []; });
  // Things that went along are kept by name, so the record stays readable when a list changes later.
  const asked = new Set(fd.getAll("itemAsked").map(String));
  const ok = new Set(fd.getAll("item").map(String));
  const items = lists.ITEM.filter((p) => asked.has(p.key)).map((p) => ({ key: p.key, label: p.en, labelAr: p.ar, ok: ok.has(p.key) }));
  const [driverSign, staffSign] = [await saveUpload(c.actor.organizationId, fd.get("driverSign")), await saveUpload(c.actor.organizationId, fd.get("staffSign"))];
  const fuel = whole(fd, "fuel");
  return {
    at, condition: oneOf(fd, "condition", CONDITIONS, "GOOD"), odometerKm: whole(fd, "km"), kmOk: flag(fd, "kmOk"), note: str(fd, "note"), photos, parts, items, marks: parsed(str(fd, "marks")),
    fuel: fuel !== null && fuel <= 8 ? fuel : null, clean: opt(fd, "clean"), place: opt(fd, "place"), driverSignId: driverSign?.id, staffSignId: staffSign?.id,
  };
}

export async function giveCarAction(fd: FormData): Promise<Result> {
  return run("cars.edit", async (c) => {
    if (!str(fd, "vehicleId")) throw new UserError("carRequired");
    if (!str(fd, "driverId")) throw new UserError("driverRequired");
    const a = await giveCar(c.actor, {
      vehicleId: str(fd, "vehicleId"), driverId: str(fd, "driverId"), dailyRent: optAmount(fd, "rent"), purpose: opt(fd, "purpose"), returnBy: optDay(fd, "returnBy"), kmPerDay: whole(fd, "kmPerDay"),
      ...(await conditionFrom(fd, c, true)),
    });
    const v = await db.vehicleAssignment.findUniqueOrThrow({ where: { id: a.id }, select: { vehicle: { select: { plateNumber: true } }, driver: { select: { fullNameEn: true } } } });
    return { message: fill(c.t.cars.done.given, { plate: v.vehicle.plateNumber, name: v.driver.fullNameEn }) };
  });
}

export async function checkCarAction(fd: FormData): Promise<Result> {
  return run("cars.edit", async (c) => {
    await checkCar(c.actor, { assignmentId: str(fd, "assignmentId"), ...(await conditionFrom(fd, c, false)) });
    return { message: fill(c.t.cars.done.checked, { plate: str(fd, "plate") }) };
  });
}

export async function takeCarAction(fd: FormData): Promise<Result> {
  return run("cars.edit", async (c) => {
    const charge = flag(fd, "charge") && c.user.can("money.edit") ? optAmount(fd, "chargeAmount") : null;
    await takeBackCar(c.actor, { assignmentId: str(fd, "assignmentId"), toWorkshop: flag(fd, "toWorkshop"), charge, ...(await conditionFrom(fd, c, true)) });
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
    const photo = await saveUpload(c.actor.organizationId, fd.get("photo"));
    const extra: Record<string, string> = { ...((before?.extra ?? {}) as Record<string, string>) };
    for (const [k, v] of fd.entries()) if (k.startsWith("x:") && typeof v === "string") { if (v.trim()) extra[k.slice(2)] = v.trim().slice(0, 500); else delete extra[k.slice(2)]; }
    const km = whole(fd, "odometer");
    const ownership = oneOf(fd, "ownership", ["OWNED", "RENTED", "DRIVER"] as const, "OWNED");
    const every = whole(fd, "serviceEvery");
    const data = {
      fuelType: opt(fd, "fuelType"), gearbox: opt(fd, "gearbox"), ownership,
      rentedFrom: ownership === "RENTED" ? opt(fd, "rentedFrom") : null, rentPerMonth: ownership === "RENTED" ? optAmount(fd, "rentPerMonth") : null, rentEnds: ownership === "RENTED" ? optDay(fd, "rentEnds") : null,
      boughtOn: ownership === "OWNED" ? optDay(fd, "boughtOn") : null, boughtFor: ownership === "OWNED" ? optAmount(fd, "boughtFor") : null,
      inspectionExpiry: optDay(fd, "inspectionExpiry"), permitExpiry: optDay(fd, "permitExpiry"),
      ...(km !== null && km !== before?.odometerKm ? { odometerKm: km, odometerAt: new Date() } : {}),
      // With a distance between services the next one is known as soon as the kilometres are known.
      serviceEveryKm: every, serviceAtKm: whole(fd, "serviceAt") ?? (every && (km ?? before?.odometerKm) ? (km ?? before!.odometerKm!) + every : null), serviceAtDate: optDay(fd, "serviceDate"),
      trackerId: opt(fd, "tracker"), keys: whole(fd, "keys"), parkedAt: opt(fd, "parked"), extra: extra as Prisma.InputJsonValue, ...(photo ? { photoFileId: photo.id } : {}),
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

/** The service is done: the kilometres are kept and the next service is set from them. */
export async function serviceDoneAction(fd: FormData): Promise<Result> {
  return run("cars.edit", async (c) => {
    const v = await db.vehicle.findFirst({ where: { id: str(fd, "vehicleId"), company: { organizationId: c.actor.organizationId } } });
    if (!v) throw new UserError("carRequired");
    const km = whole(fd, "km");
    const every = whole(fd, "every") ?? v.serviceEveryKm;
    if (km && v.odometerKm && km < v.odometerKm && !flag(fd, "kmOk")) throw new UserError("kmLower", { n: v.odometerKm });
    const next = km && every ? km + every : null;
    await db.$transaction(async (tx) => {
      await tx.vehicle.update({ where: { id: v.id }, data: { ...(km ? { odometerKm: km, odometerAt: new Date() } : {}), serviceEveryKm: every, serviceAtKm: next, serviceAtDate: optDay(fd, "nextDate"), ...(v.status === "IN_WORKSHOP" && flag(fd, "ready") ? { status: "AVAILABLE" } : {}) } });
      await audit(tx, { ...c.actor, action: "service", entity: "Vehicle", entityId: v.id, data: { plate: v.plateNumber, km: km ?? 0 } });
    });
    return { message: next ? fill(c.t.carMore.serviceSaved, { n: fmtNumber(next) }) : c.t.carMore.serviceSavedDate };
  });
}

const INCIDENTS = ["ACCIDENT", "FINE", "BREAKDOWN", "DAMAGE", "THEFT"] as const satisfies IncidentKind[];

/** An accident, a fine, a breakdown: with photos, the report number and, when a person says so, a part on the driver's account. */
export async function addIncidentAction(fd: FormData): Promise<Result> {
  return run("cars.edit", async (c) => {
    const date = day(fd, "date");
    if (date > todayUTC()) throw new UserError("dateInFuture");
    const time = /^\d{2}:\d{2}$/.test(str(fd, "time")) ? str(fd, "time") : "12:00";
    const at = new Date(`${str(fd, "date")}T${time}:00+03:00`);
    const kind = oneOf(fd, "kind", INCIDENTS);
    const charge = flag(fd, "charge") && c.user.can("money.edit") ? optAmount(fd, "chargeAmount") : null;
    const cost = optAmount(fd, "cost");
    if (charge && charge.gt(0) && !str(fd, "driverId")) throw new UserError("driverRequired");
    if (charge && cost && charge.gt(cost)) throw new UserError("chargeTooMuch");
    const files: string[] = [];
    for (const f of fd.getAll("photos").slice(0, 12)) { const s = await saveUpload(c.actor.organizationId, f); if (s) files.push(s.id); }
    const fault = whole(fd, "fault");
    const plate = await db.$transaction(async (tx) => {
      const v = await tx.vehicle.findFirst({ where: { id: str(fd, "vehicleId"), company: { organizationId: c.actor.organizationId } }, include: { assignments: { where: { startDate: { lte: date }, OR: [{ endDate: null }, { endDate: { gte: date } }] }, select: { id: true, driverId: true } } } });
      if (!v) throw new UserError("carRequired");
      const driver = str(fd, "driverId") ? await driverIn(tx, str(fd, "driverId"), c.actor.organizationId) : null;
      const words = [v.plateNumber, c.t.carMore.kinds[kind], str(fd, "text")].filter(Boolean).join(": ");
      const t = driver && charge?.gt(0) ? await recordCharge(tx, c.actor, { driverId: driver.id, type: kind === "FINE" ? "TRAFFIC_FINE" : "VEHICLE_DAMAGE", amount: charge, date, description: words, reference: opt(fd, "report") ?? undefined }) : null;
      await tx.vehicleIncident.create({
        data: {
          vehicleId: v.id, driverId: driver?.id ?? null, assignmentId: v.assignments.find((a) => a.driverId === driver?.id)?.id ?? null, kind, at, place: opt(fd, "place"), text: opt(fd, "text"), reportNumber: opt(fd, "report"),
          fault: kind === "ACCIDENT" && fault !== null && fault <= 100 ? fault : null, claimNumber: opt(fd, "claim"), cost, charged: t ? charge! : 0, chargeTxId: t?.id ?? null, injured: flag(fd, "injured"), createdById: c.actor.userId,
          photos: { create: files.map((fileId, position) => ({ fileId, position })) },
        },
      });
      if (flag(fd, "toWorkshop") && v.status === "AVAILABLE") await tx.vehicle.update({ where: { id: v.id }, data: { status: "IN_WORKSHOP" } });
      await audit(tx, { ...c.actor, action: "incident", entity: "Vehicle", entityId: v.id, data: { plate: v.plateNumber, kind } });
      return v.plateNumber;
    });
    return { message: fill(c.t.carMore.saved, { plate }) };
  });
}

export async function closeIncidentAction(fd: FormData): Promise<Result> {
  return run("cars.edit", async (c) => {
    const x = await db.vehicleIncident.findFirst({ where: { id: str(fd, "id"), vehicle: { company: { organizationId: c.actor.organizationId } } }, include: { vehicle: { select: { id: true, plateNumber: true } } } });
    if (!x || x.closedAt) throw new UserError("generic");
    await db.$transaction(async (tx) => {
      await tx.vehicleIncident.update({ where: { id: x.id }, data: { closedAt: new Date(), closedNote: opt(fd, "note") } });
      await audit(tx, { ...c.actor, action: "incidentClosed", entity: "Vehicle", entityId: x.vehicle.id, data: { plate: x.vehicle.plateNumber, kind: x.kind } });
    });
    return { message: c.t.carMore.closedSaved };
  });
}
