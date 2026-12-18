import Link from "next/link";
import type { DocumentType } from "@prisma/client";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { getI18n } from "@/lib/i18n";
import { daysBetween, formatDate, todayUTC } from "@/lib/dates";
import { EXPIRING_TYPES, expiryBadge, expiryState, type ExpiryState } from "@/lib/documents";
import { Badge, Card, Stat, Table } from "@/components/ui";

const REQUIRED: DocumentType[] = ["IQAMA", "TGA_DRIVER_CARD"];

export default async function DocumentsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const user = await requireUser();
  const { t, label } = await getI18n();
  const sp = await searchParams;
  const today = todayUTC();
  const show = (["expired", "soon", "missing", "all"] as const).find((s) => s === sp.show) ?? "attention";
  const type = EXPIRING_TYPES.includes(sp.type as DocumentType) ? (sp.type as DocumentType) : undefined;

  const [docs, companies, drivers] = await Promise.all([
    db.driverDocument.findMany({
      where: { driver: { company: { organizationId: user.organizationId }, status: { not: "EXITED" } }, type: type ?? { in: EXPIRING_TYPES } },
      include: { driver: { select: { id: true, fullNameEn: true, status: true, company: { select: { code: true } } } } },
      orderBy: [{ expiryDate: "asc" }],
    }),
    db.company.findMany({ where: { organizationId: user.organizationId }, orderBy: { code: "asc" } }),
    db.driver.findMany({
      where: { company: { organizationId: user.organizationId }, status: { not: "EXITED" } },
      select: { id: true, fullNameEn: true, company: { select: { code: true } }, documents: { select: { type: true } } },
      orderBy: { fullNameEn: "asc" },
    }),
  ]);

  const rows = docs.map((d) => ({ d, s: expiryState(d.type, d.expiryDate, today) }));
  const count = (s: ExpiryState) => rows.filter((r) => r.s === s).length;
  const visible = rows.filter((r) =>
    show === "all" ? true : show === "attention" ? r.s === "expired" || r.s === "soon" : r.s === show,
  );
  const missing = drivers.flatMap((d) => REQUIRED.filter((ty) => !d.documents.some((x) => x.type === ty)).map((ty) => ({ d, ty })));
  const link = (patch: Record<string, string | undefined>) => {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries({ show: show === "attention" ? undefined : show, type, ...patch })) if (v) p.set(k, v);
    return `/documents${p.size ? `?${p}` : ""}`;
  };
  const stateText = { expired: t.expired, soon: t.expiringSoon, valid: t.valid, missing: t.missingExpiry, not_applicable: "" };

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">{t.documents}</h1>

      <div className="grid gap-4 sm:grid-cols-4">
        <Stat label={t.expired} value={count("expired")} tone="red" href={link({ show: "expired" })} />
        <Stat label={t.expiringSoon} value={count("soon")} tone="amber" href={link({ show: "soon" })} />
        <Stat label={t.missingExpiry} value={count("missing")} href={link({ show: "missing" })} />
        <Stat label={t.valid} value={count("valid")} tone="emerald" href={link({ show: "all" })} />
      </div>

      <Card title="Company licences">
        <Table head={[t.company, "TGA licence", t.city, t.expiryDate, t.status]}>
          {companies.map((c) => {
            const days = c.tgaLicenseExpiry ? daysBetween(today, c.tgaLicenseExpiry) : null;
            const s: ExpiryState = days == null ? "missing" : days < 0 ? "expired" : days <= 60 ? "soon" : "valid";
            return (
              <tr key={c.id}>
                <td className="px-3 py-2 font-medium">{c.code} · {c.nameEn}</td>
                <td className="px-3 py-2 num">{c.tgaLicenseNumber ?? "—"}</td>
                <td className="px-3 py-2">{c.tgaLicenseCity ?? "—"}</td>
                <td className="px-3 py-2 num">{formatDate(c.tgaLicenseExpiry)}{days != null && days >= 0 && <span className="text-xs text-slate-500"> ({days} days)</span>}</td>
                <td className="px-3 py-2"><Badge className={expiryBadge[s]}>{stateText[s] || "—"}</Badge></td>
              </tr>
            );
          })}
        </Table>
      </Card>

      <Card
        title={show === "attention" ? t.attention : show === "all" ? t.all : stateText[show]}
        actions={
          <form action="/documents" className="flex gap-2">
            {show !== "attention" && <input type="hidden" name="show" value={show} />}
            <select name="type" defaultValue={type ?? ""} className="rounded-lg border border-slate-300 px-2 py-1 text-sm">
              <option value="">{t.documentType}: {t.all}</option>
              {EXPIRING_TYPES.map((ty) => <option key={ty} value={ty}>{label(ty)}</option>)}
            </select>
            <button className="rounded-lg bg-slate-800 px-3 py-1 text-sm text-white">{t.search}</button>
          </form>
        }
      >
        <Table head={[t.name, t.company, t.documentType, t.number, t.expiryDate, t.status]} empty={t.noResults}>
          {visible.map(({ d, s }) => {
            const days = d.expiryDate ? daysBetween(today, d.expiryDate) : null;
            return (
              <tr key={d.id}>
                <td className="px-3 py-2"><Link href={`/drivers/${d.driver.id}?tab=documents`} className="font-medium text-teal-800 hover:underline">{d.driver.fullNameEn}</Link></td>
                <td className="px-3 py-2">{d.driver.company.code}</td>
                <td className="px-3 py-2">{label(d.type)}</td>
                <td className="px-3 py-2 num">{d.number ?? "—"}</td>
                <td className="px-3 py-2 num">
                  {formatDate(d.expiryDate)}
                  {days != null && <span className="text-xs text-slate-500"> ({days < 0 ? `${-days} days ago` : `in ${days} days`})</span>}
                </td>
                <td className="px-3 py-2"><Badge className={expiryBadge[s]}>{stateText[s]}</Badge></td>
              </tr>
            );
          })}
        </Table>
      </Card>

      <Card title={`Missing documents (${missing.length})`}>
        <Table head={[t.name, t.company, t.documentType]} empty={t.none}>
          {missing.map(({ d, ty }) => (
            <tr key={`${d.id}-${ty}`}>
              <td className="px-3 py-2"><Link href={`/drivers/${d.id}?tab=documents`} className="font-medium text-teal-800 hover:underline">{d.fullNameEn}</Link></td>
              <td className="px-3 py-2">{d.company.code}</td>
              <td className="px-3 py-2">{label(ty)}</td>
            </tr>
          ))}
        </Table>
      </Card>
    </div>
  );
}
