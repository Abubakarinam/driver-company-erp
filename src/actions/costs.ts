"use server";

import type { Prisma } from "@prisma/client";
import { amount, day, flag, oneOf, opt, optAmount, optDay, run, str, type Context, type Result } from "@/lib/actions";
import { audit } from "@/lib/audit";
import { addMonths, currentPeriod, isValidPeriod, todayUTC } from "@/lib/dates";
import { db } from "@/lib/db";
import { UserError } from "@/lib/errors";
import { fill } from "@/lib/format";
import { addCost, voidCost } from "@/lib/costs";
import { costKind, PLANS } from "@/lib/costs/kinds";
import { closeMove, JOIN_WAYS, LEAVE_WAYS, startMove, tickTask } from "@/lib/costs/moves";
import { driverIn, recordCharge } from "@/lib/ledger";
import { mergeList, nameIn, wordOf } from "@/lib/lists";
import { D } from "@/lib/money";
import { saveUpload } from "@/lib/storage";

const actor = (c: Context) => ({ ...c.actor, name: c.user.name, canGive: c.user.can("cash.give") });

export async function addCostAction(fd: FormData): Promise<Result> {
  return run("money.edit", async (c) => {
    const type = str(fd, "type");
    const own = mergeList("COST", await db.listItem.findMany({ where: { organizationId: c.actor.organizationId, list: "COST" } })).find((x) => x.key === type);
    const kind = costKind(type);
    if (!kind && !own) throw new UserError("categoryRequired");
    const text = opt(fd, "what");
    if (type === "OTHER" && !text) throw new UserError("describeIt");
    const label = [kind ? (type === "OTHER" ? null : wordOf(kind, c.locale)) : wordOf(own!, c.locale), text].filter(Boolean).join(": ");
    const from = oneOf(fd, "from", ["BANK_TRANSFER", "CASH", "BOX"] as const, "BANK_TRANSFER");
    if (from === "BOX" && !c.user.can("cash.hold")) throw new UserError("denied");
    const first = opt(fd, "firstPeriod");
    if (first && !isValidPeriod(first)) throw new UserError("payrollNoMonth");
    const months = Number.parseInt(str(fd, "months"), 10);
    const [file, agreement] = [await saveUpload(c.actor.organizationId, fd.get("receipt")), await saveUpload(c.actor.organizationId, fd.get("agreement"))];
    await db.$transaction((tx) => addCost(tx, actor(c), {
      driverId: str(fd, "driverId"), type, label, date: day(fd, "date"), total: amount(fd), driverPart: optAmount(fd, "driverPart") ?? D(0), otherPart: optAmount(fd, "otherPart") ?? D(0), otherName: opt(fd, "otherName"),
      plan: oneOf(fd, "plan", PLANS, "ONCE"), months: Number.isFinite(months) ? Math.min(60, Math.max(1, months)) : 1, firstPeriod: first, from, reference: opt(fd, "reference"), coversFrom: optDay(fd, "coversFrom"), coversTo: optDay(fd, "coversTo"),
      fileId: file?.id, agreementId: agreement?.id, note: opt(fd, "note"), moveId: opt(fd, "moveId"), updateIqama: flag(fd, "updateIqama") && type === "IQAMA",
    }), { timeout: 30_000 });
    return { message: fill(c.t.costs.done.added, { what: label }) };
  });
}

export async function voidCostAction(fd: FormData): Promise<Result> {
  return run("money.edit", async (c) => {
    await voidCost(actor(c), str(fd, "id"), str(fd, "reason"));
    return { message: c.t.costs.done.undone };
  });
}

export async function startMoveAction(fd: FormData): Promise<Result> {
  return run("drivers.edit", async (c) => {
    const kind = oneOf(fd, "kind", ["JOIN", "LEAVE"] as const);
    const no = Number.parseInt(str(fd, "transferNo"), 10);
    await startMove(actor(c), {
      driverId: str(fd, "driverId"), kind, way: oneOf(fd, "way", kind === "JOIN" ? JOIN_WAYS : LEAVE_WAYS), date: day(fd, "date"), otherCompany: opt(fd, "otherCompany"), reference: opt(fd, "reference"),
      transferNo: Number.isFinite(no) ? no : null, iqamaExpiry: optDay(fd, "iqamaExpiry"), note: opt(fd, "note"),
    });
    return { message: c.t.costs.done.moveStarted };
  });
}

export async function tickTaskAction(moveId: string, key: string, on: boolean): Promise<Result> {
  return run("drivers.edit", async (c) => { await tickTask(actor(c), String(moveId), String(key), Boolean(on)); });
}

export async function closeMoveAction(fd: FormData): Promise<Result> {
  return run("drivers.edit", async (c) => {
    await closeMove(actor(c), str(fd, "id"));
    return { message: c.t.costs.done.moveClosed };
  });
}

// ─── Things given to a driver ───────────────────────────────────────────────

