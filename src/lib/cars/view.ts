import "server-only";
import type { VehicleCondition, VehicleStatus } from "@prisma/client";
import type { CurrentUser } from "../auth";
import { daysBetween, isoDay, todayUTC } from "../dates";
import { db } from "../db";
import { SOON_DAYS, type ExpiryState } from "../documents";
import { incidentInclude, incidentViews } from "./incidents";
import { carBrief, carTime, conditionInclude, type CarBrief, type CarTime } from "../drivers/view";

export interface Holder {
  id: string;
  name: string;
  nameAr: string | null;
  photoId: string | null;
}

export interface CarRow extends CarBrief {
  company: string;
  status: VehicleStatus;
  driver: Holder | null;
  since: string | null;
  condition: VehicleCondition | null;
  papers: ExpiryState;
  serviceDue: boolean;
  /** The day it should have come back is over. */
  late: boolean;
  /** Accidents, fines and breakdowns that are not closed. */
  open: number;
}

const holder = (d: { id: string; fullNameEn: string; fullNameAr: string | null; photoFileId: string | null }): Holder => ({ id: d.id, name: d.fullNameEn, nameAr: d.fullNameAr, photoId: d.photoFileId });
const holderSelect = { id: true, fullNameEn: true, fullNameAr: true, photoFileId: true, phone: true } as const;

export const paperState = (d: Date | null, today = todayUTC()): ExpiryState => (!d ? "missing" : daysBetween(today, d) < 0 ? "expired" : daysBetween(today, d) <= SOON_DAYS ? "soon" : "valid");
const WORST: ExpiryState[] = ["expired", "soon", "missing", "valid"];

export async function loadCars(user: CurrentUser): Promise<CarRow[]> {
  const list = await db.vehicle.findMany({
    where: { company: { organizationId: user.organizationId } },
    orderBy: { plateNumber: "asc" },
    include: {
      company: { select: { code: true } },
      _count: { select: { incidents: { where: { closedAt: null } } } },
      assignments: { orderBy: [{ startDate: "desc" }, { createdAt: "desc" }], take: 1, include: { driver: { select: holderSelect }, handovers: { orderBy: { at: "desc" }, take: 1, select: { condition: true } } } },
    },
  });
  return list.map((v) => {
    const a = v.assignments[0];
    const now = a && !a.endDate ? a : null;
    const states = [paperState(v.registrationExpiry), paperState(v.insuranceExpiry), ...[v.inspectionExpiry, v.permitExpiry].flatMap((d) => (d ? [paperState(d)] : []))];
    return {
      ...carBrief(v), company: v.company.code, status: v.status, driver: now ? holder(now.driver) : null, since: now ? isoDay(now.startDate) : a?.endDate ? isoDay(a.endDate) : null,
      condition: a?.handovers[0]?.condition ?? null, papers: WORST.find((s) => states.includes(s))!,
      serviceDue: Boolean((v.serviceAtKm && v.odometerKm && v.odometerKm >= v.serviceAtKm) || (v.serviceAtDate && v.serviceAtDate <= todayUTC())),
      late: Boolean(now?.returnBy && now.returnBy < todayUTC()), open: v._count.incidents,
    };
  });
}

