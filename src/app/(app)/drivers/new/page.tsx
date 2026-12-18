import { db } from "@/lib/db";
import { OPS_ROLES, requireUser } from "@/lib/auth";
import { getI18n } from "@/lib/i18n";
import { Button, Card, LinkButton } from "@/components/ui";
import { Flash } from "@/components/flash";
import { DriverFormFields } from "../driver-form";
import { createDriver } from "../actions";

export default async function NewDriverPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const user = await requireUser(OPS_ROLES);
  const { t } = await getI18n();
  const sp = await searchParams;
  const companies = await db.company.findMany({ where: { organizationId: user.organizationId }, orderBy: { code: "asc" } });
  return (
    <div className="space-y-6">
      <Flash error={sp.error} />
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">{t.newDriver}</h1>
        <LinkButton href="/drivers">{t.back}</LinkButton>
      </div>
      <form action={createDriver}>
        <Card>
          <DriverFormFields companies={companies} />
          <div className="mt-6 flex justify-end"><Button>{t.save}</Button></div>
        </Card>
      </form>
    </div>
  );
}
