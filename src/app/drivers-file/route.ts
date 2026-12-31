import { NextResponse, type NextRequest } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { driverTemplate } from "@/lib/drivers/import";
import { loadLists } from "@/lib/lists-db";
import { numberList } from "@/lib/salary/write";

/** The ready-made Excel for adding many drivers, and the list of names with their Driver Numbers. */
export async function GET(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return new NextResponse("Unauthorized", { status: 401 });
  if (!user.can("drivers.edit")) return new NextResponse("Not allowed", { status: 403 });
  const organizationId = user.organizationId;
  const send = (bytes: Buffer, name: string) => new NextResponse(new Uint8Array(bytes), {
    headers: { "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "Content-Disposition": `attachment; filename="${name}"`, "Cache-Control": "no-store" },
  });
  if (req.nextUrl.searchParams.get("kind") === "numbers") {
    const drivers = await db.driver.findMany({ where: { company: { organizationId }, status: { not: "EXITED" } }, orderBy: { number: "asc" }, include: { platformAccounts: { where: { status: "ACTIVE" }, select: { externalId: true } }, accountUses: { where: { endDate: null }, select: { account: { select: { externalId: true } } } } } });
    return send(await numberList(drivers.map((d) => ({ number: d.number, name: d.fullNameEn, account: null, courierId: d.accountUses[0]?.account.externalId ?? d.platformAccounts[0]?.externalId ?? null, kind: d.kind === "KAFALA" ? "Kafala" : "Freelancer", owes: null }))), "Driver Numbers.xlsx");
  }
  const [lists, apps, companies] = await Promise.all([
    loadLists(organizationId), db.platform.findMany({ where: { organizationId }, orderBy: { name: "asc" }, select: { name: true } }), db.company.findMany({ where: { organizationId }, orderBy: { code: "asc" }, select: { code: true } }),
  ]);
  return send(await driverTemplate({ own: lists.DRIVER_FIELD.filter((x) => x.on).map((x) => x.en), apps: apps.map((a) => a.name), companies: companies.map((x) => x.code) }), "Drivers to add.xlsx");
}
