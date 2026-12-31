import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { loadBox, loadHolders, loadWaiting, pickBox, type BoxView } from "@/lib/cash/view";
import { addMonths, currentPeriod } from "@/lib/dates";
import { fill, fmtMoment, fmtPeriod, sar } from "@/lib/format";
import { getI18n } from "@/lib/i18n";
import { Avatar } from "@/components/avatar";
import { MoneyBar } from "@/components/cash/bar";
import { BAR_COLOR } from "@/components/cash/colors";
import { Entries } from "@/components/cash/entries";
import { Envelopes, RejectedCard, RequestCard, WaitingCard } from "@/components/cash/envelope";
import { MonthEnd } from "@/components/cash/close";
import { InkFilter, Stamp } from "@/components/cash/stamp";
import { CheckIcon, HandArrowDownIcon, HandArrowUpIcon, PrinterIcon, ReceiptIcon, VaultIcon } from "@/components/icons";
import { QuickButton } from "@/components/quick/provider";
import { Tiles } from "@/components/quick/tiles";
import { BigMoney, Money } from "@/components/riyal";
import { Chip, Empty, LinkTabs, PageHead, Section } from "@/components/ui";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getI18n()).t.cash.title };
}

export default async function CashPage({ searchParams }: { searchParams: Promise<{ box?: string }> }) {
  const user = await requireUser();
  const manages = user.can("cash.give");
  if (!manages && !user.can("cash.hold") && !user.can("money.view")) redirect("/?denied=1");
  const [{ t, locale }, params, holders, waiting] = await Promise.all([getI18n(), searchParams, loadHolders(user.organizationId), loadWaiting(user)]);
  const seesAll = manages || user.can("money.view");
  const id = await pickBox(user, params.box, holders);
  const box = id ? await loadBox(user, id) : null;
  const now = currentPeriod();
  const given = box?.handovers.filter((h) => h.status === "PENDING" && !box.mine) ?? [];

  return (
    <>
      <InkFilter />
      <PageHead title={box?.mine || !box ? t.cash.mine : fill(t.cash.boxOf, { name: box.holder.name })}>
        {box ? <Link className="btn btn-plain" href={`/print/cash/${box.id}`} target="_blank"><PrinterIcon size={19} weight="duotone" />{t.cash.slip}</Link> : null}
        <QuickButton q={{ kind: "askCash" }} className={`btn ${manages ? "hidden" : "btn-plain"}`}><HandArrowDownIcon size={20} weight="duotone" />{t.cash.ask}</QuickButton>
        <QuickButton q={{ kind: "giveCash" }} className="btn btn-primary"><HandArrowUpIcon size={20} weight="fill" />{t.cash.give}</QuickButton>
      </PageHead>

      <Envelopes items={waiting.mine} />
      {waiting.requests.length + waiting.ownRequests.length + waiting.rejected.length + given.length ? (
        <div className="mb-5 grid gap-3">
          {waiting.requests.map((h) => <RequestCard key={h.id} h={h} />)}
          {waiting.ownRequests.map((h) => <WaitingCard key={h.id} h={h} mine />)}
          {given.map((h) => <WaitingCard key={h.id} h={h} mine={false} />)}
          {waiting.rejected.filter((h) => !waiting.rejected.some((x) => x.to.id === h.to.id && x.at > h.at)).map((h) => <RejectedCard key={h.id} h={h} />)}
        </div>
      ) : null}

      {seesAll && holders.length > 1 ? (
        <nav aria-label={t.cash.everyone} className="mb-5 grid grid-cols-[repeat(auto-fill,minmax(296px,1fr))] gap-3">
          {holders.map((h) => {
            const on = h.id === box?.holder.id;
            return (
              <Link key={h.id} href={`/cash?box=${h.boxId}`} aria-current={on ? "page" : undefined} className={`flex items-center gap-3.5 rounded-[20px] px-4 py-3.5 transition-shadow ${on ? "bg-surface shadow-[0_0_0_2.5px_var(--brand-text)]" : "bg-surface/60 hover:bg-surface hover:shadow-card"}`}>
                <Avatar name={h.name} photoId={h.photoId} size={46} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-[620]">{h.name}</span>
                  <span className="block truncate text-[13.5px] text-ink-2">{t.labels.role[h.role as keyof typeof t.labels.role]}{h.waiting ? ` · ${t.cash.stampWaiting}` : ""}</span>
                </span>
                <Money value={h.left} whole={Number.isInteger(h.left)} className="text-[17px] font-[680]" />
              </Link>
            );
          })}
        </nav>
      ) : null}

      {!box ? (
        <div className="card">
          <Empty icon={VaultIcon} title={manages ? t.cash.nobody : t.cash.noBox} text={manages ? t.cash.nobodyText : t.cash.noBoxText}>
            <QuickButton q={{ kind: "giveCash" }} className="btn btn-primary btn-lg">{t.cash.give}</QuickButton>
            <QuickButton q={{ kind: "askCash" }} className={manages ? "hidden" : "btn btn-plain btn-lg"}>{t.cash.ask}</QuickButton>
          </Empty>
        </div>
      ) : (
        <>
          {box.months.length > 1 ? (
            <LinkTabs
              label={t.cash.months} className="mb-3"
              items={box.months.slice(0, 12).map((m) => ({
                href: `/cash?box=${m.id}`, on: m.id === box.id,
                label: <>{m.status === "CLOSED" ? <CheckIcon size={15} weight="bold" className="opacity-70" /> : null}{fmtPeriod(m.period, locale, m.period.slice(0, 4) !== now.slice(0, 4))}</>,
              }))}
            />
          ) : null}
          <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1fr)_352px]">
            <div className="grid min-w-0 grid-cols-1 content-start gap-5">
              <Hero box={box} t={t} locale={locale} />
              {box.mine && box.status === "OPEN" ? (
                <Tiles keys={["borrow", "office", "carCost", "salary", "repaid"]} />
              ) : null}
              <Section title={t.cash.entries}>
                {box.entries.length ? <Entries entries={box.entries} open={box.status === "OPEN"} canUndo={box.mine || manages} period={fmtPeriod(box.period, locale)} /> : (
                  <Empty icon={ReceiptIcon} title={fill(t.cash.entriesEmpty, { period: fmtPeriod(box.period, locale) })} text={box.mine && box.status === "OPEN" ? t.cash.entriesEmptyText : undefined} className="py-8" />
                )}
              </Section>
            </div>
            <aside className="grid min-w-0 grid-cols-1 content-start gap-5 max-xl:order-first max-xl:grid-cols-2 max-md:order-none max-md:grid-cols-1 xl:sticky xl:top-[92px] xl:self-start">
              <Section>
                <Sum box={box} t={t} locale={locale} />
                <div className="mt-5 empty:hidden"><MonthEnd box={box} canGive={manages} due={box.period < now} /></div>
              </Section>
              <Section title={t.cash.handovers}>
                {box.handovers.filter((h) => h.status !== "CANCELLED").length ? (
                  <ul className="grid gap-4">
                    {box.handovers.filter((h) => h.status !== "CANCELLED").map((h) => (
                      <li key={h.id} className="flex items-center gap-3">
                        <div className="min-w-0 flex-1">
                          <Money value={h.amount} className="text-[17px] font-[670]" />
                          <p className="text-[13.5px] text-ink-2">{[h.from ? fill(t.cash.by, { name: h.from }) : null, fmtMoment(h.answeredAt ?? h.at, locale)].filter(Boolean).join(" · ")}</p>
                          {h.note ? <p className="text-[13.5px] text-ink-3" dir="auto">{h.note}</p> : null}
                        </div>
                        {h.status === "CONFIRMED" ? <Stamp size="sm" text={t.cash.stamp} /> : h.status === "REJECTED" ? <Stamp size="sm" tone="bad" text={t.cash.stampRejected} /> : h.status === "DECLINED" ? <Chip>{t.cash.requestDecline}</Chip> : <Stamp size="sm" tone="wait" text={t.cash.stampWaiting} />}
                      </li>
                    ))}
                  </ul>
                ) : <p className="text-ink-2">{t.common.none}</p>}
              </Section>
              <Borrowers box={box} t={t} locale={locale} />
            </aside>
          </div>
        </>
      )}
    </>
  );
}

