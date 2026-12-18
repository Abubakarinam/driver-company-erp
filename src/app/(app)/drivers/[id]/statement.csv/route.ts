import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { D } from "@/lib/money";

const esc = (v: unknown) => {
  const s = v == null ? "" : String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return new Response("Unauthorized", { status: 401 });
  const { id } = await params;
  const driver = await db.driver.findFirst({ where: { id, company: { organizationId: user.organizationId } } });
  if (!driver) return new Response("Not found", { status: 404 });
  const txs = await db.driverTransaction.findMany({ where: { driverId: id }, orderBy: [{ date: "asc" }, { createdAt: "asc" }] });
  let cur = D(0);
  let loan = D(0);
  const lines = [["Date", "Type", "Account", "Description", "Period", "Method", "Reference", "Amount", "Pay balance", "Loan balance", "Net"].join(",")];
  for (const x of txs) {
    if (x.account === "CURRENT") cur = cur.plus(x.amount);
    else loan = loan.plus(x.amount);
    lines.push([
      x.date.toISOString().slice(0, 10), x.type, x.account, x.description, x.period, x.method, x.reference,
      D(x.amount).toFixed(2), cur.toFixed(2), loan.toFixed(2), cur.plus(loan).toFixed(2),
    ].map(esc).join(","));
  }
  const name = driver.fullNameEn.replace(/[^A-Za-z0-9]+/g, "_");
  return new Response("\uFEFF" + lines.join("\r\n"), {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="statement_${name}.csv"`, "Cache-Control": "no-store" },
  });
}
