import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { lastState } from "@/lib/cars";
import { db } from "@/lib/db";

/** How a car was the last time, so a new handover starts from there. */
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return new NextResponse(null, { status: 401 });
  const v = await db.vehicle.findFirst({ where: { id: (await params).id, company: { organizationId: user.organizationId } }, select: { id: true, assignments: { where: { endDate: null }, take: 1, select: { handovers: { where: { kind: "GIVEN" }, take: 1, select: { items: true, odometerKm: true, marks: true } } } } } });
  if (!v) return new NextResponse(null, { status: 404 });
  const given = v.assignments[0]?.handovers[0];
  return NextResponse.json({ ...(await lastState(db, v.id)), given: given ? { items: given.items ?? [], km: given.odometerKm, marks: given.marks ?? [] } : null }, { headers: { "Cache-Control": "private, no-store" } });
}
