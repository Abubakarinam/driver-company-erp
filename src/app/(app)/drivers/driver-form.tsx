import type { Company, Driver } from "@prisma/client";
import { getI18n } from "@/lib/i18n";
import { Field, Select, TextArea } from "@/components/ui";

const iso = (d?: Date | null) => (d ? d.toISOString().slice(0, 10) : "");

export async function DriverFormFields({ driver, companies }: { driver?: Driver; companies?: Company[] }) {
  const { t, label } = await getI18n();
  const statuses = ["ONBOARDING", "ACTIVE", "ON_LEAVE", "SUSPENDED", "ABROAD", "EXITED"];
  const nafath = ["NOT_STARTED", "PENDING", "DONE", "CANCELLED"];
  return (
    <div className="space-y-6">
      <fieldset className="grid gap-4 md:grid-cols-3">
        {companies && !driver && (
          <Select label={t.company} name="companyId" required options={companies.map((c) => ({ value: c.id, label: `${c.code} · ${c.nameEn}` }))} />
        )}
        <Field label={t.nameEn} name="fullNameEn" required defaultValue={driver?.fullNameEn} />
        <Field label={t.nameAr} name="fullNameAr" defaultValue={driver?.fullNameAr} />
        <Field label={t.iqamaNumber} name="iqamaNumber" defaultValue={driver?.iqamaNumber} placeholder="2xxxxxxxxx" hint={driver?.iqamaLast4 && !driver.iqamaNumber ? `Ends in ${driver.iqamaLast4}` : undefined} />
        <Field label={t.nationality} name="nationality" defaultValue={driver?.nationality} />
        <Field label={t.dateOfBirth} name="dateOfBirth" type="date" defaultValue={iso(driver?.dateOfBirth)} />
        <Field label={t.passport} name="passportNumber" defaultValue={driver?.passportNumber} />
        <Field label={t.occupation} name="occupationOnIqama" defaultValue={driver?.occupationOnIqama} />
        <Field label="Employee code" name="employeeCode" defaultValue={driver?.employeeCode} />
      </fieldset>
      <fieldset className="grid gap-4 md:grid-cols-3">
        <Field label={t.phone} name="phone" defaultValue={driver?.phone} placeholder="05xxxxxxxx" />
        <Field label={t.whatsapp} name="whatsapp" defaultValue={driver?.whatsapp} />
        <Field label={t.email} name="email" type="email" defaultValue={driver?.email} />
        <Field label={t.city} name="city" defaultValue={driver?.city} />
        <Field label={t.bank} name="bankName" defaultValue={driver?.bankName} />
        <Field label={t.iban} name="iban" defaultValue={driver?.iban} placeholder="SA.." />
      </fieldset>
      <fieldset className="grid gap-4 md:grid-cols-3">
        <Select label={t.status} name="status" defaultValue={driver?.status ?? "ONBOARDING"} options={statuses.map((s) => ({ value: s, label: label(s) }))} />
        <Select label={t.nafath} name="nafathStatus" defaultValue={driver?.nafathStatus ?? "NOT_STARTED"} options={nafath.map((s) => ({ value: s, label: label(s) }))} />
        {driver && <Field label="Reason for status change" name="statusNote" />}
        <Field label={t.joinDate} name="joinDate" type="date" defaultValue={iso(driver?.joinDate)} />
        <Field label={t.exitDate} name="exitDate" type="date" defaultValue={iso(driver?.exitDate)} />
      </fieldset>
      <fieldset className="grid gap-4 md:grid-cols-3">
        <Field label={`${t.emergency}: ${t.name}`} name="emergencyContactName" defaultValue={driver?.emergencyContactName} />
        <Field label={`${t.emergency}: ${t.phone}`} name="emergencyContactPhone" defaultValue={driver?.emergencyContactPhone} />
        <Field label={t.homeAddress} name="homeAddress" defaultValue={driver?.homeAddress} />
      </fieldset>
      <TextArea label={t.notes} name="notes" defaultValue={driver?.notes} />
      {driver && (
        <fieldset className="grid gap-4 md:grid-cols-3">
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="needsReview" defaultChecked={driver.needsReview} /> {t.needsReview}</label>
          <div className="md:col-span-2"><Field label={t.reason} name="reviewReason" defaultValue={driver.reviewReason} /></div>
        </fieldset>
      )}
    </div>
  );
}
