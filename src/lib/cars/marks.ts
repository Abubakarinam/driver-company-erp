/** Shapes of what is written down at a handover. Safe in the browser. */
import type { Zone } from "../draw/views";

export const MARK_KINDS = ["SCRATCH", "DENT", "CRACK", "BROKEN", "PAINT", "RUST", "MISSING"] as const;
export type MarkKind = (typeof MARK_KINDS)[number];
export const MARK_SIZES = ["S", "M", "L"] as const;
export type MarkSize = (typeof MARK_SIZES)[number];
/** x and y are parts of the drawing, 0 to 1. The id stays the same from one handover to the next. */
export interface Mark { id: string; zone: Zone; x: number; y: number; kind: MarkKind; size: MarkSize; note: string | null; since: string | null }

export const PART_STATES = ["GOOD", "MINOR", "DAMAGED"] as const;
export interface PartState { key: string; label: string; labelAr: string; state: (typeof PART_STATES)[number] }
export interface ItemState { key: string; label: string; labelAr: string; ok: boolean }
export interface Shot { id: string; slot: string | null; label: string | null; labelAr: string | null }

export const CLEAN = ["CLEAN", "NORMAL", "DIRTY"] as const;
export const PURPOSES = ["WORK", "REPLACEMENT", "TRIAL", "OTHER"] as const;

/** What the car looked like the last time somebody looked at it. */
export interface LastState { marks: Mark[]; km: number | null; fuel: number | null; clean: string | null; items: ItemState[]; parts: PartState[]; at: string | null; photos: Shot[]; place: string | null }

/** Marks that were not there before. */
export const newMarks = (before: Mark[], now: Mark[]) => now.filter((m) => !before.some((b) => b.id === m.id));