export async function loadCar(user: CurrentUser, id: string) {
  const v = await db.vehicle.findFirst({
    where: { id, company: { organizationId: user.organizationId } },
    include: {
      company: { select: { id: true, code: true, nameEn: true, nameAr: true } },
      incidents: { ...incidentInclude, orderBy: { at: "desc" } },
      assignments: { orderBy: [{ startDate: "desc" }, { createdAt: "desc" }], include: { driver: { select: holderSelect }, handovers: conditionInclude } },
      expenses: user.can("money.view") ? { where: { voidedAt: null }, orderBy: [{ date: "desc" }, { createdAt: "desc" }], include: { driver: { select: { fullNameEn: true, fullNameAr: true } }, file: { select: { id: true, mimeType: true } } } } : false,
    },
  });
  if (!v) return null;
  const car = carBrief(v);
  const today = todayUTC();
  const times = v.assignments.map((a): CarTime & { driver: Holder; phone: string | null } => ({ ...carTime(a, car), driver: holder(a.driver), phone: a.driver.phone }));
  const paper = (d: Date | null) => ({ expires: d ? isoDay(d) : null, state: paperState(d, today), daysLeft: d ? daysBetween(today, d) : null });
  const costs = (user.can("money.view") ? (v.expenses as unknown as { id: string; date: Date; category: string; amount: unknown; vatAmount: unknown; vendor: string | null; description: string | null; chargeToDriver: unknown; driver: { fullNameEn: string; fullNameAr: string | null } | null; file: { id: string; mimeType: string } | null }[]) : null)?.map((e) => ({
    id: e.id, date: isoDay(e.date), category: e.category, amount: Number(e.amount) + Number(e.vatAmount), vendor: e.vendor, text: e.description, charged: Number(e.chargeToDriver), driver: e.driver ? { name: e.driver.fullNameEn, nameAr: e.driver.fullNameAr } : null,
    file: e.file ? { id: e.file.id, pdf: e.file.mimeType === "application/pdf" } : null,
  })) ?? null;
  const iso = (d: Date | null) => (d ? isoDay(d) : "");
  const num = (d: { toString(): string } | null) => (d === null ? null : Number(d));
  const money = user.can("money.view");
  return {
    ...car, status: v.status, notes: v.notes, company: v.company, registrationType: v.registrationType,
    now: times.find((x) => !x.to) ?? null, before: times.filter((x) => x.to),
    registration: { ...paper(v.registrationExpiry), number: v.registrationSerial }, insurance: { ...paper(v.insuranceExpiry), number: v.insurancePolicy, by: v.insuranceCompany },
    inspection: { ...paper(v.inspectionExpiry), number: null }, permit: { ...paper(v.permitExpiry), number: null }, photoId: v.photoFileId,
    incidents: await incidentViews(v.incidents),
    km: v.odometerKm, kmAt: v.odometerAt ? isoDay(v.odometerAt) : null,
    service: { every: v.serviceEveryKm, at: v.serviceAtKm, date: v.serviceAtDate ? isoDay(v.serviceAtDate) : null, late: Boolean((v.serviceAtKm && v.odometerKm && v.odometerKm >= v.serviceAtKm) || (v.serviceAtDate && v.serviceAtDate <= today)) },
    costs, total: costs?.reduce((a, e) => a + Math.round(e.amount * 100), 0) ?? 0,
    values: {
      id: v.id, companyId: v.companyId, plate: v.plateNumber, make: v.make, model: v.model, year: v.year, color: v.color, body: v.bodyType, registrationType: v.registrationType, chassis: v.chassisNumber,
      serial: v.registrationSerial, registrationExpiry: iso(v.registrationExpiry), insuranceCompany: v.insuranceCompany, insurancePolicy: v.insurancePolicy, insuranceExpiry: iso(v.insuranceExpiry),
      dailyRent: v.dailyRent ? Number(v.dailyRent) : null, notes: v.notes,
      fuelType: v.fuelType, gearbox: v.gearbox, ownership: v.ownership as "OWNED" | "RENTED" | "DRIVER", rentedFrom: v.rentedFrom, rentPerMonth: money ? num(v.rentPerMonth) : null, rentEnds: iso(v.rentEnds), boughtOn: iso(v.boughtOn), boughtFor: money ? num(v.boughtFor) : null,
      inspectionExpiry: iso(v.inspectionExpiry), permitExpiry: iso(v.permitExpiry), odometer: v.odometerKm, serviceEvery: v.serviceEveryKm, serviceAt: v.serviceAtKm, serviceDate: iso(v.serviceAtDate),
      tracker: v.trackerId, keys: v.keys, parked: v.parkedAt, photoId: v.photoFileId, extra: (v.extra ?? {}) as Record<string, string>,
    },
  };
}

export type CarFile = NonNullable<Awaited<ReturnType<typeof loadCar>>>;
