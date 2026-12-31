import "server-only";
import type { CashBoxStatus, CashEntryKind, CashHandoverStatus, PaymentMethod } from "@prisma/client";
import type { CurrentUser } from "../auth";
import { currentPeriod, isoDay } from "../dates";
import { db } from "../db";
import { loadLists } from "../lists-db";
import { cashInHand, loadTotals } from ".";
import { GROUP_OF, type SpendGroup } from "./totals";

export interface HandoverView {
  id: string;
  status: CashHandoverStatus;
  amount: number;
  period: string;
  date: string;
  at: string;
  answeredAt: string | null;
  method: PaymentMethod;
  note: string | null;
  answerNote: string | null;
  from: string | null;
  to: { id: string; name: string; photoId: string | null };
}

export interface EntryView {
  id: string;
  kind: CashEntryKind;
  group: SpendGroup | null;
  category: string | null;
  /** The name of an own office category. */
  own: { en: string; ar: string } | null;
  amount: number;
  date: string;
  description: string | null;
  driver: { id: string; name: string; nameAr: string | null; photoId: string | null } | null;
  car: { id: string; plate: string; body: string; color: string | null } | null;
  file: { id: string; pdf: boolean } | null;
  by: string | null;
  /** Why it was undone, when it was. */
  undone: string | null;
}

export interface HolderView {
  id: string;
  name: string;
  role: string;
  photoId: string | null;
  boxId: string;
  left: number;
  waiting: number;
  toClose: number;
}

export interface BoxView {
  id: string;
  period: string;
  status: CashBoxStatus;
  holder: { id: string; name: string; photoId: string | null };
  mine: boolean;
  totals: Record<"opening" | "given" | "waiting" | "paidBack" | "spent" | "returned" | "difference" | "left", number> & { groups: Record<SpendGroup, number> };
  entries: EntryView[];
  handovers: HandoverView[];
  months: { id: string; period: string; status: CashBoxStatus }[];
  counted: { amount: number; difference: number; comment: string | null; notes: Record<string, number>; at: string; leftover: "KEEP" | "RETURN" } | null;
  closed: { by: string; at: string } | null;
  /** The month can only be closed after the months before it. */
  earlierOpen: string | null;
  canReturn: boolean;
}

const handoverInclude = {
  box: { select: { period: true } }, fromUser: { select: { name: true } }, toUser: { select: { id: true, name: true, photoFileId: true } },
} as const;

type HandoverRow = Awaited<ReturnType<typeof readHandovers>>[number];
const readHandovers = (where: object) => db.cashHandover.findMany({ where, include: handoverInclude, orderBy: { createdAt: "desc" } });

const handover = (h: HandoverRow): HandoverView => ({
  id: h.id, status: h.status, amount: Number(h.amount), period: h.box.period, date: isoDay(h.date), at: h.createdAt.toISOString(), answeredAt: h.answeredAt?.toISOString() ?? null,
  method: h.method, note: h.note, answerNote: h.answerNote, from: h.fromUser?.name ?? null, to: { id: h.toUser.id, name: h.toUser.name, photoId: h.toUser.photoFileId },
});

/** Everybody who keeps petty cash, with what each has in hand now. */
export async function loadHolders(organizationId: string): Promise<HolderView[]> {
  const people = await db.user.findMany({
    where: { organizationId, cashBoxes: { some: {} } },
    include: { cashBoxes: { orderBy: { period: "desc" }, select: { id: true, period: true, status: true } }, cashReceived: { where: { status: "PENDING" }, select: { amount: true } } },
  });
  const now = currentPeriod();
  const rows = await Promise.all(people.map(async (p) => ({
    id: p.id, name: p.name, role: p.role as string, photoId: p.photoFileId,
    boxId: (p.cashBoxes.find((b) => b.period <= now) ?? p.cashBoxes[0]).id,
    left: Number(await cashInHand(p.id)), waiting: p.cashReceived.reduce((a, h) => a + Number(h.amount), 0),
    toClose: p.cashBoxes.filter((b) => b.status === "COUNTED").length,
    months: p.cashBoxes.length,
  })));
  // The person who keeps the main petty cash comes first.
  return rows.sort((a, b) => Number(b.role === "ACCOUNTANT") - Number(a.role === "ACCOUNTANT") || b.months - a.months || b.left - a.left);
}

