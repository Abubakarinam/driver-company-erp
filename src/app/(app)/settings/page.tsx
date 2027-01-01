import type { Metadata } from "next";
import { requireUser } from "@/lib/auth";
import { BRANDS, type Brand } from "@/lib/brand";
import { currentPeriod, isoDay } from "@/lib/dates";
import { lastBackups } from "@/lib/backup";
import { db } from "@/lib/db";
import { loadLists } from "@/lib/lists-db";
import { getI18n } from "@/lib/i18n";
import { getHsConfig } from "@/lib/payroll/service";
import { Apps, Companies, Look, Rule } from "@/components/settings/forms";
import { BackupCard } from "@/components/settings/backup";
import { OwnLists, Prices } from "@/components/settings/options";
import { PageHead } from "@/components/ui";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getI18n()).t.settings.title };
}

export default async function SettingsPage() {
  const user = await requireUser("settings.manage");
  const organizationId = user.organizationId;
  const [lists, copies, { t, locale }, companies, apps] = await Promise.all([
    loadLists(organizationId), lastBackups(), getI18n(), db.company.findMany({ where: { organizationId }, orderBy: { code: "asc" }, include: { _count: { select: { drivers: true, vehicles: true } } } }), db.platform.findMany({ where: { organizationId }, orderBy: { name: "asc" } }),
  ]);
  const hs = apps.find((a) => a.code === "HUNGERSTATION");
  const month = currentPeriod();
  const rules = hs ? Object.fromEntries(await Promise.all(companies.map(async (c) => [c.id, await getHsConfig(c.id, hs.id, month)] as const))) : {};
  const org = user.organization;
  const s = t.settings;
  const parts: [string, string, React.ReactNode][] = [
    ["look", s.look, <Look key="l" name={org.name} brand={org.brand && org.brand in BRANDS ? (org.brand as Brand) : "cobalt"} logoId={org.logoFileId} />],
    ["companies", s.companies, (
      <Companies key="c" list={companies.map((c) => ({
        id: c.id, drivers: c._count.drivers, cars: c._count.vehicles, code: c.code, nameEn: c.nameEn, nameAr: c.nameAr ?? "", crNumber: c.crNumber ?? "", unifiedNumber: c.unifiedNumber ?? "", vatNumber: c.vatNumber ?? "",
        tgaLicenseNumber: c.tgaLicenseNumber ?? "", tgaLicenseCity: c.tgaLicenseCity ?? "", tgaLicenseExpiry: c.tgaLicenseExpiry ? isoDay(c.tgaLicenseExpiry) : "", bankName: c.bankName ?? "", iban: c.iban ?? "", address: c.address ?? "",
      }))} />
    )],
    ["lists", s.options, <OwnLists key="o" lists={lists} />],
    ["costs", t.costs.settings, <Prices key="p" prices={(org.feePrices ?? {}) as Record<string, number>} months={org.iqamaMonths} own={lists.COST} />],
    ...(hs && companies.length ? [["rule", s.rule, <Rule key="r" companies={companies.map((c) => ({ id: c.id, name: locale === "ar" && c.nameAr ? c.nameAr : c.nameEn }))} rules={rules} month={month} />] as [string, string, React.ReactNode]] : []),
    ["apps", s.apps, <Apps key="a" list={apps.map((a) => a.name)} />],
    ["copy", s.copy.title, <BackupCard key="b" b={copies} path={org.backupPath} />],
  ];
  return (
    <>
      <PageHead title={t.settings.title} />
      <div className="grid items-start gap-x-10 lg:grid-cols-[176px_minmax(0,820px)]">
        <nav aria-label={s.title} className="sticky top-7 grid gap-px max-lg:hidden">
          {parts.map(([id, label]) => <a key={id} href={`#${id}`} className="flex min-h-8.5 items-center rounded-md px-2.5 text-ink-2 transition-colors hover:bg-raised hover:text-ink">{label}</a>)}
        </nav>
        <div className="grid grid-cols-1 gap-6 [&>div]:scroll-mt-7">
          {parts.map(([id, , body]) => <div key={id} id={id}>{body}</div>)}
        </div>
      </div>
    </>
  );
}
