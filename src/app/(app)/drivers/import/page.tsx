import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { getI18n } from "@/lib/i18n";
import { DriverImport } from "@/components/drivers/import";
import { CaretLeftIcon } from "@/components/icons";
import { PageHead } from "@/components/ui";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getI18n()).t.driverImport.button };
}

export default async function DriverImportPage() {
  const user = await requireUser();
  if (!user.can("drivers.edit")) redirect("/?denied=1");
  const [{ t, locale }, companies] = await Promise.all([getI18n(), db.company.findMany({ where: { organizationId: user.organizationId }, orderBy: { code: "asc" }, select: { id: true, nameEn: true, nameAr: true } })]);
  return (
    <>
      <Link href="/drivers" className="link mb-3 inline-flex items-center gap-1.5"><CaretLeftIcon size={14} weight="bold" className="rtl:rotate-180" />{t.drivers.title}</Link>
      <PageHead title={t.driverImport.title} sub={t.driverImport.sub} />
      <DriverImport companies={companies.map((c) => ({ id: c.id, name: locale === "ar" && c.nameAr ? c.nameAr : c.nameEn }))} />
    </>
  );
}
