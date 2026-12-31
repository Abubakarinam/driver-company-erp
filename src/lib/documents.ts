import type { DocumentType } from "@prisma/client";
import { daysBetween, todayUTC } from "./dates";

export type ExpiryState = "expired" | "soon" | "valid" | "missing" | "not_applicable";

/** Documents that must carry an expiry date. */
export const EXPIRING_TYPES: DocumentType[] = [
  "IQAMA", "PASSPORT", "PRIVATE_LICENSE", "LIGHT_TRANSPORT_LICENSE", "LICENSE_UNCLASSIFIED",
  "TGA_DRIVER_CARD", "MEDICAL", "INSURANCE", "WORK_CONTRACT",
];

export const DOC_TYPES: DocumentType[] = [
  "IQAMA", "PRIVATE_LICENSE", "LIGHT_TRANSPORT_LICENSE", "LICENSE_UNCLASSIFIED", "TGA_DRIVER_CARD", "PASSPORT",
  "WORK_CONTRACT", "MEDICAL", "INSURANCE", "PHOTO", "OTHER",
];

export const LICENCE_TYPES: DocumentType[] = ["PRIVATE_LICENSE", "LIGHT_TRANSPORT_LICENSE", "LICENSE_UNCLASSIFIED"];

/** The papers every driver file should hold, in the order they are shown. Any licence type fills the licence place. */
export const FILE_SLOTS: { key: string; types: DocumentType[]; required: boolean }[] = [
  { key: "IQAMA", types: ["IQAMA"], required: true },
  { key: "LICENCE", types: LICENCE_TYPES, required: true },
  { key: "TGA_DRIVER_CARD", types: ["TGA_DRIVER_CARD"], required: true },
  { key: "PASSPORT", types: ["PASSPORT"], required: false },
  { key: "WORK_CONTRACT", types: ["WORK_CONTRACT"], required: false },
  { key: "MEDICAL", types: ["MEDICAL"], required: false },
];

export const SOON_DAYS = 60;

export function expiryState(type: DocumentType, expiry: Date | null, today: Date = todayUTC()): ExpiryState {
  if (!EXPIRING_TYPES.includes(type)) return "not_applicable";
  if (!expiry) return "missing";
  const days = daysBetween(today, expiry);
  if (days < 0) return "expired";
  if (days <= SOON_DAYS) return "soon";
  return "valid";
}

export type SlotState = ExpiryState | "absent";

/** State of each place in a driver's file, for the small health bar and the profile. */
export function fileHealth(docs: { type: DocumentType; expiryDate: Date | null }[], today: Date = todayUTC()) {
  return FILE_SLOTS.map((slot) => {
    const doc = docs.find((d) => slot.types.includes(d.type));
    return { key: slot.key, required: slot.required, state: (doc ? expiryState(doc.type, doc.expiryDate, today) : "absent") as SlotState };
  });
}
