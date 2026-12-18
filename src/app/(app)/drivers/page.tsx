import Link from "next/link";
import type { DriverStatus, Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { getI18n } from "@/lib/i18n";
import { getBalancesFor } from "@/lib/ledger";
import { formatSAR } from "@/lib/money";
import { expiryState } from "@/lib/documents";
import { Badge, Card, LinkButton, Table, statusTone } from "@/components/ui";
import { Flash } from "@/components/flash";

const STATUSES: DriverStatus[] = ["ONBOARDING", "ACTIVE", "ON_LEAVE", "SUSPENDED", "ABROAD", "EXITED"];

export default async function DriversPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const user = await requireUser();
  const { t, label, locale } = await getI18n();
  const sp = await searchParams;
  const q = sp.q?.trim() ?? "";
  const status = STATUSES.includes(sp.status as DriverStatus) ? (sp.status as DriverStatus) : undefined;
  const review = sp.review === "1";
  const companies = await db.company.findMany({ where: { organizationId: user.organizationId }, orderBy: { code: "asc" } });
  const companyId = companies.some((c) => c.id === sp.company) ? sp.company : undefined;

  const where: Prisma.DriverWhereInput = {
    company: { organizationId: user.organizationId },
    ...(companyId ? { companyId } : {}),
    ...(status ? { status } : {}),
    ...(review ? { needsReview: true } : {}),
    ...(q
      ? {
          OR: [
            { fullNameEn: { contains: q, mode: "insensitive" } },
            { fullNameAr: { contains: q } },
            { iqamaNumber: { contains: q } },
            { iqamaLast4: q },
            { phone: { contains: q } },
            { platformAccounts: { some: { externalId: { contains: q } } } },
          ],
        }
      : {}),
  };

  const drivers = await db.driver.findMany({
    where,
    orderBy: [{ status: "asc" }, { fullNameEn: "asc" }],
    include: {
      company: { select: { code: true } },
      platformAccounts: { include: { platform: { select: { name: true } } } },
      vehicleAssignments: { where: { endDate: null }, include: { vehicle: { select: { plateNumber: true } } } },
      documents: { select: { type: true, expiryDate: true } },
    },
    take: 500,
  });
  const balances = await getBalancesFor(drivers.map((d) => d.id));

  const filterLink = (patch: Record<string, string | undefined>) => {
    const p = new URLSearchParams();
    const merged = { q: q || undefined, status, company: companyId, review: review ? "1" : undefined, ...patch };
    for (const [k, v] of Object.entries(merged)) if (v) p.set(k, v);
    const s = p.toString();
    return s ? `/drivers?${s}` : "/drivers";
  };

  return (
    <div className="space-y-6">
      <Flash ok={sp.ok} error={sp.error} />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold text-slate-900">{t.drivers}</h1>
        <LinkButton href="/drivers/new" variant="primary">+ {t.newDriver}</LinkButton>
      </div>

      <Card>
        <form className="flex flex-wrap items-end gap-3" action="/drivers">
          <input name="q" defaultValue={q} placeholder={t.searchDrivers} className="min-w-64 flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          {companies.length > 1 && (
            <select name="company" defaultValue={companyId ?? ""} className="rounded-lg border border-slate-300 px-3 py-2 text-sm">
              <option value="">{t.company}: {t.all}</option>
              {companies.map((c) => <option key={c.id} value={c.id}>{c.code}</option>)}
            </select>
          )}
          <select name="status" defaultValue={status ?? ""} className="rounded-lg border border-slate-300 px-3 py-2 text-sm">
            <option value="">{t.status}: {t.all}</option>
            {STATUSES.map((s) => <option key={s} value={s}>{label(s)}</option>)}
          </select>
          <label className="flex items-center gap-2 text-sm text-slate-700">
            <input type="checkbox" name="review" value="1" defaultChecked={review} /> {t.needsReview}
          </label>
          <button className="rounded-lg bg-slate-800 px-3.5 py-2 text-sm font-medium text-white">{t.search}</button>
          {(q || status || companyId || review) && <Link href="/drivers" className="text-sm text-slate-600 underline">{t.all}</Link>}
        </form>
        <div className="mt-3 flex flex-wrap gap-2 text-xs">
          {STATUSES.map((s) => (
            <Link key={s} href={filterLink({ status: status === s ? undefined : s })} className={`rounded-full px-2.5 py-1 ${status === s ? "bg-teal-700 text-white" : "bg-slate-100 text-slate-700"}`}>
              {label(s)}
            </Link>
          ))}
        </div>
      </Card>

      <Card title={`${drivers.length} ${t.drivers}`}>
        <Table head={[t.name, t.iqama, t.apps, t.vehicle, t.status, t.documents, t.payBalance, t.loansOutstanding, t.netPosition]} empty={t.noResults}>
          {drivers.map((d) => {
            const b = balances.get(d.id)!;
            const docIssues = d.documents.filter((doc) => ["expired", "soon"].includes(expiryState(doc.type, doc.expiryDate))).length;
            return (
              <tr key={d.id} className="hover:bg-slate-50">
                <td className="px-3 py-2">
                  <Link href={`/drivers/${d.id}`} className="font-medium text-teal-800 hover:underline">{d.fullNameEn}</Link>
                  <div className="text-xs text-slate-500">{d.company.code}{d.fullNameAr ? ` · ${d.fullNameAr}` : ""}</div>
                  {d.needsReview && <Badge className="mt-1 bg-amber-100 text-amber-800">{t.needsReview}</Badge>}
                </td>
                <td className="px-3 py-2 num text-slate-700">{d.iqamaNumber ?? (d.iqamaLast4 ? `••••••${d.iqamaLast4}` : "—")}</td>
                <td className="px-3 py-2 text-xs">{d.platformAccounts.map((a) => <div key={a.id}>{a.platform.name} <span className="num">{a.externalId}</span></div>)}</td>
                <td className="px-3 py-2 text-xs num">{d.vehicleAssignments[0]?.vehicle.plateNumber ?? "—"}</td>
                <td className="px-3 py-2"><Badge className={statusTone[d.status]}>{label(d.status)}</Badge></td>
                <td className="px-3 py-2 text-xs">
                  {docIssues > 0 ? <Badge className="bg-red-100 text-red-800">{docIssues}</Badge> : <span className="text-slate-400">{d.documents.length}</span>}
                </td>
                <td className={`px-3 py-2 num ${b.current.lt(0) ? "text-red-700" : ""}`}>{formatSAR(b.current, locale)}</td>
                <td className="px-3 py-2 num">{formatSAR(b.loan.neg(), locale)}</td>
                <td className={`px-3 py-2 num font-medium ${b.net.lt(0) ? "text-red-700" : "text-emerald-700"}`}>{formatSAR(b.net, locale)}</td>
              </tr>
            );
          })}
        </Table>
      </Card>
    </div>
  );
}
