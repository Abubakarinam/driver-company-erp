import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { fill, fmtMoment, fmtPeriod, plural, sar } from "@/lib/format";
import { getI18n } from "@/lib/i18n";
import { loadSheet } from "@/lib/salary/view";
import { ApproveStep, SheetMenu } from "@/components/salary/approve";
import { RowHead, Who } from "@/components/salary/bits";
import { CheckStep } from "@/components/salary/check";
import { TakeStep } from "@/components/salary/take";
import { WhoStep } from "@/components/salary/who";
import { BankIcon, CaretLeftIcon, CaretRightIcon, CheckIcon, PrinterIcon } from "@/components/icons";
import { Money } from "@/components/riyal";
import { Chip, PageHead } from "@/components/ui";

const STEPS = ["who", "check", "take", "approve"] as const;

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getI18n()).t.salary.title };
}

export default async function SheetPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ step?: string }> }) {
  const user = await requireUser();
  if (!user.can("payroll.edit") && !user.can("money.view")) redirect("/?denied=1");
  const [{ t, locale }, s, { step: asked }] = await Promise.all([getI18n(), params.then((x) => loadSheet(user, x.id)), searchParams]);
  if (!s) notFound();
  const w = t.salary;
  const edit = user.can("payroll.edit");
  const draft = s.status === "DRAFT";
  const todo = {
    who: s.rows.filter((r) => !r.driver && !r.skip).length,
    check: s.rows.reduce((a, r) => a + r.points.filter((p) => !p.accepted && !["NO_DRIVER", "ID_ROUNDED", "NO_NAME", "NUMBER_SHAPE", "NUMBER_DIGIT", "NUMBER_UNKNOWN", "NUMBER_IS_DATE"].includes(p.code)).length, 0) + (s.totalOk ? 0 : 1),
    take: s.lines.filter((l) => l.needed && !l.decided).length, approve: 0,
  };
  const waiting = todo.who + todo.check + todo.take > 0;
  // One step after the other: a later step stays closed until the ones before it are finished.
  const first = STEPS.find((x) => todo[x] > 0) ?? "approve";
  const reach = (x: (typeof STEPS)[number]) => STEPS.indexOf(x) <= STEPS.indexOf(first);
  const step = STEPS.find((x) => x === asked && reach(x)) ?? first;
  const next = todo[step] === 0 ? STEPS[STEPS.indexOf(step) + 1] : undefined;
  const at = (d: string | null) => (d ? fmtMoment(d, locale, true) : "");
  return (
    <>
      <Link href="/payroll" className="link mb-3 inline-flex items-center gap-1.5"><CaretLeftIcon size={15} weight="bold" className="rtl:rotate-180" />{w.title}</Link>
      <PageHead
        title={fmtPeriod(s.period, locale)}
        sub={<span className="flex flex-wrap items-center gap-x-2.5 gap-y-1"><Chip tone={s.status === "POSTED" ? "good" : draft ? "warn" : "plain"}>{t.labels.payroll[s.status]}</Chip><span dir="auto">{s.fileName}</span><span>{fill(w.uploadedBy, { name: s.uploadedBy ?? "", at: at(s.uploadedAt) })}</span>{s.approvedBy ? <span>{fill(w.approvedBy, { name: s.approvedBy, at: at(s.approvedAt) })}</span> : null}</span>}
      >
        <SheetMenu s={s} canEdit={edit} canCancel={draft ? edit : user.can("salary.approve")} />
      </PageHead>
      {s.sameHand ? <p className="mb-5 text-[14px] text-ink-3">{w.sameHand}</p> : null}
      {s.status === "CANCELLED" ? <p className="mb-5 rounded-2xl bg-sunken px-5 py-4">{fill(w.cancelledBy, { name: s.cancelledBy ?? "", at: at(s.cancelledAt), reason: s.cancelReason ?? "" })}</p> : null}

      {draft ? (
        <>
          <nav aria-label={w.title} className="mb-6 grid grid-cols-4 overflow-hidden rounded-[20px] bg-surface shadow-card max-md:grid-cols-2">
            {STEPS.map((x, i) => {
              const on = x === step;
              const ok = x !== "approve" && reach(x) && todo[x] === 0;
              if (!reach(x)) return (
                <span key={x} aria-disabled className="flex min-h-[74px] items-center gap-3 px-5 py-3 text-ink-3">
                  <span className="grid size-8 shrink-0 place-items-center rounded-full bg-sunken text-[14px] font-[700]"><span className="num">{i + 1}</span></span>
                  <span className="leading-tight"><span className="block font-[600]">{w.steps[x]}</span><span className="text-[13px]">{w.later}</span></span>
                </span>
              );
              return (
                <Link key={x} href={`/payroll/sheet/${s.id}?step=${x}`} scroll={false} aria-current={on ? "step" : undefined} className={`flex min-h-[74px] items-center gap-3 px-5 py-3 transition-colors ${on ? "bg-ink text-surface" : "hover:bg-raised"}`}>
                  <span className={`grid size-8 shrink-0 place-items-center rounded-full text-[14px] font-[700] ${ok ? "bg-good-mark text-white" : on ? "bg-surface text-ink" : "bg-warn-soft text-warn"}`}>{ok ? <CheckIcon size={17} weight="bold" /> : <span className="num">{i + 1}</span>}</span>
                  <span className="leading-tight"><span className="block font-[640]">{w.steps[x]}</span><span className={`text-[13px] ${on ? "opacity-75" : "text-ink-3"}`}>{ok ? w.ready : x === "approve" ? w.lastStep : plural(w.toDo, todo[x], locale)}</span></span>
                </Link>
              );
            })}
          </nav>
          <header className="mb-5 flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
            <div className="max-w-[72ch]"><h2 className="head text-[23px]">{w.ask[step][0]}</h2><p className="mt-1 text-ink-2">{step === "take" && !user.can("salary.decide") ? w.takeReadOnly : w.ask[step][1]}</p></div>
            {next ? <Link href={`/payroll/sheet/${s.id}?step=${next}`} scroll={false} className="btn btn-primary btn-lg">{fill(w.next, { step: w.steps[next] })}<CaretRightIcon size={17} weight="bold" className="rtl:rotate-180" /></Link> : null}
          </header>
          {step === "who" ? <WhoStep s={s} canEdit={edit} /> : step === "check" ? <CheckStep s={s} canEdit={edit} /> : step === "take" ? <TakeStep s={s} canDecide={user.can("salary.decide")} /> : <ApproveStep s={s} open={waiting} canApprove={user.can("salary.approve")} />}
        </>
      ) : (
        <>
          <div className="mb-6 flex flex-wrap items-end gap-x-12 gap-y-4 border-y border-line-strong py-5">
            {([[w.sumNet, s.sums.net], [w.sumTake, s.sums.take], [w.sumPay, s.sums.pay]] as const).map(([l, v]) => <div key={l}><p className="text-[14px] text-ink-2">{l}</p><Money value={v} className="display text-[27px]" /></div>)}
            {s.status === "POSTED" ? <div className="ms-auto flex flex-wrap items-center gap-3"><span className="font-[600]">{s.sums.paid >= s.sums.pay ? w.allPaid : fill(w.paidOf, { paid: sar(s.sums.paid, locale), pay: sar(s.sums.pay, locale) })}</span>{s.sums.paid < s.sums.pay ? <Link href="/payroll#pay" className="btn btn-primary"><BankIcon size={19} weight="fill" />{w.goPay}</Link> : null}</div> : null}
          </div>
          <div className="card overflow-x-auto">
            <table className="table min-w-[860px]">
              <thead><tr><th>{w.excel}</th><th>{t.drivers.columns.driver}</th><th className="text-end">{w.sumNet}</th><th className="text-end">{w.take}</th><th className="text-end">{w.getsPaid}</th><th className="text-end">{w.left}</th><th /></tr></thead>
              <tbody>
                {s.lines.map((l) => (
                  <tr key={l.driver.id}>
                    <td className="!p-0"><RowHead n={l.rows.join(", ")} className="min-h-[62px]" /></td>
                    <td><Link href={`/drivers/${l.driver.id}?tab=pay`} className="hover:underline"><Who p={l.driver} locale={locale} size={38} /></Link></td>
                    <td className="text-end"><Money value={l.net} className={l.net < 0 ? "text-bad" : ""} /></td>
                    <td className="text-end">{l.take || l.already ? <><Money value={l.take} className="font-[600]" />{l.already ? <span className="block text-[12.5px] text-ink-3">{fill(w.alreadyTag, { amount: sar(l.already, locale) })}</span> : null}</> : <span className="text-ink-3">–</span>}</td>
                    <td className="text-end"><Money value={l.pay} className="text-[16px] font-[680]" /></td>
                    <td className="text-end">{l.after ? <Money value={l.after} /> : <span className="text-ink-3">–</span>}</td>
                    <td className="text-end whitespace-nowrap">{s.status === "POSTED" ? <>{l.pay > 0 ? <Chip tone={l.paid >= l.pay ? "good" : "warn"}>{l.paid >= l.pay ? w.allPaid : t.payroll.toPay}</Chip> : null}{l.id ? <a href={`/print/slip/${l.id}`} target="_blank" rel="noreferrer" aria-label={w.slip} title={w.slip} className="btn btn-quiet btn-icon btn-sm ms-1"><PrinterIcon size={19} weight="duotone" /></a> : null}</> : null}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </>
  );
}
