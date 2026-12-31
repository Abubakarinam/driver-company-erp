import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { dayInRiyadh } from "@/lib/dates";
import { db } from "@/lib/db";
import { fill, fmtMoment, fmtPeriod, plural, sar } from "@/lib/format";
import { getI18n } from "@/lib/i18n";
import { loadRuns, loadUnpaid } from "@/lib/payroll/view";
import { loadSheets } from "@/lib/salary/view";
import { FileXlsIcon, MoneyWavyIcon } from "@/components/icons";
import { ImportButton, PayList } from "@/components/payroll/forms";
import { SalaryFiles, UploadButton } from "@/components/salary/upload";
import { Money } from "@/components/riyal";
import { Chip, PageHead, Section, type Tone } from "@/components/ui";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getI18n()).t.salary.title };
}

const TONE: Record<string, Tone> = { DRAFT: "warn", APPROVED: "brand", POSTED: "good", CANCELLED: "plain" };

export default async function PayrollPage() {
  const user = await requireUser();
  if (!user.can("payroll.edit") && !user.can("money.view")) redirect("/?denied=1");
  const [{ t, locale }, sheets, runs, unpaid, companies] = await Promise.all([getI18n(), loadSheets(user), loadRuns(user), loadUnpaid(user), db.company.findMany({ where: { organizationId: user.organizationId }, orderBy: { code: "asc" } })]);
  const w = t.salary;
  const p = t.payroll;
  const edit = user.can("payroll.edit");
  const pick = companies.map((c) => ({ id: c.id, name: locale === "ar" && c.nameAr ? c.nameAr : c.nameEn }));
  return (
    <>
      <PageHead title={w.title} sub={w.sub}>{edit ? <><SalaryFiles />{sheets.length ? <UploadButton companies={pick} /> : null}</> : null}</PageHead>
      <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-[minmax(0,1fr)_430px]">
        <div className="grid grid-cols-1 gap-4">
          {sheets.map((s) => (
            <Link key={s.id} href={`/payroll/sheet/${s.id}`} className={`card flex overflow-hidden transition-transform hover:-translate-y-0.5 ${s.status === "CANCELLED" ? "opacity-60" : ""}`}>
              <span className="grid w-[70px] shrink-0 place-items-center border-e border-line bg-raised text-[#1d7a45] max-sm:w-12 dark:text-good"><FileXlsIcon size={34} weight="duotone" /></span>
              <span className="min-w-0 flex-1 p-6 max-md:p-5">
                <span className="flex flex-wrap items-center gap-2.5"><span className="display me-1 text-[23px]">{fmtPeriod(s.period, locale)}</span>{companies.length > 1 ? <Chip>{s.company}</Chip> : null}<Chip tone={TONE[s.status]}>{t.labels.payroll[s.status]}</Chip>{s.unknown && s.status === "DRAFT" ? <Chip tone="warn">{w.steps.who}: {plural(w.toDo, s.unknown, locale)}</Chip> : null}</span>
                <span className="mt-4 flex flex-wrap gap-x-10 gap-y-3">
                  {([[w.sumNet, s.net], [w.sumTake, s.take], ...(s.status === "POSTED" ? [[w.sumPay, s.pay]] : [])] as [string, number][]).map(([label, v]) => <span key={label}><span className="block text-[14px] text-ink-2">{label}</span><Money value={v} className="text-[20px] font-[680]" /></span>)}
                </span>
                <span className="mt-4 flex flex-wrap items-center justify-between gap-x-6 gap-y-1 border-t border-line pt-3.5 text-[14px] text-ink-2"><span className="truncate" dir="auto">{s.fileName}</span><span>{s.status === "POSTED" ? (s.paid >= s.pay ? w.allPaid : fill(w.paidOf, { paid: sar(s.paid, locale), pay: sar(s.pay, locale) })) : `${plural(w.drivers, s.drivers, locale)}, ${fmtMoment(s.at, locale)}`}</span></span>
              </span>
            </Link>
          ))}
          {sheets.length ? null : (
            <section className="card p-8 max-md:p-5">
              <span className="grid size-16 place-items-center rounded-3xl bg-good-soft text-good"><FileXlsIcon size={36} weight="duotone" /></span>
              <h2 className="display mt-5 text-[27px]">{w.empty}</h2>
              <p className="mt-2 max-w-[60ch] text-ink-2">{w.emptyText}</p>
              <ol className="mt-6 grid gap-x-6 gap-y-3 sm:grid-cols-2">{w.how.map((x) => <li key={x} className="flex items-start gap-3 border-t border-line pt-3 font-[560]"><MoneyWavyIcon size={20} weight="duotone" className="mt-0.5 shrink-0 text-brand-text" />{x}</li>)}</ol>
              {edit ? <div className="mt-7"><UploadButton companies={pick} /></div> : null}
            </section>
          )}
          {edit || runs.length ? (
            <details open={runs.length > 0 && !sheets.length} className="mt-2">
              <summary className="link inline-flex min-h-10 items-center">{w.app}</summary>
              <div className="mt-3 grid gap-3">
                <p className="text-ink-2">{p.sub}</p>
                {edit ? <div><ImportButton companies={pick} className="btn btn-plain" /></div> : null}
                {runs.map((r) => <Link key={r.id} href={`/payroll/${r.id}`} className={`card flex flex-wrap items-center gap-x-5 gap-y-2 px-6 py-4 hover:shadow-float ${r.status === "CANCELLED" ? "opacity-60" : ""}`}><span className="head flex-1 text-[18px]">{fmtPeriod(r.period, locale)}</span><Chip>{r.company}</Chip><Chip tone={TONE[r.status]}>{t.labels.payroll[r.status]}</Chip><Money value={r.net} className="text-[17px] font-[680]" /></Link>)}
              </div>
            </details>
          ) : null}
        </div>
        <Section id="pay" title={p.toPay} className="xl:sticky xl:top-[92px]">
          <p className="-mt-2 mb-2 text-ink-2">{unpaid.length ? p.toPayText : p.toPayEmpty}</p>
          {unpaid.length ? <PayList key={unpaid.map((d) => d.id + d.pay).join()} list={unpaid} today={dayInRiyadh()} canPay={user.can("money.edit")} /> : null}
        </Section>
      </div>
    </>
  );
}
