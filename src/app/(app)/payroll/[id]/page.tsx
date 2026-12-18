import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { MONEY_ROLES, requireUser } from "@/lib/auth";
import { getI18n } from "@/lib/i18n";
import { D, formatSAR, sum } from "@/lib/money";
import { Badge, Button, Card, LinkButton, Notice, Stat, Table, statusTone } from "@/components/ui";
import { Flash } from "@/components/flash";
import { cancelRunAction, linkRiderAction, postRunAction, recalculateAction } from "../actions";

type Check = { name: string; report: number; ours: number; ok: boolean };
type Ded = { penalties: Record<string, number>; cashHeld: number; carRent: number; carRentDays: number; carRentSource?: string; supervisor: number; loans: { loanId: string; amount: number }[] };

const n2 = (v: number | undefined | null) => (v == null ? "—" : Number(v).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }));

export default async function RunPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const user = await requireUser();
  const { t, label, locale } = await getI18n();
  const { id } = await params;
  const sp = await searchParams;
  const run = await db.payrollRun.findFirst({
    where: { id, company: { organizationId: user.organizationId } },
    include: {
      company: true,
      platform: true,
      importBatch: { include: { file: { select: { id: true, originalName: true } } } },
      lines: { include: { driver: { select: { id: true, fullNameEn: true } } }, orderBy: { net: "asc" } },
    },
  });
  if (!run) notFound();
  const canMoney = MONEY_ROLES.includes(user.role);
  const totals = (run.totals ?? {}) as { checks?: Check[]; problems?: string[] };
  const checks = totals.checks ?? [];
  const unlinked = run.lines.filter((l) => !l.driverId);
  const linkedIds = new Set(run.lines.map((l) => l.driverId).filter(Boolean));
  const drivers = unlinked.length
    ? await db.driver.findMany({
        where: { company: { organizationId: user.organizationId }, id: { notIn: [...linkedIds] as string[] } },
        select: { id: true, fullNameEn: true, iqamaLast4: true, company: { select: { code: true } } },
        orderBy: { fullNameEn: "asc" },
      })
    : [];
  const gross = sum(run.lines.map((l) => l.grossEarnings));
  const ded = sum(run.lines.map((l) => l.totalDeductions));
  const net = sum(run.lines.map((l) => l.net));
  const negatives = run.lines.filter((l) => D(l.net).lt(0));
  const withWarnings = run.lines.filter((l) => ((l.warnings as string[] | null) ?? []).length > 0).length;
  const editable = run.status === "DRAFT" || run.status === "APPROVED";

  return (
    <div className="space-y-6">
      <Flash ok={sp.ok} error={sp.error} />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">{run.platform.name} · <span className="num">{run.period}</span> · {run.company.code}</h1>
          <div className="mt-1 flex items-center gap-2 text-sm text-slate-600">
            <Badge className={statusTone[run.status]}>{label(run.status)}</Badge>
            {run.importBatch?.file && <a className="text-teal-700 underline" href={`/files/${run.importBatch.file.id}`}>{run.importBatch.file.originalName}</a>}
          </div>
        </div>
        <LinkButton href="/payroll">{t.back}</LinkButton>
      </div>

      <div className="grid gap-4 sm:grid-cols-4">
        <Stat label={t.drivers} value={run.lines.length} />
        <Stat label={t.gross} value={formatSAR(gross, locale)} />
        <Stat label={t.deductions} value={formatSAR(ded, locale)} tone="amber" />
        <Stat label={t.net} value={formatSAR(net, locale)} tone={net.lt(0) ? "red" : "emerald"} />
      </div>

      {run.reconciled ? (
        <Notice tone="emerald">Every total in this file matches HungerStation&apos;s own company totals.</Notice>
      ) : (
        <Notice tone="red">Some totals do not match HungerStation&apos;s company totals. Check the rows marked below before posting.</Notice>
      )}
      {negatives.length > 0 && (
        <Notice tone="amber">{negatives.length} drivers have negative pay this month (total {formatSAR(sum(negatives.map((l) => l.net)), locale)}). When posted, this is carried forward as money they owe.</Notice>
      )}
      {totals.problems?.length ? <Notice tone="amber">{totals.problems.join(" · ")}</Notice> : null}

      {unlinked.length > 0 && editable && canMoney && (
        <Card title={`${t.unknownRider} (${unlinked.length})`}>
          <div className="space-y-3">
            {unlinked.map((l) => (
              <form key={l.id} action={linkRiderAction} className="flex flex-wrap items-center gap-3">
                <input type="hidden" name="runId" value={run.id} />
                <input type="hidden" name="externalId" value={l.externalId} />
                <span className="num w-40 font-medium">{l.externalId}</span>
                <span className="num w-32 text-sm text-slate-600">{t.net}: {formatSAR(l.net, locale)}</span>
                <select name="driverId" required className="min-w-72 rounded-lg border border-slate-300 px-3 py-2 text-sm">
                  <option value="">Choose the driver…</option>
                  {drivers.map((d) => <option key={d.id} value={d.id}>{d.fullNameEn}{d.iqamaLast4 ? ` (${d.iqamaLast4})` : ""} · {d.company.code}</option>)}
                </select>
                <Button variant="secondary">Link</Button>
              </form>
            ))}
          </div>
        </Card>
      )}

      <Card title="Check against HungerStation totals">
        <Table head={["Item", "HungerStation", "Our calculation", ""]}>
          {checks.map((c) => (
            <tr key={c.name} className={c.ok ? "" : "bg-red-50"}>
              <td className="px-3 py-2">{c.name}</td>
              <td className="px-3 py-2 num">{n2(c.report)}</td>
              <td className="px-3 py-2 num">{n2(c.ours)}</td>
              <td className="px-3 py-2">{c.ok ? <span className="text-emerald-700">✓</span> : <span className="font-medium text-red-700">✗ {n2(c.ours - c.report)}</span>}</td>
            </tr>
          ))}
        </Table>
      </Card>

      <Card title={`${t.drivers} (${withWarnings} with ${t.warnings.toLowerCase()})`}>
        <Table head={[t.name, t.externalId, "Orders", "Days", "Km", t.gross, "Penalties", "Cash held", "Car rent", "Loans", t.net, t.warnings]}>
          {run.lines.map((l) => {
            const m = l.metrics as Record<string, number | boolean | string | null>;
            const d = l.deductions as Ded;
            const pen = Object.values(d.penalties ?? {}).reduce((a, v) => a + v, 0);
            const loans = (d.loans ?? []).reduce((a, v) => a + v.amount, 0);
            const w = (l.warnings as string[] | null) ?? [];
            return (
              <tr key={l.id} className="align-top">
                <td className="px-3 py-2">{l.driver ? <Link className="font-medium text-teal-800 hover:underline" href={`/drivers/${l.driver.id}?tab=payroll`}>{l.driver.fullNameEn}</Link> : <span className="text-amber-700">{t.unknownRider}</span>}</td>
                <td className="px-3 py-2 num text-xs">{l.externalId}{m.isActive === false ? <Badge className="ms-1 bg-slate-100 text-slate-600">inactive</Badge> : null}</td>
                <td className="px-3 py-2 num">{String(m.completedOrders ?? "—")}</td>
                <td className="px-3 py-2 num">{String(m.workingDays ?? "—")}</td>
                <td className="px-3 py-2 num">{m.distanceKm != null ? n2(Number(m.distanceKm)) : "—"}</td>
                <td className="px-3 py-2 num">{n2(Number(l.grossEarnings))}</td>
                <td className="px-3 py-2 num text-red-700">{pen ? n2(pen) : "—"}</td>
                <td className="px-3 py-2 num">{d.cashHeld ? n2(d.cashHeld) : "—"}</td>
                <td className="px-3 py-2 num">{d.carRent ? <>{n2(d.carRent)}<div className="text-xs text-slate-500">{d.carRentDays} days{d.carRentSource ? ` · ${d.carRentSource}` : ""}</div></> : "—"}</td>
                <td className="px-3 py-2 num">{loans ? n2(loans) : "—"}</td>
                <td className={`px-3 py-2 num font-semibold ${D(l.net).lt(0) ? "text-red-700" : "text-emerald-700"}`}>{n2(Number(l.net))}</td>
                <td className="max-w-72 px-3 py-2 text-xs text-amber-800">{w.map((x) => <div key={x}>• {x}</div>)}</td>
              </tr>
            );
          })}
        </Table>
      </Card>

      {canMoney && editable && (
        <Card title="Approve">
          <div className="flex flex-wrap items-center gap-3">
            <form action={recalculateAction}>
              <input type="hidden" name="runId" value={run.id} />
              <Button variant="secondary">Recalculate (after linking riders, cars or loans)</Button>
            </form>
            <form action={postRunAction}>
              <input type="hidden" name="runId" value={run.id} />
              <Button>{t.approveAndPost}</Button>
            </form>
          </div>
          {unlinked.length > 0 && <p className="mt-2 text-sm text-amber-800">Link all riders before posting.</p>}
        </Card>
      )}
      {canMoney && run.status !== "CANCELLED" && (
        <details className="rounded-xl border border-red-200 bg-white p-4">
          <summary className="cursor-pointer text-sm font-medium text-red-700">Cancel this run</summary>
          <form action={cancelRunAction} className="mt-3 flex flex-wrap items-center gap-3">
            <input type="hidden" name="runId" value={run.id} />
            <p className="text-sm text-slate-700">{run.status === "POSTED" ? "Every entry this run posted will be reversed. Nothing is deleted." : "The draft will be closed. You can import the file again."} Type CANCEL to confirm.</p>
            <input name="confirm" className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            <Button variant="danger">{t.cancel}</Button>
          </form>
        </details>
      )}
    </div>
  );
}