export async function loadBox(user: CurrentUser, boxId: string): Promise<BoxView | null> {
  const box = await db.cashBox.findFirst({
    where: { id: boxId, organizationId: user.organizationId },
    include: {
      holder: { select: { id: true, name: true, photoFileId: true, cashBoxes: { orderBy: { period: "desc" }, select: { id: true, period: true, status: true } } } },
      closedBy: { select: { name: true } },
      entries: {
        orderBy: [{ date: "desc" }, { createdAt: "desc" }],
        include: {
          driver: { select: { id: true, fullNameEn: true, fullNameAr: true, photoFileId: true } }, vehicle: { select: { id: true, plateNumber: true, bodyType: true, color: true } },
          file: { select: { id: true, mimeType: true } }, createdBy: { select: { name: true } }, reversedBy: { select: { description: true } },
        },
      },
    },
  });
  if (!box) return null;
  const mine = box.holderId === user.id;
  if (!mine && !user.can("cash.give") && !user.can("money.view")) return null;

  const later = { holderId: box.holderId, period: { gt: box.period } };
  const [t, handovers, laterMoves, laterCash] = await Promise.all([
    loadTotals(box.id), readHandovers({ boxId: box.id }), db.cashEntry.count({ where: { box: later } }), db.cashHandover.count({ where: { box: later, status: "CONFIRMED" } }),
  ]);
  const lists = await loadLists(user.organizationId);
  const n = Number;
  return {
    id: box.id, period: box.period, status: box.status, mine,
    holder: { id: box.holder.id, name: box.holder.name, photoId: box.holder.photoFileId },
    totals: {
      opening: n(t.opening), given: n(t.given), waiting: n(t.waiting), paidBack: n(t.paidBack), spent: n(t.spent), returned: n(t.returned), difference: n(t.difference), left: n(t.left),
      groups: { drivers: n(t.groups.drivers), salaries: n(t.groups.salaries), office: n(t.groups.office), cars: n(t.groups.cars) },
    },
    // Reversals are shown on the entry they undo, not as a line of their own.
    entries: box.entries.filter((e) => e.kind !== "REVERSAL").map((e) => ({
      id: e.id, kind: e.kind, group: GROUP_OF[e.kind] ?? null, category: e.category, own: (e.kind === "OFFICE" && lists.OFFICE.find((x) => x.own && x.key === e.category)) || null, amount: n(e.amount), date: isoDay(e.date), description: e.description,
      driver: e.driver ? { id: e.driver.id, name: e.driver.fullNameEn, nameAr: e.driver.fullNameAr, photoId: e.driver.photoFileId } : null,
      car: e.vehicle ? { id: e.vehicle.id, plate: e.vehicle.plateNumber, body: e.vehicle.bodyType, color: e.vehicle.color } : null,
      file: e.file ? { id: e.file.id, pdf: e.file.mimeType === "application/pdf" } : null,
      by: e.createdBy?.name ?? null, undone: e.reversedBy ? (e.reversedBy.description ?? "") : null,
    })),
    handovers: handovers.map(handover),
    months: box.holder.cashBoxes,
    counted: box.status !== "OPEN" && box.countedAmount ? {
      amount: n(box.countedAmount), difference: n(box.difference), comment: box.countComment, notes: (box.countNotes ?? {}) as Record<string, number>,
      at: (box.countedAt ?? box.createdAt).toISOString(), leftover: box.leftover === "RETURN" ? "RETURN" : "KEEP",
    } : null,
    closed: box.status === "CLOSED" && box.closedAt ? { by: box.closedBy?.name ?? "", at: box.closedAt.toISOString() } : null,
    earlierOpen: box.holder.cashBoxes.filter((b) => b.period < box.period && b.status !== "CLOSED").map((b) => b.period).sort()[0] ?? null,
    canReturn: laterMoves + laterCash === 0,
  };
}

/** Which box to open first: the one asked for, then the person's own, then the main one. */
export async function pickBox(user: CurrentUser, asked: string | undefined, holders: HolderView[]): Promise<string | null> {
  if (asked) return asked;
  const own = holders.find((h) => h.id === user.id);
  if (own) return own.boxId;
  return user.can("cash.give") || user.can("money.view") ? (holders[0]?.boxId ?? null) : null;
}

/** Cash waiting for this person, and requests waiting for a manager. */
export async function loadWaiting(user: CurrentUser) {
  const base = { organizationId: user.organizationId };
  const [mine, requests, ownRequests, rejected] = await Promise.all([
    readHandovers({ ...base, toUserId: user.id, status: "PENDING" }),
    user.can("cash.give") ? readHandovers({ ...base, status: "REQUESTED" }) : [],
    readHandovers({ ...base, toUserId: user.id, status: "REQUESTED" }),
    user.can("cash.give") ? readHandovers({ ...base, status: "REJECTED", fromUserId: user.id, answeredAt: { gt: new Date(Date.now() - 7 * 86_400_000) } }) : [],
  ]);
  return { mine: mine.map(handover), requests: requests.map(handover), ownRequests: ownRequests.map(handover), rejected: rejected.map(handover) };
}

/** Short summary of the main petty cash for Home. */
export async function loadCashSummary(user: CurrentUser) {
  const holders = await loadHolders(user.organizationId);
  const id = await pickBox(user, undefined, holders);
  return id ? loadBox(user, id) : null;
}

