import type { Company, Vehicle } from "@prisma/client";
import { getI18n } from "@/lib/i18n";
import { Field, Select, TextArea } from "@/components/ui";

const iso = (d?: Date | null) => (d ? d.toISOString().slice(0, 10) : "");

export async function VehicleFormFields({ vehicle, companies }: { vehicle?: Vehicle; companies?: Company[] }) {
  const { t, label } = await getI18n();
  return (
    <div className="space-y-4">
      <div className="grid gap-4 md:grid-cols-4">
        {companies && !vehicle && <Select label={t.company} name="companyId" required options={companies.map((c) => ({ value: c.id, label: c.code }))} />}
        <Field label={t.plate} name="plateNumber" required defaultValue={vehicle?.plateNumber} placeholder="2612 BTA" />
        <Field label={`${t.plate} (عربي)`} name="plateArabic" defaultValue={vehicle?.plateArabic} />
        <Field label={t.chassis} name="chassisNumber" defaultValue={vehicle?.chassisNumber} />
        <Field label="Make" name="make" defaultValue={vehicle?.make} />
        <Field label="Model" name="model" defaultValue={vehicle?.model} />
        <Field label={t.year} name="year" type="number" defaultValue={vehicle?.year} />
        <Field label={t.color} name="color" defaultValue={vehicle?.color} />
        <Field label="Registration type" name="registrationType" defaultValue={vehicle?.registrationType} />
        <Field label="Registration serial" name="registrationSerial" defaultValue={vehicle?.registrationSerial} />
        <Field label={t.registrationExpiry} name="registrationExpiry" type="date" defaultValue={iso(vehicle?.registrationExpiry)} />
        <Field label="Insurance company" name="insuranceCompany" defaultValue={vehicle?.insuranceCompany} />
        <Field label="Insurance policy" name="insurancePolicy" defaultValue={vehicle?.insurancePolicy} />
        <Field label={t.insuranceExpiry} name="insuranceExpiry" type="date" defaultValue={iso(vehicle?.insuranceExpiry)} />
        <Field label={t.dailyRent} name="dailyRent" type="number" step="0.01" defaultValue={vehicle?.dailyRent?.toString()} />
        {vehicle && (
          <Select label={t.status} name="status" defaultValue={vehicle.status} options={["AVAILABLE", "ASSIGNED", "IN_WORKSHOP", "OUT_OF_SERVICE", "SOLD"].map((s) => ({ value: s, label: label(s) }))} />
        )}
      </div>
      <TextArea label={t.notes} name="notes" defaultValue={vehicle?.notes} />
    </div>
  );
}
