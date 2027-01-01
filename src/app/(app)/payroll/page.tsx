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
import { CaretRightIcon } from "@/components/icons";
import { ImportButton, PayList } from "@/components/payroll/forms";
import { SalaryFiles, UploadButton } from "@/components/salary/upload";
import { Money, Say } from "@/components/riyal";
import { Chip, LinkTabs, PageHead, Section, type Tone } from "@/components/ui";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getI18n()).t.salary.title };
}

const TONE: Record<string, Tone> = { DRAFT: "warn", APPROVED: "brand", POSTED: "good", CANCELLED: "plain" };

export default async function PayrollPage({ searchParams }: { searchParams: Promise<{ year?: string }> }) {
  const user = await requireUser();
  if (!user.can("payroll.edit") && !user.can("money.view")) redirect("/?denied=1");
  const [{ t, locale }, sheets, runs, unpaid, companies] = await Promise.all([getI18n(), loadSheets(user), loadRuns(user), loadUnpaid(user), db.company.findMany({ where: { organizationId: user.organizationId }, orderBy: { code: "asc" } })]);
  const w = t.salary;
  const years = [...new Set(sheets.map((s) => s.period.slice(0, 4)))];
  const asked = (await searchParams).year;
  const year = years.find((y) => y === asked) ?? years[0];
  const p = t.payroll;
  const edit = user.can("payroll.edit");
  const pick = companies.map((c) => ({ id: c.id, name: locale === "ar" && c.nameAr ? c.nameAr : c.nameEn }));
  return (
    <>
      <PageHead title={w.title} sub={w.sub}>{edit ? <><SalaryFiles />{sheets.length ? <UploadButton companies={pick} /> : null}</> : null}</PageHead>
      <div className="grid grid-cols-1 items-start gap-8 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="grid grid-cols-1 gap-4">
          {years.length > 1 ? <LinkTabs label={w.title} items={years.map((y) => ({ href: `/payroll?year=${y}`, on: y === year, label: <span className="num">{y}</span> }))} /> : null}
          {sheets.length ? (
            <ul className="card divide-y divide-line overflow-hidden">
              <li aria-hidden className="grid grid-cols-[minmax(0,1.3fr)_repeat(3,minmax(0,0.8fr))_150px_16px] gap-x-4 bg-canvas px-4 py-2 text-sm text-ink-2 max-md:hidden"><span>{w.period}</span><span className="text-end">{w.sumNet}</span><span className="text-end">{w.sumTake}</span><span className="text-end">{w.sumPay}</span><span>{t.common.status}</span><span /></li>
              {sheets.filter((s) => s.period.startsWith(year!)).map((s) => (
                <li key={s.id}>
                  <Link href={`/payroll/sheet/${s.id}`} className={`grid grid-cols-[minmax(0,1.3fr)_repeat(3,minmax(0,0.8fr))_150px_16px] items-center gap-x-4 gap-y-1 px-4 py-3 transition-colors hover:bg-canvas max-md:grid-cols-[minmax(0,1fr)_auto] ${s.status === "CANCELLED" ? "opacity-60" : ""}`}>
                    <span className="min-w-0 leading-snug"><span className="block font-medium">{fmtPeriod(s.period, locale)}{companies.length > 1 ? <span className="font-normal text-ink-2"> · {s.company}</span> : null}</span><span className="block truncate text-sm text-ink-3">{plural(w.drivers, s.drivers, locale)}, {fmtMoment(s.at, locale)}</span></span>
                    <span className="text-end max-md:hidden"><Money value={s.net} /></span>
                    <span className="text-end max-md:hidden">{s.take ? <Money value={-s.take} /> : <span className="text-ink-3">–</span>}</span>
                    <span className="text-end"><Money value={s.status === "POSTED" ? s.pay : s.net - s.take} className="font-medium" /></span>
                    <span className="leading-snug max-md:col-span-2"><Chip tone={TONE[s.status]}>{t.labels.payroll[s.status]}</Chip><span className="block text-sm text-ink-3">{s.status === "POSTED" ? (s.paid >= s.pay ? w.allPaid : <Say>{fill(w.paidOf, { paid: sar(s.paid, locale), pay: sar(s.pay, locale) })}</Say>) : s.unknown && s.status === "DRAFT" ? `${w.steps.who}: ${plural(w.drivers, s.unknown, locale)}` : null}</span></span>
                    <CaretRightIcon size={14} className="text-ink-3 max-md:hidden rtl:rotate-180" />
                  </Link>
                </li>
              ))}
            </ul>
          ) : null}
          {sheets.length ? null : (
            <section className="card p-8 max-md:p-5">
              <h2 className="display text-xl">{w.empty}</h2>
              <p className="mt-2 max-w-[60ch] text-ink-2">{w.emptyText}</p>
              <ol className="mt-6 grid gap-x-6 gap-y-3 sm:grid-cols-2">{w.how.map((x) => <li key={x} className="flex items-start gap-3 border-t border-line pt-3 font-medium">{x}</li>)}</ol>
              {edit ? <div className="mt-7"><UploadButton companies={pick} /></div> : null}
            </section>
          )}
          {edit || runs.length ? (
            <details open={runs.length > 0 && !sheets.length} className="mt-2">
              <summary className="link inline-flex min-h-10 items-center">{w.app}</summary>
              <div className="mt-3 grid gap-3">
                <p className="text-ink-2">{p.sub}</p>
                {edit ? <div><ImportButton companies={pick} className="btn btn-plain" /></div> : null}
                {runs.map((r) => <Link key={r.id} href={`/payroll/${r.id}`} className={`card flex flex-wrap items-center gap-x-5 gap-y-2 px-6 py-4 hover:bg-raised ${r.status === "CANCELLED" ? "opacity-60" : ""}`}><span className="head flex-1 text-lg">{fmtPeriod(r.period, locale)}</span><Chip>{r.company}</Chip><Chip tone={TONE[r.status]}>{t.labels.payroll[r.status]}</Chip><Money value={r.net} className="text-lg font-semibold" /></Link>)}
              </div>
            </details>
          ) : null}
        </div>
        <Section id="pay" title={p.toPay} className="xl:sticky xl:top-7">
          <p className="-mt-2 mb-2 text-ink-2">{unpaid.length ? p.toPayText : p.toPayEmpty}</p>
          {unpaid.length ? <PayList key={unpaid.map((d) => d.id + d.pay).join()} list={unpaid} today={dayInRiyadh()} canPay={user.can("money.edit")} /> : null}
        </Section>
      </div>
    </>
  );
}
