import type { Metadata } from "next";
import { cookies } from "next/headers";
import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { loadDrivers } from "@/lib/drivers/view";
import { plural } from "@/lib/format";
import { getI18n } from "@/lib/i18n";
import { DriverWall } from "@/components/drivers/wall";
import { FileXlsIcon, UserPlusIcon, UsersThreeIcon } from "@/components/icons";
import { QuickButton } from "@/components/quick/provider";
import { Empty, PageHead } from "@/components/ui";

const SHOWS = ["working", "owing", "papers", "review", "noCar", "left", "all"] as const;

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getI18n()).t.drivers.title };
}

export default async function DriversPage({ searchParams }: { searchParams: Promise<{ show?: string }> }) {
  const user = await requireUser();
  const [{ t, locale }, params, jar, drivers, companies] = await Promise.all([
    getI18n(), searchParams, cookies(), loadDrivers(user),
    db.company.findMany({ where: { organizationId: user.organizationId }, orderBy: { code: "asc" }, select: { code: true, nameEn: true, nameAr: true } }),
  ]);
  const show = SHOWS.find((s) => s === params.show) ?? "working";
  const many = user.can("drivers.edit") ? <Link href="/drivers/import" className="btn btn-plain"><FileXlsIcon size={20} weight="duotone" />{t.driverImport.button}</Link> : null;
  const add = <QuickButton q={{ kind: "newDriver" }} className="btn btn-primary"><UserPlusIcon size={20} weight="bold" />{t.drivers.new}</QuickButton>;
  return (
    <>
      <PageHead title={t.drivers.title} sub={drivers.length ? plural(t.drivers.count, drivers.filter((d) => d.status !== "EXITED").length, locale) : undefined}>{many}{add}</PageHead>
      {drivers.length ? (
        <DriverWall
          key={show} drivers={drivers} first={show} view={jar.get("drivers")?.value === "table" ? "table" : "cards"}
          companies={companies.map((c) => ({ code: c.code, name: locale === "ar" && c.nameAr ? c.nameAr : c.nameEn }))}
        />
      ) : <div className="card"><Empty icon={UsersThreeIcon} title={t.drivers.empty} text={t.drivers.emptyText}><div className="flex flex-wrap justify-center gap-3">{many}{add}</div></Empty></div>}
    </>
  );
}
