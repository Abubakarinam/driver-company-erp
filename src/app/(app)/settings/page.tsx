import type { Metadata } from "next";
import { requireUser } from "@/lib/auth";
import { BRANDS, type Brand } from "@/lib/brand";
import { currentPeriod, isoDay } from "@/lib/dates";
import { db } from "@/lib/db";
import { getI18n } from "@/lib/i18n";
import { getHsConfig } from "@/lib/payroll/service";
import { FilesIcon } from "@/components/icons";
import { Apps, Companies, Look, Rule } from "@/components/settings/forms";
import { PageHead, Section } from "@/components/ui";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getI18n()).t.settings.title };
}

export default async function SettingsPage() {
  const user = await requireUser("settings.manage");
  const organizationId = user.organizationId;
  const [{ t, locale }, companies, apps] = await Promise.all([
    getI18n(), db.company.findMany({ where: { organizationId }, orderBy: { code: "asc" }, include: { _count: { select: { drivers: true, vehicles: true } } } }), db.platform.findMany({ where: { organizationId }, orderBy: { name: "asc" } }),
  ]);
  const hs = apps.find((a) => a.code === "HUNGERSTATION");
  const month = currentPeriod();
  const rules = hs ? Object.fromEntries(await Promise.all(companies.map(async (c) => [c.id, await getHsConfig(c.id, hs.id, month)] as const))) : {};
  const org = user.organization;
  return (
    <>
      <PageHead title={t.settings.title} sub={t.settings.sub} />
      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-2">
        <div className="grid grid-cols-1 gap-5">
          <Look name={org.name} brand={org.brand && org.brand in BRANDS ? (org.brand as Brand) : "cobalt"} logoId={org.logoFileId} />
          <Companies list={companies.map((c) => ({
            id: c.id, drivers: c._count.drivers, cars: c._count.vehicles, code: c.code, nameEn: c.nameEn, nameAr: c.nameAr ?? "", crNumber: c.crNumber ?? "", unifiedNumber: c.unifiedNumber ?? "", vatNumber: c.vatNumber ?? "",
            tgaLicenseNumber: c.tgaLicenseNumber ?? "", tgaLicenseCity: c.tgaLicenseCity ?? "", tgaLicenseExpiry: c.tgaLicenseExpiry ? isoDay(c.tgaLicenseExpiry) : "", bankName: c.bankName ?? "", iban: c.iban ?? "", address: c.address ?? "",
          }))} />
          <Section title={t.settings.backup}>
            <p className="-mt-2 mb-4 text-ink-2">{t.settings.backupText}</p>
            <a href="/export" className="btn btn-ink w-fit"><FilesIcon size={19} weight="duotone" />{t.settings.backupButton}</a>
          </Section>
        </div>
        <div className="grid grid-cols-1 gap-5">
          {hs && companies.length ? <Rule companies={companies.map((c) => ({ id: c.id, name: locale === "ar" && c.nameAr ? c.nameAr : c.nameEn }))} rules={rules} month={month} /> : null}
          <Apps list={apps.map((a) => a.name)} />
        </div>
      </div>
    </>
  );
}
