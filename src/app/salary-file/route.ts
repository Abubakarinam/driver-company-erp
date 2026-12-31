import { NextResponse, type NextRequest } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { addMonths, currentPeriod } from "@/lib/dates";
import { db } from "@/lib/db";
import { getBalancesFor } from "@/lib/ledger";
import type { Columns, Heading } from "@/lib/salary/read";
import { blankSheet, numberList, withNumbers } from "@/lib/salary/write";
import { readStoredFile } from "@/lib/storage";

/** Excel files for the company: the uploaded sheet with Driver Numbers, an empty sheet for the next month, and the list of all numbers. */
export async function GET(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return new NextResponse("Unauthorized", { status: 401 });
  if (!user.can("payroll.edit") && !user.can("money.view")) return new NextResponse("Not allowed", { status: 403 });
  const organizationId = user.organizationId;
  const q = req.nextUrl.searchParams;
  const send = (bytes: Buffer, name: string) => new NextResponse(new Uint8Array(bytes), {
    headers: { "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(name)}`, "Cache-Control": "no-store" },
  });

  if (q.get("kind") === "numbers") {
    const s = await db.salarySheet.findFirst({ where: { id: q.get("id") ?? "", organizationId }, include: { file: true, rows: { include: { driver: { select: { number: true } } } } } });
    if (!s?.file) return new NextResponse("Not found", { status: 404 });
    const bytes = await withNumbers(await readStoredFile(s.file.storageKey), { tabName: s.tabName, headerRow: s.headerRow, columns: s.columns as unknown as Columns, headers: s.headers as unknown as Heading[] }, s.rows.map((r) => ({ rowNo: r.rowNo, number: r.driver?.number ?? null })));
    return send(bytes, s.fileName.replace(/\.xlsx$/i, "") + " with Driver Numbers.xlsx");
  }

  const [drivers, last] = await Promise.all([
    db.driver.findMany({
      where: { company: { organizationId }, status: { not: "EXITED" } }, orderBy: { number: "asc" },
      include: { platformAccounts: { where: { status: "ACTIVE" }, select: { externalId: true } }, accountUses: { where: { endDate: null }, include: { account: { include: { driver: { select: { fullNameEn: true } } } } } } },
    }),
    db.salarySheet.findFirst({ where: { organizationId, status: { not: "CANCELLED" } }, orderBy: [{ period: "desc" }, { createdAt: "desc" }] }),
  ]);
  const owes = user.can("money.view") ? await getBalancesFor(drivers.map((d) => d.id)) : null;
  const rows = drivers.map((d) => {
    const use = d.accountUses[0]?.account;
    const net = owes ? Number(owes.get(d.id)!.net) : null;
    return { number: d.number, name: d.fullNameEn, account: use?.driver.fullNameEn ?? null, courierId: use?.externalId ?? d.platformAccounts[0]?.externalId ?? null, kind: d.kind === "KAFALA" ? "Kafala" : "Freelancer", owes: net !== null && net < 0 ? -net : null };
  });
  if (q.get("kind") === "list") return send(await numberList(rows), "Driver Numbers.xlsx");
  const period = last && last.period >= addMonths(currentPeriod(), -1) ? addMonths(last.period, 1) : currentPeriod();
  return send(await blankSheet(`Salary ${period}`, last ? { headers: last.headers as unknown as Heading[], columns: last.columns as unknown as Columns } : null, rows), `Salary ${period}.xlsx`);
}
