import { db } from "@/lib/db";
import { OPS_ROLES, requireUser } from "@/lib/auth";
import { getI18n } from "@/lib/i18n";
import { Button, Card, LinkButton } from "@/components/ui";
import { Flash } from "@/components/flash";
import { VehicleFormFields } from "../vehicle-form";
import { createVehicle } from "../actions";

export default async function NewVehiclePage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const user = await requireUser(OPS_ROLES);
  const { t } = await getI18n();
  const sp = await searchParams;
  const companies = await db.company.findMany({ where: { organizationId: user.organizationId }, orderBy: { code: "asc" } });
  return (
    <div className="space-y-6">
      <Flash error={sp.error} />
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">{t.add}: {t.vehicle}</h1>
        <LinkButton href="/vehicles">{t.back}</LinkButton>
      </div>
      <form action={createVehicle}>
        <Card actions={<Button>{t.save}</Button>}>
          <VehicleFormFields companies={companies} />
        </Card>
      </form>
    </div>
  );
}
