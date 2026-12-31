import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { loadSlip } from "@/lib/salary/view";
import { Slip } from "@/components/salary/slip";

export const metadata = { title: "Salary slips" };

/** All slips of one sheet, one page for each driver. */
export default async function SlipsPrint({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser("money.view");
  const s = await db.salarySheet.findFirst({ where: { id: (await params).id, organizationId: user.organizationId, status: "POSTED" }, select: { lines: { orderBy: { driver: { number: "asc" } }, select: { id: true } } } });
  if (!s) notFound();
  const all = await Promise.all(s.lines.map((l) => loadSlip(user, l.id)));
  return <>{all.map((l) => (l ? <div key={l.id} className="break-after-page [&:not(:first-child)_.no-print]:hidden"><Slip l={l} user={user} /></div> : null))}</>;
}