type Words = { box: BoxView; t: Awaited<ReturnType<typeof getI18n>>["t"]; locale: "en" | "ar" };

function Hero({ box, t, locale }: Words) {
  const { totals } = box;
  const period = fmtPeriod(box.period, locale);
  return (
    <section className="card p-7 max-md:p-5">
      <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-3">
        <div>
          <p className="font-[580] text-ink-2">{period}</p>
          <p className="mt-1 flex flex-wrap items-baseline gap-x-3">
            <BigMoney value={totals.left} className={`text-[clamp(44px,5.6vw,68px)] ${totals.left < 0 ? "text-bad" : ""}`} />
            <span className="text-[17px] font-[560] text-ink-2">{totals.left < 0 ? t.cash.leftMinus : t.cash.left}</span>
          </p>
        </div>
        {totals.waiting ? <Chip tone="warn"><Money value={totals.waiting} /> {t.cash.stampWaiting}</Chip> : null}
      </div>
      <MoneyBar className="mt-6" height={34} label={fill(t.cash.barLabel, { period })} parts={{ ...totals.groups, left: Math.max(0, totals.left) }} />
    </section>
  );
}

/** Given, minus everything it was used for, is what must be left. Also the key to the colours of the bar. */
function Sum({ box, t, locale }: Words) {
  const s = box.totals;
  const before = addMonths(box.period, -1);
  const line = (label: string, value: number, color?: string, plus = false) => (
    <div className="flex items-baseline justify-between gap-4 py-[5px]">
      <dt className="flex items-center gap-2.5 text-ink-2">{color ? <i className="size-3 shrink-0 translate-y-px rounded-[4px]" style={{ background: color }} /> : null}{label}</dt>
      <dd><Money value={value} plus={plus} className="font-[600]" /></dd>
    </div>
  );
  return (
    <dl>
      {s.opening ? line(fill(t.cash.opening, { period: fmtPeriod(before, locale, false) }), s.opening) : null}
      {line(t.cash.given, s.given, undefined, Boolean(s.opening))}
      {s.paidBack ? line(t.cash.paidBack, s.paidBack, undefined, true) : null}
      <div className="my-2 border-t border-dashed border-line-strong" />
      {(["drivers", "salaries", "office", "cars"] as const).map((g) => <div key={g}>{line(t.labels.group[g], -s.groups[g], BAR_COLOR[g])}</div>)}
      {s.difference ? line(t.cash.difference, s.difference, undefined, true) : null}
      {s.returned ? line(t.cash.returned, -s.returned) : null}
      <div className="mt-2 flex items-baseline justify-between gap-4 border-t-2 border-ink pt-3">
        <dt className="head flex items-center gap-2.5 text-[17px]"><i className="size-3 rounded-[4px]" style={{ background: BAR_COLOR.left }} />{t.cash.remaining}</dt>
        <dd><Money value={s.left} className={`text-[21px] font-[720] ${s.left < 0 ? "text-bad" : ""}`} /></dd>
      </div>
      <span className="sr-only">{sar(s.left, locale)}</span>
    </dl>
  );
}

function Borrowers({ box, t, locale }: Words) {
  const by = new Map<string, { name: string; photoId: string | null; total: number }>();
  for (const e of box.entries) {
    if (e.kind !== "DRIVER_BORROWED" || e.undone !== null || !e.driver) continue;
    const x = by.get(e.driver.id) ?? { name: locale === "ar" && e.driver.nameAr ? e.driver.nameAr : e.driver.name, photoId: e.driver.photoId, total: 0 };
    x.total -= e.amount;
    by.set(e.driver.id, x);
  }
  const list = [...by.entries()].sort((a, b) => b[1].total - a[1].total).slice(0, 6);
  if (!list.length) return null;
  return (
    <Section title={t.cash.topDrivers}>
      <ul className="-mx-2">
        {list.map(([id, d]) => (
          <li key={id}>
            <Link href={`/drivers/${id}?tab=money`} className="row rounded-xl px-2 py-1.5 hover:bg-raised">
              <Avatar name={d.name} photoId={d.photoId} size={36} />
              <span className="min-w-0 flex-1 truncate font-[560]">{d.name}</span>
              <Money value={d.total} className="font-[640]" />
            </Link>
          </li>
        ))}
      </ul>
    </Section>
  );
}
