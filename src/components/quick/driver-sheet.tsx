"use client";

import { useState } from "react";
import { saveDriverAction } from "@/actions/drivers";
import { NoteField, SelectField, SheetForm, TextField } from "../form";
import { useI18n } from "../i18n";
import { FileField } from "../photos";
import { useOptions } from "./options";

export interface DriverValues {
  id: string; companyId: string; photoFileId: string | null; fullNameEn: string; fullNameAr: string | null; iqamaNumber: string | null; employeeCode: string | null; nationality: string | null;
  dateOfBirth: string; gender: string | null; occupationOnIqama: string | null; passportNumber: string | null; phone: string | null; whatsapp: string | null; email: string | null; city: string | null;
  homeAddress: string | null; bankName: string | null; iban: string | null; nafathStatus: string; joinDate: string; emergencyContactName: string | null; emergencyContactPhone: string | null; notes: string | null;
}

const NATIONS = ["Pakistan", "India", "Bangladesh", "Nepal", "Yemen", "Egypt", "Sudan", "Syria", "Philippines", "Saudi Arabia", "Afghanistan", "Sri Lanka", "Kenya", "Uganda", "Ethiopia"];
const BANKS = ["Al Rajhi Bank", "Saudi National Bank", "Riyad Bank", "Alinma Bank", "STC Bank", "Arab National Bank", "Bank Albilad", "Bank AlJazira", "Banque Saudi Fransi", "SAB", "urpay", "D360 Bank"];

const Group = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <fieldset className="grid grid-cols-2 gap-x-4 gap-y-4 border-t border-line pt-5 max-sm:grid-cols-1">
    <legend className="head float-start mb-4 w-full pt-5 text-[17px]">{title}</legend>
    <div className="clear-both hidden" />
    {children}
  </fieldset>
);

export function DriverSheet({ open, onClose, driver, onDone }: { open: boolean; onClose: () => void; driver?: DriverValues; onDone?: (id: string) => void }) {
  const { t, locale } = useI18n();
  const o = useOptions();
  const f = t.drivers.fields;
  const s = t.drivers.sections;
  const [phone, setPhone] = useState(driver?.phone ?? "");
  const companies = o?.companies ?? [];
  const v = (k: keyof DriverValues) => (driver?.[k] as string | null) ?? "";

  return (
    <SheetForm
      open={open} onClose={onClose} wide title={driver ? t.drivers.editTitle : t.drivers.createTitle} sub={driver ? undefined : t.drivers.createSub} action={saveDriverAction}
      submit={driver ? t.common.save : t.drivers.createSubmit} onDone={(r) => onDone?.((r.data as { id: string }).id)}
    >
      {driver ? <input type="hidden" name="id" value={driver.id} /> : null}
      <div className="grid grid-cols-[168px_1fr] items-start gap-6 max-sm:grid-cols-1">
        <FileField name="photo" label={t.drivers.photo} text={t.common.addPhoto} pdf={false} currentId={driver?.photoFileId} className="aspect-[4/5] max-sm:mx-auto max-sm:w-[168px]" />
        <div className="grid gap-4">
          <TextField label={f.fullNameEn} name="fullNameEn" defaultValue={v("fullNameEn")} dir="ltr" autoComplete="off" />
          <TextField label={f.fullNameAr} name="fullNameAr" defaultValue={v("fullNameAr")} dir="rtl" autoComplete="off" />
          {companies.length === 1 ? <input type="hidden" name="companyId" value={companies[0].id} /> : (
            <SelectField key={companies.length} label={f.company} name="companyId" defaultValue={driver?.companyId} options={companies.map((c) => ({ value: c.id, label: `${c.code} · ${locale === "ar" && c.nameAr ? c.nameAr : c.name}` }))} />
          )}
        </div>
      </div>

      <Group title={s.personal}>
        <TextField label={f.iqamaNumber} name="iqamaNumber" defaultValue={v("iqamaNumber")} hint={f.iqamaHint} inputMode="numeric" maxLength={12} ltr />
        <TextField label={f.nationality} name="nationality" defaultValue={v("nationality")} list="nations" />
        <datalist id="nations">{NATIONS.map((n) => <option key={n} value={n} />)}</datalist>
        <TextField label={f.dateOfBirth} name="dateOfBirth" type="date" defaultValue={v("dateOfBirth")} />
        <TextField label={f.passportNumber} name="passportNumber" defaultValue={v("passportNumber")} ltr />
        <TextField label={f.occupationOnIqama} name="occupationOnIqama" defaultValue={v("occupationOnIqama")} />
        <SelectField label={f.gender} name="gender" defaultValue={v("gender")} empty="—" options={[{ value: "Male", label: f.male }, { value: "Female", label: f.female }]} />
      </Group>

      <Group title={s.contact}>
        <TextField label={f.phone} name="phone" type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="05X XXX XXXX" ltr />
        <TextField label={f.whatsapp} name="whatsapp" type="tel" defaultValue={v("whatsapp")} hint={f.whatsappHint} ltr />
        <TextField label={f.city} name="city" defaultValue={v("city")} />
        <TextField label={f.email} name="email" type="email" defaultValue={v("email")} ltr />
      </Group>

      <Group title={s.work}>
        <TextField label={f.joinDate} name="joinDate" type="date" defaultValue={v("joinDate")} />
        <TextField label={f.employeeCode} name="employeeCode" defaultValue={v("employeeCode")} ltr />
        <SelectField label={f.nafathStatus} name="nafathStatus" defaultValue={driver?.nafathStatus ?? "NOT_STARTED"} options={Object.entries(t.labels.nafath).map(([value, label]) => ({ value, label }))} />
        {driver ? null : (
          <SelectField label={f.status} name="status" defaultValue="ACTIVE" options={(["ACTIVE", "ONBOARDING", "ON_LEAVE", "ABROAD"] as const).map((x) => ({ value: x, label: t.labels.status[x] }))} />
        )}
      </Group>

      <Group title={s.bank}>
        <TextField label={f.bankName} name="bankName" defaultValue={v("bankName")} list="banks" />
        <datalist id="banks">{BANKS.map((n) => <option key={n} value={n} />)}</datalist>
        <TextField label={f.iban} name="iban" defaultValue={v("iban")} placeholder="SA00 0000 0000 0000 0000 0000" ltr />
      </Group>

      <Group title={s.emergency}>
        <TextField label={f.emergencyContactName} name="emergencyContactName" defaultValue={v("emergencyContactName")} />
        <TextField label={f.emergencyContactPhone} name="emergencyContactPhone" defaultValue={v("emergencyContactPhone")} ltr />
        <TextField label={f.homeAddress} name="homeAddress" defaultValue={v("homeAddress")} className="col-span-full" />
      </Group>
      <div className="border-t border-line pt-5"><NoteField label={f.notes} name="notes" defaultValue={v("notes")} /></div>
    </SheetForm>
  );
}
