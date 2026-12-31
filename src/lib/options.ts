import "server-only";
import { db } from "./db";
import type { CurrentUser } from "./auth";
import { cashInHand } from "./cash";
import { currentPeriod } from "./dates";
import { dueFor, getBalancesFor } from "./ledger";
import { driverNumber } from "./driver-number";
import { isoDay } from "./dates";
import { loadLists } from "./lists-db";
import { can } from "./rights";

/** What the quick forms choose from. Loaded when a form is opened, so every page stays light. */
export async function loadOptions(user: CurrentUser) {
  const organizationId = user.organizationId;
  const money = user.can("money.view");
  const [drivers, cars, loans, people, companies, platforms, left, former, lists, org, staff] = await Promise.all([
    db.driver.findMany({
      where: { company: { organizationId }, status: { not: "EXITED" } },
      orderBy: { fullNameEn: "asc" },
      select: {
        id: true, number: true, kind: true, fullNameEn: true, fullNameAr: true, photoFileId: true, iqamaNumber: true, iqamaLast4: true, phone: true, companyId: true, status: true,
        company: { select: { code: true } },
        vehicleAssignments: { where: { endDate: null }, select: { vehicle: { select: { plateNumber: true } } } },
        documents: { where: { type: "IQAMA", replacedAt: null, expiryDate: { not: null } }, orderBy: { createdAt: "desc" }, take: 1, select: { expiryDate: true } },
      },
    }),
    db.vehicle.findMany({
      where: { company: { organizationId }, status: { not: "SOLD" } },
      orderBy: { plateNumber: "asc" },
      select: {
        id: true, plateNumber: true, make: true, model: true, color: true, bodyType: true, status: true, dailyRent: true, companyId: true,
        assignments: { where: { endDate: null }, select: { id: true, driver: { select: { id: true, fullNameEn: true } } } },
      },
    }),
    money ? db.loan.findMany({
      where: { company: { organizationId }, status: "ACTIVE" },
      select: { id: true, driverId: true, type: true, transactions: { where: { account: "LOAN" }, select: { amount: true } } },
    }) : [],
    user.can("cash.give") ? db.user.findMany({
      where: { organizationId, active: true }, orderBy: { name: "asc" },
      select: { id: true, name: true, role: true, rights: true, customRights: true, photoFileId: true },
    }) : [],
    db.company.findMany({ where: { organizationId }, orderBy: { code: "asc" }, select: { id: true, code: true, nameEn: true, nameAr: true } }),
    db.platform.findMany({ where: { organizationId }, orderBy: { name: "asc" }, select: { id: true, name: true } }),
    user.can("cash.hold") ? cashInHand(user.id) : null,
    db.driver.findMany({
      where: { company: { organizationId }, status: "EXITED" }, orderBy: { fullNameEn: "asc" },
      select: { id: true, number: true, kind: true, fullNameEn: true, fullNameAr: true, photoFileId: true, iqamaNumber: true, iqamaLast4: true, phone: true, company: { select: { code: true } } },
    }),
    loadLists(organizationId),
    db.organization.findUniqueOrThrow({ where: { id: organizationId }, select: { feePrices: true, iqamaMonths: true } }),
    db.user.findMany({ where: { organizationId, active: true }, orderBy: { name: "asc" }, select: { id: true, name: true } }),
  ]);
  const balances = money ? await getBalancesFor(drivers.map((d) => d.id)) : null;
  const due = balances ? await dueFor(drivers.map((d) => d.id), balances) : null;
  const inHand = await Promise.all(people.map((p) => cashInHand(p.id)));

  return {
    period: currentPeriod(),
    drivers: drivers.map((d) => ({
      id: d.id, number: driverNumber(d.number), kind: d.kind, name: d.fullNameEn, nameAr: d.fullNameAr, photoId: d.photoFileId, iqama: d.iqamaNumber ?? d.iqamaLast4, phone: d.phone, company: d.company.code, companyId: d.companyId,
      car: d.vehicleAssignments[0]?.vehicle.plateNumber ?? null,
      iqamaEnds: d.documents[0]?.expiryDate ? isoDay(d.documents[0].expiryDate) : null,
      net: balances ? Number(balances.get(d.id)!.net) : null,
      pay: due ? Number(due.get(d.id)!.pay) : null,
    })),
    /** People who left. Search still finds them, forms do not offer them. */
    former: former.map((d) => ({ id: d.id, number: driverNumber(d.number), kind: d.kind, name: d.fullNameEn, nameAr: d.fullNameAr, photoId: d.photoFileId, iqama: d.iqamaNumber ?? d.iqamaLast4, phone: d.phone, company: d.company.code })),
    cars: cars.map((v) => ({
      id: v.id, plate: v.plateNumber, title: [v.make, v.model].filter(Boolean).join(" "), color: v.color, body: v.bodyType, status: v.status, companyId: v.companyId,
      rent: v.dailyRent ? Number(v.dailyRent) : null,
      driver: v.assignments[0]?.driver ? { id: v.assignments[0].driver.id, name: v.assignments[0].driver.fullNameEn } : null,
    })),
    loans: loans.map((l) => ({ id: l.id, driverId: l.driverId, type: l.type, left: -l.transactions.reduce((a, t) => a + Number(t.amount), 0) })),
    people: people.map((p, i) => ({ id: p.id, name: p.name, role: p.role, photoId: p.photoFileId, holds: can(p, "cash.hold"), left: Number(inHand[i]) })),
    companies: companies.map((c) => ({ id: c.id, code: c.code, name: c.nameEn, nameAr: c.nameAr })),
    platforms,
    lists,
    staff,
    prices: (org.feePrices ?? {}) as Record<string, number>,
    iqamaMonths: org.iqamaMonths,
    /** Cash in the person's own box. Null when this account keeps no petty cash. */
    left: left === null ? null : Number(left),
  };
}

export type Options = Awaited<ReturnType<typeof loadOptions>>;
