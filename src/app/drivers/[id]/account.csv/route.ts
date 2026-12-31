import { getCurrentUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { loadStatement } from "@/lib/drivers/view";
import { getI18n } from "@/lib/i18n";

/** A leading = + - @ would be run as a formula by Excel, so such text gets a quote in front. */
const cell = (v: string | number | null | undefined) => {
  const s = v == null ? "" : typeof v === "string" && /^[=+\-@\t\r]/.test(v) ? `'${v}` : String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return new Response("Unauthorized", { status: 401 });
  if (!user.can("money.view")) return new Response("Not allowed", { status: 403 });
  const { id } = await params;
  const d = await db.driver.findFirst({ where: { id, company: { organizationId: user.organizationId } } });
  if (!d) return new Response("Not found", { status: 404 });
  const [{ t }, rows] = await Promise.all([getI18n(), loadStatement(d.id)]);
  const c = t.money.columns;
  const lines = [[c.date, c.what, t.common.note, c.method, c.change, c.balance], ...[...rows].reverse().map((r) => [r.date, t.labels.tx[r.type], r.undone === null ? r.text : `${t.common.undone}: ${r.undone}`, r.method ? t.labels.method[r.method] : "", r.change.toFixed(2), r.balance.toFixed(2)])];
  const text = lines.map((l, i) => l.map((v, k) => (i && k > 3 ? v : cell(v))).join(",")).join("\r\n");
  return new Response("\uFEFF" + text, {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="account_${d.fullNameEn.replace(/[^A-Za-z0-9]+/g, "_")}.csv"`, "Cache-Control": "no-store" },
  });
}