export async function giveGearAction(fd: FormData): Promise<Result> {
  return run("drivers.edit", async (c) => {
    const list = mergeList("GEAR", await db.listItem.findMany({ where: { organizationId: c.actor.organizationId, list: "GEAR" } }));
    const keys = [...new Set(fd.getAll("item").map(String))].filter((k) => list.some((x) => x.key === k));
    if (!keys.length) throw new UserError("gearRequired");
    const givenAt = day(fd, "date");
    if (givenAt > todayUTC()) throw new UserError("dateInFuture");
    await db.$transaction(async (tx) => {
      const d = await driverIn(tx, str(fd, "driverId"), c.actor.organizationId);
      for (const key of keys) {
        const n = Number.parseInt(str(fd, `n:${key}`), 10);
        await tx.driverGear.create({ data: { driverId: d.id, item: key, label: nameIn(list, key, c.locale), quantity: Number.isFinite(n) && n > 0 ? Math.min(n, 99) : 1, serial: opt(fd, `s:${key}`), value: optAmount(fd, `v:${key}`), givenAt, givenBy: c.user.name, note: opt(fd, "note") } });
      }
      await audit(tx, { ...c.actor, action: "gear", entity: "Driver", entityId: d.id, data: { name: d.fullNameEn, what: keys.map((k) => nameIn(list, k, c.locale)).join(", ") } });
    });
    return { message: c.t.costs.done.gear };
  });
}

export async function returnGearAction(fd: FormData): Promise<Result> {
  return run("drivers.edit", async (c) => {
    const g = await db.driverGear.findFirst({ where: { id: str(fd, "id"), driver: { company: { organizationId: c.actor.organizationId } } }, include: { driver: true } });
    if (!g || g.returnedAt) throw new UserError("generic");
    const state = oneOf(fd, "state", ["GOOD", "DAMAGED", "LOST"] as const, "GOOD");
    const charge = flag(fd, "charge") && c.user.can("money.edit") ? optAmount(fd, "chargeAmount") : null;
    await db.$transaction(async (tx) => {
      await tx.driverGear.update({ where: { id: g.id }, data: { returnedAt: day(fd, "date"), returnedBy: c.user.name, returnState: state, returnNote: opt(fd, "note") } });
      if (charge) await recordCharge(tx, c.actor, { driverId: g.driverId, type: "ADJUSTMENT", direction: "debit", amount: charge, date: todayUTC(), description: g.label });
      await audit(tx, { ...c.actor, action: "gearBack", entity: "Driver", entityId: g.driverId, data: { name: g.driver.fullNameEn, what: g.label } });
    });
    return { message: c.t.costs.done.gearBack };
  });
}

// ─── Courier IDs used by somebody else ──────────────────────────────────────

/** Writes down who really works on a courier ID. It never decides who is paid. */
export async function useAccountAction(fd: FormData): Promise<Result> {
  return run("drivers.edit", async (c) => {
    const a = await db.platformAccount.findFirst({ where: { id: str(fd, "accountId"), company: { organizationId: c.actor.organizationId } }, include: { platform: true } });
    if (!a) throw new UserError("appIdRequired");
    await db.$transaction(async (tx) => {
      const d = await driverIn(tx, str(fd, "driverId"), c.actor.organizationId);
      await tx.accountUse.create({ data: { accountId: a.id, driverId: d.id, startDate: day(fd, "date"), note: opt(fd, "note"), createdBy: c.user.name } });
      await audit(tx, { ...c.actor, action: "use", entity: "AppAccount", entityId: d.id, data: { app: a.platform.name, name: d.fullNameEn } });
    });
    return { message: c.t.drivers.done.app };
  });
}

export async function endUseAction(id: string): Promise<Result> {
  return run("drivers.edit", async (c) => {
    const u = await db.accountUse.findFirst({ where: { id: String(id), driver: { company: { organizationId: c.actor.organizationId } } } });
    if (!u) throw new UserError("generic");
    const t = todayUTC();
    await db.accountUse.update({ where: { id: u.id }, data: { endDate: t < u.startDate ? u.startDate : t } });
    return { message: c.t.drivers.done.app };
  });
}

/** The company's own usual prices and how much iqama a new driver needs. */
export async function saveCostSettingsAction(fd: FormData): Promise<Result> {
  return run("settings.manage", async (c) => {
    const prices: Record<string, number> = {};
    for (const [k, v] of fd.entries()) if (k.startsWith("p:") && typeof v === "string" && v.trim()) prices[k.slice(2)] = Number((optAmount(fd, k) ?? D(0)).toFixed(2));
    const months = Math.min(12, Math.max(0, Number.parseInt(str(fd, "iqamaMonths"), 10) || 0));
    await db.organization.update({ where: { id: c.actor.organizationId }, data: { feePrices: prices as Prisma.InputJsonValue, iqamaMonths: months } });
    return { message: c.t.costs.done.saved };
  });
}

export async function nextMonths(): Promise<{ now: string; next: string }> {
  const now = currentPeriod();
  return { now, next: addMonths(now, 1) };
}
