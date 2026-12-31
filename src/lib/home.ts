import "server-only";
import type { CurrentUser } from "./auth";
import { db } from "./db";
import { carBrief } from "./drivers/view";

/** The last times a car changed hands. */
export async function loadLastHandovers(user: CurrentUser, take = 4) {
  const rows = await db.vehicleHandover.findMany({
    where: { kind: { in: ["GIVEN", "RETURNED"] }, assignment: { vehicle: { company: { organizationId: user.organizationId } } } },
    orderBy: { at: "desc" }, take,
    include: { assignment: { include: { vehicle: true, driver: { select: { id: true, fullNameEn: true, fullNameAr: true, photoFileId: true } } } } },
  });
  return rows.map((h) => ({
    id: h.id, given: h.kind === "GIVEN", at: h.at.toISOString(), car: carBrief(h.assignment.vehicle),
    driver: { name: h.assignment.driver.fullNameEn, nameAr: h.assignment.driver.fullNameAr, photoId: h.assignment.driver.photoFileId },
  }));
}
