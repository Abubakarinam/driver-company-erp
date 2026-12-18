import type { DocumentType } from "@prisma/client";
import { daysBetween, todayUTC } from "./dates";

export type ExpiryState = "expired" | "soon" | "valid" | "missing" | "not_applicable";

/** Documents that must carry an expiry date. */
export const EXPIRING_TYPES: DocumentType[] = [
  "IQAMA", "PASSPORT", "PRIVATE_LICENSE", "LIGHT_TRANSPORT_LICENSE", "LICENSE_UNCLASSIFIED",
  "TGA_DRIVER_CARD", "MEDICAL", "INSURANCE", "WORK_CONTRACT",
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

export const expiryBadge: Record<ExpiryState, string> = {
  expired: "bg-red-100 text-red-800",
  soon: "bg-amber-100 text-amber-800",
  valid: "bg-emerald-100 text-emerald-800",
  missing: "bg-slate-200 text-slate-700",
  not_applicable: "bg-slate-100 text-slate-500",
};
