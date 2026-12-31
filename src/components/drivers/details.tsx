import type { Dict } from "@/i18n";
import type { DriverFile } from "@/lib/drivers/view";
import { fill, fmtDate, fmtPhone, type Locale } from "@/lib/format";
import { groupIban } from "@/lib/iban";
import { wordOf, type Entry } from "@/lib/lists";
import { Copy } from "../copy";

type Line = { label: string; value: string | null | undefined; num?: boolean; copy?: string | null; sub?: string | null; href?: string; wide?: boolean };

function Block({ title, lines, empty }: { title: string; lines: Line[]; empty: string }) {
  return (
    <section className="card p-6 max-md:p-5">
      <h2 className="head mb-3 text-[19px]">{title}</h2>
      <dl className="grid gap-x-6 sm:grid-cols-2">
        {lines.map((x) => (
          <div key={x.label} className={`border-t border-line py-2.5 [&:nth-child(1)]:border-t-0 ${x.wide ? "sm:col-span-2" : "sm:[&:nth-child(2)]:border-t-0"}`}>
            <dt className="text-[13.5px] text-ink-3">{x.label}</dt>
            <dd className={`flex min-h-7 items-center gap-1 font-[560] break-words ${x.value ? "" : "font-normal text-ink-3"}`}>
              {x.value ? (x.href ? <a href={x.href} className="num tnum hover:underline">{x.value}</a> : <span className={x.num ? "num tnum" : ""} dir={x.num ? undefined : "auto"}>{x.value}</span>) : empty}
              {x.value && x.copy !== undefined ? <Copy value={x.copy ?? x.value} label={x.label} /> : null}
              {x.sub ? <span className="ms-1 text-[14px] font-normal text-ink-2">{x.sub}</span> : null}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

/** Everything about the person that is not a paper: who, work, contact, bank and who to call in an emergency. */
export function Details({ d, t, locale, own }: { d: DriverFile; t: Dict; locale: Locale; own: Entry[] }) {
  const v = d.values;
  const f = t.drivers.fields;
  const s = t.drivers.sections;
  const tel = (p: string | null) => (p ? `tel:${p}` : undefined);
  const phone = (p: string | null) => (p ? fmtPhone(p) : null);
  return (
    <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-2">
      <div className="grid gap-5">
        <Block title={s.personal} empty={t.common.notSet} lines={[
          { label: f.fullNameEn, value: v.fullNameEn, copy: null }, { label: f.fullNameAr, value: v.fullNameAr, copy: null },
          { label: f.iqamaNumber, value: d.iqamaShown, num: true, copy: v.iqamaNumber ?? undefined }, { label: f.nationality, value: v.nationality },
          { label: f.dateOfBirth, value: v.dateOfBirth ? fmtDate(v.dateOfBirth, locale) : null, sub: d.age !== null ? fill(f.age, { n: d.age }) : null },
          { label: f.passportNumber, value: v.passportNumber, num: true, copy: null },
          { label: f.languages, value: v.languages }, { label: f.bloodGroup, value: v.bloodGroup, num: true }, { label: f.occupationOnIqama, value: v.occupationOnIqama }, { label: f.gender, value: /^m/i.test(v.gender ?? "") ? f.male : /^f/i.test(v.gender ?? "") ? f.female : v.gender },
        ]} />
        <Block title={s.contact} empty={t.common.notSet} lines={[
          { label: f.phone, value: phone(v.phone), copy: v.phone, href: tel(v.phone), num: true }, { label: f.whatsapp, value: phone(v.whatsapp ?? v.phone), copy: v.whatsapp ?? v.phone, num: true },
          { label: f.email, value: v.email, copy: null, num: true }, { label: f.homeAddress, value: v.homeAddress },
        ]} />
      </div>
      <div className="grid gap-5">
        <Block title={s.work} empty={t.common.notSet} lines={[
          { label: f.company, value: locale === "ar" && d.company.nameAr ? d.company.nameAr : d.company.name }, { label: f.number, value: d.number, num: true, copy: null }, { label: f.kindShort, value: t.drivers.kinds[d.kind] }, { label: f.supervisor, value: d.supervisor },
          { label: f.joinDate, value: v.joinDate ? fmtDate(v.joinDate, locale) : null }, { label: f.nafathStatus, value: t.labels.nafath[v.nafathStatus as keyof typeof t.labels.nafath] },
          { label: f.contractEnd, value: v.contractEnd ? fmtDate(v.contractEnd, locale) : null }, { label: f.city, value: [v.city, v.workArea].filter(Boolean).join(", ") || null }, { label: f.shift, value: v.shift ? t.drivers.shifts[v.shift as "FULL"] : null },
          { label: f.uniformSize, value: v.uniformSize }, { label: f.referredBy, value: v.referredBy }, { label: f.employeeCode, value: v.employeeCode, num: true }, d.exitDate ? { label: f.exitDate, value: fmtDate(d.exitDate, locale) } : { label: f.status, value: [t.labels.status[d.status], d.statusNote].filter(Boolean).join(": ") },
        ]} />
        <Block title={s.bank} empty={t.common.notSet} lines={[{ label: f.iban, value: v.iban ? groupIban(v.iban) : null, num: true, copy: v.iban, wide: true }, { label: f.bankName, value: v.bankName }, { label: f.payMethod, value: v.payMethod ? t.drivers.payMethods[v.payMethod as "CASH"] : null }]} />
        <Block title={s.emergency} empty={t.common.notSet} lines={[{ label: f.emergencyContactName, value: v.emergencyContactName }, { label: f.emergencyContactPhone, value: phone(v.emergencyContactPhone), num: true, copy: v.emergencyContactPhone, href: tel(v.emergencyContactPhone) }]} />
      </div>
      {own.length ? <div className="lg:col-span-2"><Block title={t.drivers.extraTitle} empty={t.common.notSet} lines={own.map((x) => ({ label: wordOf(x, locale), value: v.extra[x.key] ?? null }))} /></div> : null}
      {v.notes ? <section className="card p-6 max-md:p-5 lg:col-span-2"><h2 className="head mb-2 text-[19px]">{s.notes}</h2><p dir="auto" className="whitespace-pre-line text-ink-2">{v.notes}</p></section> : null}
    </div>
  );
}
