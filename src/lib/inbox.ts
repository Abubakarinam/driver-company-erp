import "server-only";
import { db } from "./db";
import type { CurrentUser } from "./auth";
import { currentPeriod, todayUTC } from "./dates";

export type InboxItem =
  | { kind: "confirm"; id: string; from: string; amount: number; period: string; note: string | null; at: string }
  | { kind: "request"; id: string; who: string; whoPhoto: string | null; amount: number; note: string | null; at: string }
  | { kind: "rejected"; id: string; who: string; whoId: string; amount: number; note: string | null; at: string }
  | { kind: "counted"; boxId: string; who: string; whoPhoto: string | null; period: string; counted: number; difference: number; at: string }
  | { kind: "late"; boxId: string; period: string }
  | { kind: "payroll"; runId: string; period: string }
  | { kind: "papers"; count: number; names: string[]; more: number }
  | { kind: "review"; count: number };

/** Everything that waits for this person, worked out from the data itself. Nothing has to be marked as read. */
export async function loadInbox(user: CurrentUser): Promise<InboxItem[]> {
  const organizationId = user.organizationId;
  const working = { company: { organizationId }, status: { not: "EXITED" as const } };
  const seesPapers = user.can("documents.edit");
  const past = { lt: todayUTC() };
  const [handovers, boxes, drafts, papers, review, cars, licences] = await Promise.all([
    db.cashHandover.findMany({
      where: {
        organizationId,
        OR: [
          { status: "PENDING", toUserId: user.id },
          ...(user.can("cash.give") ? [{ status: "REQUESTED" as const }, { status: "REJECTED" as const, fromUserId: user.id, answeredAt: { gt: new Date(Date.now() - 7 * 86_400_000) } }] : []),
        ],
      },
      include: { box: { select: { period: true } }, fromUser: { select: { name: true } }, toUser: { select: { id: true, name: true, photoFileId: true } } },
      orderBy: { createdAt: "asc" },
    }),
    db.cashBox.findMany({
      where: {
        organizationId,
        OR: [
          ...(user.can("cash.give") ? [{ status: "COUNTED" as const }] : []),
          { status: "OPEN", holderId: user.id, period: { lt: currentPeriod() } },
        ],
      },
      include: { holder: { select: { id: true, name: true, photoFileId: true } } },
      orderBy: { period: "asc" },
    }),
    user.can("payroll.edit") ? db.payrollRun.findMany({ where: { company: { organizationId }, status: "DRAFT" }, select: { id: true, period: true }, orderBy: { period: "asc" } }) : [],
    seesPapers ? db.driverDocument.findMany({
      where: { replacedAt: null, expiryDate: past, driver: working, type: { notIn: ["PHOTO", "OTHER"] } },
      select: { driver: { select: { fullNameEn: true } } }, orderBy: { expiryDate: "desc" },
    }) : [],
    user.can("drivers.edit") ? db.driver.count({ where: { ...working, needsReview: true } }) : 0,
    seesPapers ? db.vehicle.findMany({
      where: { company: { organizationId }, status: { not: "SOLD" }, OR: [{ registrationExpiry: past }, { insuranceExpiry: past }, { inspectionExpiry: past }, { permitExpiry: past }] }, select: { plateNumber: true, registrationExpiry: true, insuranceExpiry: true, inspectionExpiry: true, permitExpiry: true },
    }) : [],
    seesPapers ? db.company.findMany({ where: { organizationId, tgaLicenseExpiry: past }, select: { nameEn: true } }) : [],
  ]);

  const items: InboxItem[] = [];
  for (const h of handovers) {
    const base = { id: h.id, amount: Number(h.amount), note: h.note, at: h.createdAt.toISOString() };
    if (h.status === "PENDING") items.push({ kind: "confirm", ...base, from: h.fromUser?.name ?? "", period: h.box.period });
    else if (h.status === "REQUESTED") items.push({ kind: "request", ...base, who: h.toUser.name, whoPhoto: h.toUser.photoFileId });
    else if (!handovers.some((x) => x.toUserId === h.toUserId && x.createdAt > h.createdAt)) items.push({ kind: "rejected", ...base, note: h.answerNote, who: h.toUser.name, whoId: h.toUser.id });
  }
  for (const b of boxes) {
    if (b.status === "COUNTED") {
      items.push({
        kind: "counted", boxId: b.id, who: b.holder.name, whoPhoto: b.holder.photoFileId, period: b.period,
        counted: Number(b.countedAmount), difference: Number(b.difference), at: (b.countedAt ?? b.createdAt).toISOString(),
      });
    } else items.push({ kind: "late", boxId: b.id, period: b.period });
  }
  for (const r of drafts) items.push({ kind: "payroll", runId: r.id, period: r.period });
  const now = todayUTC();
  const count = papers.length + licences.length + cars.reduce((a, c) => a + [c.registrationExpiry, c.insuranceExpiry, c.inspectionExpiry, c.permitExpiry].filter((d) => d && d < now).length, 0);
  const names = [...new Set([...licences.map((c) => c.nameEn), ...papers.map((p) => p.driver.fullNameEn), ...cars.map((c) => c.plateNumber)])];
  if (count) items.push({ kind: "papers", count, names: names.slice(0, 3), more: Math.max(0, names.length - 3) });
  if (review) items.push({ kind: "review", count: review });
  return items;
}

export const riyadhHour = () => Number(new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Riyadh", hour: "2-digit", hourCycle: "h23" }).format(new Date()));
