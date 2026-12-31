import "server-only";
import type { IncidentKind, Prisma } from "@prisma/client";
import { db } from "../db";

export const incidentInclude = {
  include: { driver: { select: { id: true, fullNameEn: true, fullNameAr: true } }, vehicle: { select: { id: true, plateNumber: true } }, photos: { orderBy: { position: "asc" }, include: { file: { select: { id: true, mimeType: true } } } } },
} satisfies { include: Prisma.VehicleIncidentInclude };
type Row = Prisma.VehicleIncidentGetPayload<typeof incidentInclude>;

export interface IncidentView {
  id: string; kind: IncidentKind; at: string; place: string | null; text: string | null; report: string | null; claim: string | null; fault: number | null; cost: number | null; charged: number; injured: boolean;
  closed: string | null; closedNote: string | null; car: { id: string; plate: string }; driver: { id: string; name: string; nameAr: string | null } | null; files: { id: string; pdf: boolean }[];
}

export async function incidentViews(rows: Row[]): Promise<IncidentView[]> {
  // A charge that was undone on the driver's account no longer counts here either.
  const ids = rows.flatMap((x) => (x.chargeTxId ? [x.chargeTxId] : []));
  const undone = new Set(ids.length ? (await db.driverTransaction.findMany({ where: { reversesId: { in: ids } }, select: { reversesId: true } })).map((t) => t.reversesId) : []);
  return rows.map((x) => ({
    id: x.id, kind: x.kind, at: x.at.toISOString(), place: x.place, text: x.text, report: x.reportNumber, claim: x.claimNumber, fault: x.fault, cost: x.cost === null ? null : Number(x.cost), charged: undone.has(x.chargeTxId) ? 0 : Number(x.charged), injured: x.injured,
    closed: x.closedAt?.toISOString() ?? null, closedNote: x.closedNote, car: { id: x.vehicle.id, plate: x.vehicle.plateNumber }, driver: x.driver ? { id: x.driver.id, name: x.driver.fullNameEn, nameAr: x.driver.fullNameAr } : null,
    files: x.photos.map((p) => ({ id: p.file.id, pdf: p.file.mimeType === "application/pdf" })),
  }));
}
