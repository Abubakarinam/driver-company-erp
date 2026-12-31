"use client";

import { useState } from "react";
import { addAppAction, saveCompanyAction, saveLookAction, saveRuleAction } from "@/actions/settings";
import { BRANDS, type Brand } from "@/lib/brand";
import { fill } from "@/lib/format";
import type { HsPayConfig } from "@/lib/payroll/hungerstation";
import { ActionForm, Check, SelectField, SheetForm, Submit, TextField } from "../form";
import { useI18n } from "../i18n";
import { BuildingsIcon, CheckIcon, PencilSimpleIcon, PlusIcon } from "../icons";
import { FileField } from "../photos";
import { Section } from "../ui";

export function Look({ name, brand, logoId }: { name: string; brand: Brand; logoId: string | null }) {
  const { t } = useI18n();
  const [color, setColor] = useState<Brand>(brand);
  const s = t.settings;
  return (
    <Section title={s.look}>
      <ActionForm action={saveLookAction} className="grid gap-5">
        <div className="grid grid-cols-[132px_minmax(0,1fr)] gap-6 max-sm:grid-cols-1">
          <div>
            <FileField name="logo" label={s.logo} text={s.logoChoose} pdf={false} currentId={logoId} className="aspect-square max-sm:w-32" />
            {logoId ? <div className="mt-2"><Check name="removeLogo" label={s.logoRemove} /></div> : null}
          </div>
          <div className="grid content-start gap-5">
            <TextField label={s.name} name="name" defaultValue={name} hint={s.logoHint} />
            <fieldset>
              <legend className="mb-2 font-[560]">{s.color}</legend>
              <div className="flex flex-wrap gap-3">
                {(Object.keys(BRANDS) as Brand[]).map((b) => (
                  <label key={b} className="grid cursor-pointer justify-items-center gap-1.5 text-[13px] text-ink-2">
                    <input type="radio" name="brand" value={b} checked={color === b} onChange={() => setColor(b)} className="peer sr-only" />
                    <span className="grid size-12 place-items-center rounded-2xl text-white outline-offset-3 outline-[var(--ink)] peer-checked:outline-2 peer-focus-visible:outline-2" style={{ background: BRANDS[b] }}>{color === b ? <CheckIcon size={21} weight="bold" /> : null}</span>
                    {s.colors[b]}
                  </label>
                ))}
              </div>
            </fieldset>
          </div>
        </div>
        <Submit className="btn-primary w-fit">{t.common.save}</Submit>
      </ActionForm>
    </Section>
  );
}

const FIELDS = ["code", "nameEn", "nameAr", "crNumber", "unifiedNumber", "vatNumber", "tgaLicenseNumber", "tgaLicenseCity", "tgaLicenseExpiry", "bankName", "iban", "address"] as const;
export type CompanyView = { id: string; drivers: number; cars: number } & Record<(typeof FIELDS)[number], string>;

export function Companies({ list }: { list: CompanyView[] }) {
  const { t, locale } = useI18n();
  const s = t.settings;
  const [open, setOpen] = useState<{ c: CompanyView | null; on: boolean; n: number } | null>(null);
  const show = (c: CompanyView | null) => setOpen((x) => ({ c, on: true, n: (x?.n ?? 0) + 1 }));
  const wide = ["nameEn", "nameAr", "iban", "address"];
  return (
    <Section title={s.companies} action={<button type="button" className="btn btn-plain btn-sm" onClick={() => show(null)}><PlusIcon size={16} weight="bold" />{s.companyNew}</button>}>
      <ul className="divide-y divide-line">
        {list.map((c) => (
          <li key={c.id} className="row py-3">
            <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-brand-soft text-brand-text"><BuildingsIcon size={25} weight="duotone" /></span>
            <span className="min-w-0 flex-1 leading-snug"><span className="block truncate font-[620]">{locale === "ar" && c.nameAr ? c.nameAr : c.nameEn} <span className="num ms-1 text-[13.5px] font-[560] text-ink-3">{c.code}</span></span><span className="block text-[14px] text-ink-2">{fill(s.companyCount, { drivers: c.drivers, cars: c.cars })}</span></span>
            <button type="button" aria-label={fill(s.companyEdit, { name: c.nameEn })} className="btn btn-quiet btn-icon" onClick={() => show(c)}><PencilSimpleIcon size={19} /></button>
          </li>
        ))}
      </ul>
      {open ? (
        <SheetForm key={open.n} wide open={open.on} onClose={() => setOpen((x) => (x ? { ...x, on: false } : x))} title={open.c ? fill(s.companyEdit, { name: open.c.nameEn }) : s.companyNew} action={saveCompanyAction} submit={t.common.save}>
          {open.c ? <input type="hidden" name="id" value={open.c.id} /> : null}
          <div className="grid grid-cols-2 gap-4 max-sm:grid-cols-1">
            {FIELDS.map((f) => (
              <TextField
                key={f} name={f} label={s.companyFields[f]} hint={f === "code" ? s.companyFields.codeHint : undefined} optional={f !== "code" && f !== "nameEn"} type={f === "tgaLicenseExpiry" ? "date" : "text"}
                ltr={!["nameEn", "nameAr", "bankName", "address", "tgaLicenseCity"].includes(f)} defaultValue={open.c?.[f] ?? ""} className={wide.includes(f) ? "sm:col-span-2" : ""}
              />
            ))}
          </div>
        </SheetForm>
      ) : null}
    </Section>
  );
}

export function Rule({ companies, rules, month }: { companies: { id: string; name: string }[]; rules: Record<string, HsPayConfig>; month: string }) {
  const { t } = useI18n();
  const s = t.settings;
  const [id, setId] = useState(companies[0]?.id ?? "");
  const c = rules[id];
  if (!c) return null;
  return (
    <Section title={s.rule}>
      <p className="-mt-2 mb-4 text-ink-2">{s.ruleText}</p>
      <ActionForm action={saveRuleAction} className="grid gap-4">
        <SelectField label={t.common.company} name="companyId" value={id} onChange={(e) => setId(e.target.value)} options={companies.map((x) => ({ value: x.id, label: x.name }))} />
        <div key={id} className="grid grid-cols-2 gap-4">
          {(["activeOrderRate", "inactiveOrderRate", "activeKmRate", "inactiveKmRate", "carRentPerDay"] as const).map((k) => <TextField key={k} name={k} label={s.ruleFields[k]} type="number" step="0.01" min="0" ltr defaultValue={c[k]} />)}
          <TextField name="from" label={s.ruleFields.from} type="month" defaultValue={month} />
          <div className="col-span-2"><Check name="includeBonusWallet" label={s.ruleFields.includeBonusWallet} defaultChecked={c.includeBonusWallet} /></div>
        </div>
        <Submit className="btn-plain w-fit">{t.common.save}</Submit>
      </ActionForm>
    </Section>
  );
}

export function Apps({ list }: { list: string[] }) {
  const { t } = useI18n();
  const s = t.settings;
  const [n, setN] = useState(0);
  return (
    <Section title={s.apps}>
      <p className="-mt-2 mb-4 flex flex-wrap gap-2">{list.map((a) => <span key={a} className="chip">{a}</span>)}</p>
      <ActionForm key={n} action={addAppAction} onDone={() => setN((x) => x + 1)} className="flex items-end gap-3">
        <TextField label={s.appName} name="name" className="flex-1" />
        <Submit className="btn-plain">{s.appAdd}</Submit>
      </ActionForm>
    </Section>
  );
}
