import "server-only";
import type { DocumentType } from "@prisma/client";
import type { CurrentUser } from "./auth";
import { daysBetween, isoDay, todayUTC } from "./dates";
import { db } from "./db";
import { EXPIRING_TYPES, expiryState, FILE_SLOTS, SOON_DAYS, type SlotState } from "./documents";

export const CAR_PAPERS = ["registration", "insurance", "inspection", "permit"] as const;
export type CarPaperKey = (typeof CAR_PAPERS)[number];

export interface PaperRow {
  key: string;
  owner: "driver" | "car" | "company";
  ownerId: string;
  name: string;
  nameAr: string | null;
  company: string;
  photoId: string | null;
  car: { body: string; color: string | null } | null;
  /** A document type, one of the car papers, or the company's transport licence. */
  paper: DocumentType | CarPaperKey | "tga";
  number: string | null;
  issued: string | null;
  expires: string | null;
  state: SlotState;
  daysLeft: number | null;
  verified: boolean;
  /** The stored document, when there is one to look at or to renew. */
  doc: { id: string; notes: string | null; front: { id: string; pdf: boolean } | null; back: { id: string; pdf: boolean } | null } | null;
}

/** The state of a paper that has no document type of its own. */
export const dateState = (d: Date | null, today = todayUTC()): SlotState => (!d ? "missing" : daysBetween(today, d) < 0 ? "expired" : daysBetween(today, d) <= SOON_DAYS ? "soon" : "valid");

const RANK: Record<SlotState, number> = { expired: 0, soon: 1, missing: 2, absent: 3, valid: 4, not_applicable: 5 };

/** Every paper of the drivers who work, of the cars in use and of the companies. The nearest expiry comes first. */
export async function loadPapers(user: CurrentUser): Promise<PaperRow[]> {
  const organizationId = user.organizationId;
  const today = todayUTC();
  const file = { select: { id: true, mimeType: true } } as const;
  const [drivers, cars, companies] = await Promise.all([
    db.driver.findMany({
      where: { company: { organizationId }, status: { not: "EXITED" } },
      select: {
        id: true, fullNameEn: true, fullNameAr: true, photoFileId: true, iqamaNumber: true, passportNumber: true, company: { select: { code: true } },
        documents: { where: { replacedAt: null, type: { not: "PHOTO" } }, include: { file, backFile: file } },
      },
    }),
    db.vehicle.findMany({ where: { company: { organizationId }, status: { not: "SOLD" } }, include: { company: { select: { code: true } } } }),
    db.company.findMany({ where: { organizationId } }),
  ]);
  const view = (f: { id: string; mimeType: string } | null) => (f ? { id: f.id, pdf: f.mimeType === "application/pdf" } : null);
  const left = (d: Date | null) => (d ? daysBetween(today, d) : null);
  const rows: PaperRow[] = [];
  for (const d of drivers) {
    const base = { owner: "driver" as const, ownerId: d.id, name: d.fullNameEn, nameAr: d.fullNameAr, company: d.company.code, photoId: d.photoFileId, car: null };
    for (const x of d.documents) {
      rows.push({
        ...base, key: x.id, paper: x.type, number: x.number ?? (x.type === "IQAMA" ? d.iqamaNumber : x.type === "PASSPORT" ? d.passportNumber : null),
        issued: x.issueDate ? isoDay(x.issueDate) : null, expires: x.expiryDate ? isoDay(x.expiryDate) : null, state: expiryState(x.type, x.expiryDate, today), daysLeft: EXPIRING_TYPES.includes(x.type) ? left(x.expiryDate) : null,
        verified: x.verified, doc: { id: x.id, notes: x.notes, front: view(x.file), back: view(x.backFile) },
      });
    }
    for (const s of FILE_SLOTS) {
      if (s.required && !d.documents.some((x) => s.types.includes(x.type))) {
        rows.push({ ...base, key: `${d.id}-${s.key}`, paper: s.types[0], number: null, issued: null, expires: null, state: "absent", daysLeft: null, verified: false, doc: null });
      }
    }
  }
  for (const v of cars) {
    const base = { owner: "car" as const, ownerId: v.id, name: v.plateNumber, nameAr: null, company: v.company.code, photoId: null, car: { body: v.bodyType, color: v.color }, issued: null, verified: true, doc: null };
    for (const [paper, date, number] of [["registration", v.registrationExpiry, v.registrationSerial], ["insurance", v.insuranceExpiry, v.insurancePolicy], ["inspection", v.inspectionExpiry, null], ["permit", v.permitExpiry, null]] as const) {
      if (!date && (paper === "inspection" || paper === "permit")) continue; // not every car needs these
      rows.push({ ...base, key: `${v.id}-${paper}`, paper, number, expires: date ? isoDay(date) : null, state: dateState(date, today), daysLeft: left(date) });
    }
  }
  for (const c of companies) {
    if (!c.tgaLicenseNumber && !c.tgaLicenseExpiry) continue;
    rows.push({
      key: `${c.id}-tga`, owner: "company", ownerId: c.id, name: c.nameEn, nameAr: c.nameAr, company: c.code, photoId: null, car: null, paper: "tga", number: c.tgaLicenseNumber, issued: null,
      expires: c.tgaLicenseExpiry ? isoDay(c.tgaLicenseExpiry) : null, state: dateState(c.tgaLicenseExpiry, today), daysLeft: left(c.tgaLicenseExpiry), verified: true, doc: null,
    });
  }
  return rows.sort((a, b) => RANK[a.state] - RANK[b.state] || (a.expires ?? "9").localeCompare(b.expires ?? "9") || a.name.localeCompare(b.name));
}
