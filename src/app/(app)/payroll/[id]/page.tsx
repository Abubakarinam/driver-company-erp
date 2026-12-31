import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import type { Dict } from "@/i18n";
import { requireUser } from "@/lib/auth";
import { fill, fmtNumber, fmtPeriod, plural, sar } from "@/lib/format";
import { getI18n } from "@/lib/i18n";
import { loadRun } from "@/lib/payroll/view";
import { Avatar } from "@/components/avatar";
import { CheckCircleIcon, FilesIcon, WarningIcon } from "@/components/icons";
import { LinkIds, RunButtons } from "@/components/payroll/forms";
import { Money } from "@/components/riyal";
import { Chip, PageHead, Section } from "@/components/ui";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getI18n()).t.payroll.title };
}

/** The stored notes are fixed English sentences. Here they are said in the language of the reader. */
function note(w: string, t: Dict): string {
  const n = t.payroll.warn;
  const to = (re: RegExp, text: string) => { const m = w.match(re); return m ? fill(text, { a: m[1], b: m[2], c: m[3] }) : null; };
  return to(/^Basic pay (\S+) does not equal (\S+) orders × (\S+)\.$/, n.basic) ?? to(/^Rate per order is (\S+) but .* is (\S+)\.$/, n.rate) ?? to(/^Distance pay works out to (\S+) SAR per km, expected (\S+)\.$/, n.km)
    ?? to(/^Car rent charged for (\S+) days but the rider worked (\S+) days\.$/, n.rent) ?? (/^Net pay is negative/.test(w) ? n.negative : /not linked/.test(w) ? n.noDriver : /different company/.test(w) ? n.otherCompany : w);
}

export default async function RunPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  if (!user.can("payroll.edit") && !user.can("money.view")) redirect("/?denied=1");
  const [{ t, locale }, r] = await Promise.all([getI18n(), params.then((x) => loadRun(user, x.id))]);
  if (!r) notFound();
  const p = t.payroll;
  const edit = user.can("payroll.edit");
  const unlinked = r.lines.filter((l) => !l.driver);
  const below = r.lines.filter((l) => l.net < 0);
  const col = (v: number) => (v ? <Money value={-v} /> : <span className="text-ink-3">–</span>);
  return (
    <>
      <PageHead title={fmtPeriod(r.period, locale)} sub={<span className="flex flex-wrap items-center gap-2">{locale === "ar" && r.company.nameAr ? r.company.nameAr : r.company.nameEn}<Chip tone={r.status === "POSTED" ? "good" : r.status === "DRAFT" ? "warn" : "plain"}>{t.labels.payroll[r.status]}</Chip></span>}>
        {r.fileId ? <a href={`/files/${r.fileId}?download=1`} className="btn btn-quiet"><FilesIcon size={19} weight="duotone" />{p.source}</a> : null}
        {edit ? <RunButtons run={{ id: r.id, period: r.period, status: r.status, drivers: r.lines.length, unlinked: unlinked.length }} /> : null}
      </PageHead>
      <div className="grid grid-cols-1 gap-5">
        {edit && r.status === "DRAFT" && unlinked.length ? <Section title={plural(p.unlinked, unlinked.length, locale)}><p className="-mt-2 mb-4 text-ink-2">{p.linkText}</p><LinkIds runId={r.id} ids={unlinked.map((l) => l.externalId)} /></Section> : null}
        {r.checks.length ? (
          <Section title={p.checks}>
            <p className={`-mt-1 mb-3 flex items-center gap-2 font-[560] ${r.ok ? "text-good" : "text-warn"}`}>{r.ok ? <CheckCircleIcon size={19} weight="fill" /> : <WarningIcon size={19} weight="fill" />}{r.ok ? p.allMatch : p.someDiffer}</p>
            <div className="overflow-x-auto"><table className="table">
              <thead><tr><th>{p.checkItem}</th><th className="!text-end">{p.checkApp}</th><th className="!text-end">{p.checkOurs}</th><th /></tr></thead>
              <tbody>{r.checks.map((c) => <tr key={c.name}><td>{c.name}</td>{[c.report, c.ours].map((v, i) => <td key={i} className="text-end">{/orders/i.test(c.name) ? <span className="tnum">{fmtNumber(v)}</span> : <Money value={v} />}</td>)}<td className="w-10">{c.ok ? <CheckCircleIcon size={19} weight="fill" className="text-good-mark" /> : <WarningIcon size={19} weight="fill" className="text-warn-mark" />}</td></tr>)}</tbody>
            </table></div>
          </Section>
        ) : null}
        <Section title={p.lines}>
          {below.length ? <p className="-mt-1 mb-3 rounded-2xl bg-warn-soft px-4 py-3 text-warn">{plural(p.negative, below.length, locale, { amount: sar(Math.abs(below.reduce((a, l) => a + l.net, 0)), locale) })}</p> : null}
          <div className="-mx-2 overflow-x-auto px-2"><table className="table min-w-[980px]">
            <thead><tr><th>{t.docs.kinds.drivers}</th>{[p.orders, p.daysWorked, p.km, p.earned, p.penalties, p.cashHeld, p.carRent, p.loans, p.fines, p.net].map((h) => <th key={h} className="!text-end">{h}</th>)}</tr></thead>
            <tbody>
              {r.lines.map((l) => (
                <tr key={l.id}>
                  <td className="min-w-[230px]">
                    <span className="flex items-center gap-3">
                      <Avatar name={l.driver?.name ?? "?"} photoId={l.driver?.photoId} size={36} />
                      <span className="leading-snug">{l.driver ? <Link className="font-[600] hover:underline" href={`/drivers/${l.driver.id}?tab=money`}>{locale === "ar" && l.driver.nameAr ? l.driver.nameAr : l.driver.name}</Link> : <span className="font-[600] text-warn">{p.noDriver}</span>}<span className="num block text-[13px] text-ink-3">{l.externalId}</span></span>
                    </span>
                    {l.warnings.map((w) => <span key={w} className="mt-1 block text-[13px] text-warn">{note(w, t)}</span>)}
                  </td>
                  <td className="tnum text-end">{fmtNumber(l.orders)}</td><td className="tnum text-end">{l.days ?? "–"}</td><td className="tnum text-end">{l.km === null ? "–" : fmtNumber(l.km)}</td>
                  <td className="text-end"><Money value={l.gross} /></td><td className="text-end">{col(l.penalties)}</td><td className="text-end">{col(l.cash)}</td><td className="text-end">{col(l.rent)}</td><td className="text-end">{col(l.loans)}</td><td className="text-end">{col(l.fines)}</td>
                  <td className="text-end"><Money value={l.net} className={`font-[680] ${l.net < 0 ? "text-bad" : ""}`} /></td>
                </tr>
              ))}
            </tbody>
          </table></div>
        </Section>
      </div>
    </>
  );
}
