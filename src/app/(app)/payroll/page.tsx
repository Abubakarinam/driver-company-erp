import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { dayInRiyadh } from "@/lib/dates";
import { db } from "@/lib/db";
import { fmtPeriod, plural } from "@/lib/format";
import { getI18n } from "@/lib/i18n";
import { loadRuns, loadUnpaid } from "@/lib/payroll/view";
import { CheckCircleIcon, MoneyWavyIcon, WarningIcon } from "@/components/icons";
import { ImportButton, PayList } from "@/components/payroll/forms";
import { Money } from "@/components/riyal";
import { Chip, Empty, PageHead, Section, type Tone } from "@/components/ui";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getI18n()).t.payroll.title };
}

const TONE: Record<string, Tone> = { DRAFT: "warn", APPROVED: "brand", POSTED: "good", CANCELLED: "plain" };

export default async function PayrollPage() {
  const user = await requireUser();
  if (!user.can("payroll.edit") && !user.can("money.view")) redirect("/?denied=1");
  const [{ t, locale }, runs, unpaid, companies] = await Promise.all([getI18n(), loadRuns(user), loadUnpaid(user), db.company.findMany({ where: { organizationId: user.organizationId }, orderBy: { code: "asc" } })]);
  const p = t.payroll;
  const pick = companies.map((c) => ({ id: c.id, name: locale === "ar" && c.nameAr ? c.nameAr : c.nameEn }));
  return (
    <>
      <PageHead title={p.title} sub={p.sub}>{user.can("payroll.edit") && runs.length ? <ImportButton companies={pick} /> : null}</PageHead>
      <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-[minmax(0,1fr)_430px]">
        <div className="grid grid-cols-1 gap-4">
          {runs.length ? runs.map((r) => (
            <Link key={r.id} href={`/payroll/${r.id}`} className={`card block p-6 transition-transform hover:-translate-y-0.5 max-md:p-5 ${r.status === "CANCELLED" ? "opacity-60" : ""}`}>
              <span className="flex flex-wrap items-center gap-2.5"><span className="display me-1 text-[23px]">{fmtPeriod(r.period, locale)}</span><Chip>{r.company}</Chip><Chip tone={TONE[r.status]}>{t.labels.payroll[r.status]}</Chip>{r.unlinked ? <Chip tone="warn">{plural(p.unlinked, r.unlinked, locale)}</Chip> : null}</span>
              <span className="mt-4 flex flex-wrap gap-x-10 gap-y-3">
                {([[p.earned, r.earned], [p.off, -Math.abs(r.off)], [p.net, r.net]] as const).map(([label, v], i) => <span key={label}><span className="block text-[14px] text-ink-2">{label}</span><Money value={v} className={`font-[680] ${i === 2 ? "text-[23px]" : "text-[19px]"}`} /></span>)}
              </span>
              <span className={`mt-4 flex items-center gap-2 border-t border-line pt-3.5 text-[14.5px] ${r.ok ? "text-good" : "text-warn"}`}>{r.ok ? <CheckCircleIcon size={18} weight="fill" /> : <WarningIcon size={18} weight="fill" />}{r.ok ? p.matches : p.matchesNot}<span className="ms-auto text-ink-2">{plural(p.drivers, r.drivers, locale)}</span></span>
            </Link>
          )) : <div className="card"><Empty icon={MoneyWavyIcon} title={p.empty} text={p.emptyText}>{user.can("payroll.edit") ? <ImportButton companies={pick} className="btn btn-primary btn-lg" /> : null}</Empty></div>}
        </div>
        <Section title={p.toPay} className="xl:sticky xl:top-[92px]">
          <p className="-mt-2 mb-2 text-ink-2">{unpaid.length ? p.toPayText : p.toPayEmpty}</p>
          {unpaid.length ? <PayList key={unpaid.map((d) => d.id + d.pay).join()} list={unpaid} today={dayInRiyadh()} canPay={user.can("money.edit")} /> : null}
        </Section>
      </div>
    </>
  );
}
