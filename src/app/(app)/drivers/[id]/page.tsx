import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import { loadActivity } from "@/lib/activity";
import { requireUser } from "@/lib/auth";
import { loadDriver, type CarTime, type DriverFile } from "@/lib/drivers/view";
import { fill, fmtDate, fmtMoment, fmtNumber, fmtPeriod, fmtPhone, plural, sar, type Locale } from "@/lib/format";
import { getI18n } from "@/lib/i18n";
import type { Dict } from "@/i18n";
import { loadLists } from "@/lib/lists-db";
import { Avatar } from "@/components/avatar";
import { CarPicture } from "@/components/car-picture";
import { CarButtons } from "@/components/cars/buttons";
import { CompareButton } from "@/components/cars/compare";
import { Incidents } from "@/components/cars/incidents";
import { Terms } from "@/components/cars/detail";
import { ConditionCard, CONDITION_TONE, PhotoStack } from "@/components/cars/condition";
import { Costs } from "@/components/costs/list";
import { InkFilter } from "@/components/cash/stamp";
import { Copy } from "@/components/copy";
import { ChargeButton, Statement, StatementLinks } from "@/components/drivers/account";
import { STATUS_TONE } from "@/components/drivers/badge";
import { Details } from "@/components/drivers/details";
import { Apps, DriverButtons, ReviewNote } from "@/components/drivers/head";
import { Gear } from "@/components/drivers/gear";
import { MoveCard, StartMove } from "@/components/drivers/moves";
import { Wallet } from "@/components/drivers/wallet";
import { BankIcon, CaretDownIcon, CarProfileIcon, ClockCounterClockwiseIcon, HandArrowDownIcon, HandCoinsIcon, KeyIcon, ListChecksIcon, MoneyWavyIcon, PlusIcon, PrinterIcon } from "@/components/icons";
import { Plate } from "@/components/plate";
import { QuickButton } from "@/components/quick/provider";
import { BigMoney, Money } from "@/components/riyal";
import { Chip, Empty, LinkTabs, Section } from "@/components/ui";

const TABS = ["file", "money", "costs", "car", "work", "pay", "history"] as const;
type Tab = (typeof TABS)[number];
type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ tab?: string }> };
type Words = { d: DriverFile; t: Dict; locale: Locale };

const driverOf = cache(async (id: string) => loadDriver(await requireUser(), id));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return { title: (await driverOf((await params).id))?.name };
}

export default async function DriverPage({ params, searchParams }: Props) {
  const user = await requireUser();
  const [{ id }, { tab: asked }, { t, locale }] = await Promise.all([params, searchParams, getI18n()]);
  const d = await driverOf(id);
  if (!d) notFound();
  const tabs = TABS.filter((x) => d.money || (x !== "money" && x !== "pay" && x !== "costs"));
  const tab: Tab = tabs.find((x) => x === asked) ?? "file";
  const moving = d.moves.find((m) => !m.closedAt);
  const papers = d.slots.filter((s) => s.paper?.state === "expired" || (s.required && !s.paper)).length;

  return (
    <>
      <InkFilter />
      {d.review ? <ReviewNote id={d.id} reason={d.reviewReason} canEdit={user.can("drivers.edit")} /> : null}
      <Head d={d} t={t} locale={locale} canEdit={user.can("drivers.edit")} />
      <LinkTabs
        label={d.name} className="mt-6 mb-5"
        items={tabs.map((x) => ({ href: x === "file" ? `/drivers/${d.id}` : `/drivers/${d.id}?tab=${x}`, on: x === tab, label: t.drivers.tabs[x], count: x === "file" && papers ? papers : undefined }))}
      />
      {moving && tab !== "work" ? (
        <Link href={`/drivers/${d.id}?tab=work`} className="mb-5 flex flex-wrap items-center gap-x-4 gap-y-1 rounded-card bg-brand-soft px-5 py-4 font-[620] text-brand-text">
          <ListChecksIcon size={25} weight="duotone" className="shrink-0" />
          <span className="flex-1">{fill(t.drivers.moveOpen, { what: moving.kind === "JOIN" ? t.costs.join : t.costs.leave, done: moving.tasks.filter((x) => x.at).length, all: moving.tasks.length })}</span>
          <span className="underline underline-offset-4">{t.drivers.moveShow}</span>
        </Link>
      ) : null}
      {tab === "file" ? (
        <div className="grid gap-8">
          <Wallet driverId={d.id} name={d.name} slots={d.slots} others={d.otherPapers} older={d.olderPapers} canEdit={user.can("documents.edit")} />
          <Details d={d} t={t} locale={locale} own={(await loadLists(user.organizationId)).DRIVER_FIELD.filter((x) => x.on)} />
          <Apps driverId={d.id} apps={d.apps} worksOn={d.worksOn} canEdit={user.can("drivers.edit")} />
        </div>
      ) : tab === "money" ? <MoneyTab d={d} t={t} locale={locale} canEdit={user.can("money.edit")} />
      : tab === "costs" ? (
        <>
          <div className="mb-4 flex justify-end"><QuickButton q={{ kind: "cost", driverId: d.id }}><PlusIcon size={18} weight="bold" />{t.costs.add}</QuickButton></div>
          <Costs list={d.costs ?? []} driverId={d.id} canEdit={user.can("money.edit")} />
        </>
      ) : tab === "work" ? (
        <div className="grid gap-5">
          {moving ? null : (
            <section className="card flex flex-wrap items-center gap-x-6 gap-y-4 p-6 max-md:p-5">
              <div className="min-w-[230px] flex-1"><h2 className="head text-[19px]">{t.drivers.moveNone}</h2><p className="max-w-[62ch] text-ink-2">{t.drivers.moveNoneText}</p></div>
              {user.can("drivers.edit") ? (["JOIN", "LEAVE"] as const).filter((k) => (k === "JOIN" ? d.status === "ONBOARDING" || d.status === "EXITED" || !d.moves.length : d.status !== "EXITED")).map((k) => <StartMove key={k} kind={k} driverId={d.id} name={d.name} freelancer={d.kind === "FREELANCER"} iqamaEnds={d.slots.find((s) => s.type === "IQAMA")?.paper?.expires ?? null} className={k === "JOIN" ? "btn btn-ink" : "btn btn-plain"} />) : null}
            </section>
          )}
          {d.moves.filter((m) => !m.closedAt).map((m) => <MoveCard key={m.id} m={m} driverId={d.id} name={d.name} car={d.carNow?.car.plate ?? null} canEdit={user.can("drivers.edit")} canMoney={user.can("money.edit")} minMonths={user.organization.iqamaMonths} />)}
          <Gear driverId={d.id} name={d.name} gear={d.gear} canEdit={user.can("drivers.edit")} canMoney={user.can("money.edit")} />
          {d.moves.filter((m) => m.closedAt).map((m) => <MoveCard key={m.id} m={m} driverId={d.id} name={d.name} car={null} canEdit={false} canMoney={false} minMonths={0} />)}
        </div>
      ) : tab === "car" ? <CarTab d={d} t={t} locale={locale} />
      : tab === "pay" ? <PayTab d={d} t={t} locale={locale} />
      : <HistoryTab d={d} t={t} locale={locale} />}
    </>
  );
}

/** The badge hangs from the top of the page. Beside it: who it is, what is owed and which car. */
function Head({ d, t, locale, canEdit }: Words & { canEdit: boolean }) {
  const v = d.values;
  const main = locale === "ar" && d.nameAr ? d.nameAr : d.name;
  const other = locale === "ar" ? (d.nameAr ? d.name : null) : d.nameAr;
  const fact = (label: string, value: string | null, copy?: string | null) => (
    <div className="min-w-0">
      <dt className="text-[13.5px] text-ink-3">{label}</dt>
      <dd className="flex min-h-8 items-center gap-0.5 text-[16px] font-[610]">{value ? <><span className="num tnum truncate">{value}</span>{copy ? <Copy value={copy} label={label} /> : null}</> : <span className="font-normal text-ink-3">{t.common.notSet}</span>}</dd>
    </div>
  );
  const m = d.money;
  return (
    <section className="card relative overflow-hidden rounded-[28px]">
      <div aria-hidden className="absolute inset-x-0 top-0 h-[118px] bg-brand-soft max-md:h-[150px]" />
      <div className="relative grid gap-x-9 px-8 pb-8 md:grid-cols-[208px_minmax(0,1fr)] xl:grid-cols-[208px_minmax(0,1fr)_304px] max-md:px-5 max-md:pb-6">
        <div className="relative max-md:mx-auto max-md:w-[176px]">
          <span aria-hidden className="mx-auto block h-9 w-7 bg-brand [clip-path:polygon(0_0,100%_0,100%_100%,50%_78%,0_100%)] max-md:h-6" />
          <div className="relative -mt-2.5 rounded-[26px] bg-surface p-3 pt-7 text-center shadow-float ring-1 ring-line">
            <span aria-hidden className="absolute start-1/2 top-2.5 h-[10px] w-12 -translate-x-1/2 rounded-full bg-sunken shadow-[inset_0_1.5px_2px_rgb(0_0_0/0.25)] rtl:translate-x-1/2" />
            {d.photoId ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={`/files/${d.photoId}?w=480`} alt={d.name} className="aspect-[0.9] w-full rounded-[17px] bg-sunken object-cover object-top" />
            ) : <Avatar name={d.name} size={152} square className="mx-auto" />}
            <p className="num tnum mt-2.5 truncate text-[17px] font-[700]">{d.number}</p>
            <p className="truncate pb-1 text-[13px] text-ink-2">{locale === "ar" && d.company.nameAr ? d.company.nameAr : d.company.name}</p>
          </div>
        </div>

        <div className="min-w-0">
          <div className="flex min-h-[118px] flex-col justify-end pb-4 max-md:min-h-0 max-md:pt-5 max-md:text-center">
            <h1 className="display text-[clamp(27px,3.1vw,40px)]">{main}</h1>
            {other ? <p className="mt-1 text-[19px] text-ink-2"><bdi lang={locale === "ar" ? "en" : "ar"}>{other}</bdi></p> : null}
          </div>
          <div className="mt-5 flex flex-wrap items-center gap-2 max-md:justify-center">
            <Chip tone={STATUS_TONE[d.status]}>{t.labels.status[d.status]}</Chip>
            <Chip tone="brand">{t.drivers.kinds[d.kind]}</Chip>
            {[v.city, v.nationality, v.occupationOnIqama].filter(Boolean).map((x) => <Chip key={x}>{x}</Chip>)}
          </div>
          <dl className="my-5 grid grid-cols-2 gap-x-6 gap-y-3 lg:grid-cols-3">
            {fact(t.drivers.fields.iqamaNumber, d.iqamaShown, v.iqamaNumber)}
            {fact(t.drivers.fields.phone, v.phone && fmtPhone(v.phone), v.phone)}
            {fact(t.drivers.fields.joinDate, v.joinDate ? fmtDate(v.joinDate, locale) : null)}
          </dl>
          <div className="max-md:flex max-md:justify-center"><DriverButtons d={d} canEdit={canEdit} /></div>
        </div>

        <div className="grid content-start gap-3 max-xl:col-span-full max-xl:mt-7 max-xl:grid-cols-2 max-md:grid-cols-1 xl:pt-6">
          {m ? (
            <div className={`rounded-[20px] p-5 shadow-[0_0_0_1px_var(--line)] ${m.net < 0 ? "bg-bad-soft" : m.net > 0 ? "bg-good-soft" : "bg-raised"}`}>
              <p className={`font-[600] ${m.net < 0 ? "text-bad" : m.net > 0 ? "text-good" : "text-ink-2"}`}>{m.net < 0 ? t.money.owesCompany : m.net > 0 ? t.money.companyOwes : t.money.settled}</p>
              <BigMoney value={Math.abs(m.net)} className="mt-1 text-[36px]" />
              <div className="mt-4 flex flex-wrap gap-2">
                <QuickButton q={{ kind: "borrow", driverId: d.id }} className="btn btn-ink btn-sm"><HandCoinsIcon size={18} weight="fill" />{t.money.lend}</QuickButton>
                <QuickButton q={{ kind: "repaid", driverId: d.id }} className="btn btn-sm bg-surface shadow-[inset_0_0_0_1px_var(--line-strong)]"><HandArrowDownIcon size={18} weight="duotone" />{t.money.takeBack}</QuickButton>
              </div>
            </div>
          ) : null}
          <div className="rounded-[20px] bg-raised p-5 shadow-[0_0_0_1px_var(--line)]">
            {d.carNow ? (
              <Link href={`/cars?car=${d.carNow.car.id}`} className="flex items-center gap-4">
                <CarPicture id="head" body={d.carNow.car.body} color={d.carNow.car.color} width={112} />
                <span className="min-w-0 leading-snug"><span className="num block text-[17px] font-[680]">{d.carNow.car.plate}</span><span className="block text-[13.5px] text-ink-2">{fill(t.cars.since, { date: fmtDate(d.carNow.from, locale, "short") })}</span></span>
              </Link>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span className="text-ink-2">{t.drivers.carNone}</span>
                {d.status !== "EXITED" ? <QuickButton q={{ kind: "giveCar", driverId: d.id }} className="btn btn-sm bg-surface shadow-[inset_0_0_0_1px_var(--line-strong)]"><KeyIcon size={18} weight="duotone" />{t.drivers.giveCar}</QuickButton> : null}
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}

function MoneyTab({ d, t, locale, canEdit }: Words & { canEdit: boolean }) {
  const m = d.money!;
  const period = fmtPeriod(m.period, locale);
  const line = (label: string, hint: string | null, value: number) => (
    <div className="flex items-start justify-between gap-4 border-t border-line py-3 first:border-t-0">
      <dt>{label}{hint ? <span className="block text-[13px] text-ink-3">{hint}</span> : null}</dt>
      <dd><Money value={value} className={`text-[17px] font-[660] ${value < 0 ? "text-bad" : ""}`} /></dd>
    </div>
  );
  return (
    <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-[minmax(0,1fr)_336px]">
      <Section title={t.money.statement} action={<StatementLinks driverId={d.id} />}><Statement rows={m.statement} driverId={d.id} canEdit={canEdit} /></Section>
      <aside className="grid gap-5 max-xl:order-first max-xl:grid-cols-2 max-md:grid-cols-1">
        <section className="card grid gap-2.5 p-5">
          <QuickButton q={{ kind: "borrow", driverId: d.id }} className="btn btn-primary btn-lg"><HandCoinsIcon size={22} weight="fill" />{t.money.lend}</QuickButton>
          <div className="grid grid-cols-2 gap-2.5">
            <QuickButton q={{ kind: "salary", driverId: d.id }} className="btn btn-plain px-3"><BankIcon size={19} weight="duotone" />{t.money.paySalary}</QuickButton>
            <QuickButton q={{ kind: "repaid", driverId: d.id }} className="btn btn-plain px-3"><HandArrowDownIcon size={19} weight="duotone" />{t.money.takeBack}</QuickButton>
          </div>
          {canEdit ? <ChargeButton driverId={d.id} /> : null}
        </section>
        <section className="card px-5 py-2.5">
          <dl>
            {line(t.money.pay, t.money.payHint, m.pay)}
            {m.borrowedOpen > 0 ? line(t.money.borrowedOpen, t.money.borrowedHint, -m.borrowedOpen) : null}
            {m.loan || m.loans.some((l) => l.left) ? line(t.money.loans, t.money.loansHint, m.loan) : null}
            {line(fill(t.money.borrowedMonth, { period }), null, m.borrowed)}
            {line(fill(t.money.paidMonth, { period }), null, m.paid)}
          </dl>
        </section>
        {m.loans.length ? (
          <Section title={t.money.loansTitle} className="max-xl:col-span-full">
            <ul className="grid gap-5">
              {m.loans.map((l) => (
                <li key={l.id}>
                  <div className="flex items-baseline justify-between gap-3"><span className="font-[620]">{t.labels.loan[l.type]}</span><Chip tone={l.status === "ACTIVE" ? "brand" : "good"}>{t.labels.loanStatus[l.status]}</Chip></div>
                  <div className="my-2 h-2 overflow-hidden rounded-full bg-sunken"><i className="block h-full rounded-full bg-good-mark" style={{ width: `${(1 - l.left / l.total) * 100}%` }} /></div>
                  <p className="text-[14px] text-ink-2">{fill(t.money.loanLeft, { left: sar(l.left, locale), total: sar(l.total, locale) })}</p>
                  <p className="text-[13.5px] text-ink-3">{[fill(t.money.loanSince, { date: fmtDate(l.since, locale) }), l.monthly ? fill(t.money.loanEach, { amount: sar(l.monthly, locale) }) : null, l.reason].filter(Boolean).join(" · ")}</p>
                </li>
              ))}
            </ul>
          </Section>
        ) : null}
      </aside>
    </div>
  );
}

function CarTab({ d, t, locale }: Words) {
  const c = d.carNow;
  const latest = c?.checks.at(-1) ?? null;
  return (
    <div className="grid gap-5">
      <Section title={t.drivers.carNow} action={c ? <CarButtons vehicleId={c.car.id} plate={c.car.plate} driver={d.name} assignmentId={c.id} /> : null}>
        {c ? (
          <>
            <div className="mb-6 flex flex-wrap items-center gap-x-7 gap-y-4 rounded-[20px] bg-raised px-6 py-5">
              <Link href={`/cars?car=${c.car.id}`}><CarPicture id="now" body={c.car.body} color={c.car.color} width={190} /></Link>
              <div><Plate plate={c.car.plate} width={132} /></div>
              <p className="min-w-[180px] flex-1 leading-relaxed"><span className="block font-[620]">{c.car.title}</span><span className="text-ink-2">{fill(t.cars.since, { date: fmtDate(c.from, locale) })}, {plural(t.cars.forDays, c.days, locale)}</span>{c.rent ? <span className="block text-ink-2">{t.cars.rent}: <Money value={c.rent} /></span> : null}</p>
            </div>
            <div className="grid gap-7 md:grid-cols-2">
              <ConditionCard title={t.cars.whenGiven} c={c.given} plate={c.car.plate} />
              <ConditionCard title={t.cars.nowCondition} c={latest} plate={c.car.plate} empty={t.cars.noNewPhotos} />
            </div>
            <div className="mt-6 flex flex-wrap items-center gap-2.5"><CompareButton c={c} className="btn btn-ink" /><Terms c={c} /></div>
          </>
        ) : (
          <Empty icon={CarProfileIcon} title={t.drivers.carNone} text={t.drivers.carNoneText} className="py-8">{d.status !== "EXITED" ? <CarButtons driverId={d.id} /> : null}</Empty>
        )}
      </Section>
      <Section title={t.carMore.incidents}><Incidents list={d.incidents} by="driver" /></Section>
      <Section title={t.drivers.carBefore}>
        {d.carsBefore.length ? <ul className="divide-y divide-line">{d.carsBefore.map((x) => <Before key={x.id} c={x} t={t} locale={locale} />)}</ul> : <p className="text-ink-2">{t.drivers.carNever}</p>}
      </Section>
    </div>
  );
}

function Before({ c, t, locale }: { c: CarTime; t: Dict; locale: Locale }) {
  return (
    <li className="flex flex-wrap items-center gap-x-5 gap-y-2 py-3.5">
      <CarPicture id={c.id} body={c.car.body} color={c.car.color} width={78} />
      <Link href={`/cars?car=${c.car.id}`} className="min-w-[190px] flex-1 leading-snug hover:underline"><span className="num block font-[640]">{c.car.plate}</span><span className="text-[14px] text-ink-2">{fmtDate(c.from, locale)} – {fmtDate(c.to, locale)} · {plural(t.common.days, c.days, locale)}</span></Link>
      {c.returned ? <Chip tone={CONDITION_TONE[c.returned.condition]}>{t.labels.condition[c.returned.condition]}</Chip> : null}
      <CompareButton c={c} className="btn btn-quiet btn-sm" />
      <PhotoStack photos={[...(c.given?.photos ?? []), ...(c.returned?.photos ?? [])]} title={c.car.plate} />
    </li>
  );
}

function PayTab({ d, t, locale }: Words) {
  const p = t.payroll;
  if (!d.pay?.length && !d.salaries?.length) return <div className="card"><Empty icon={MoneyWavyIcon} title={t.drivers.payEmpty} text={t.drivers.payEmptyText} /></div>;
  const n = (v: unknown) => Number(v ?? 0);
  return (
    <div className="grid gap-3">
      {d.salaries?.length ? (
        <ul className="card divide-y divide-line overflow-hidden">
          {d.salaries.map((x) => (
            <li key={x.id} className="grid grid-cols-[minmax(130px,1.3fr)_repeat(3,minmax(0,1fr))_auto_auto] items-center gap-4 px-6 py-3.5 max-md:grid-cols-[minmax(0,1fr)_auto_auto]">
              <Link href={`/payroll/sheet/${x.sheetId}`} className="head text-[17px] hover:underline">{fmtPeriod(x.period, locale)}</Link>
              <span className="max-md:hidden"><span className="block text-[13px] text-ink-3">{t.salary.salaryNet}</span><Money value={x.net} className={`font-[600] ${x.net < 0 ? "text-bad" : ""}`} /></span>
              <span className="max-md:hidden"><span className="block text-[13px] text-ink-3">{t.salary.take}</span><Money value={x.take} className="font-[600]" /></span>
              <span><span className="block text-[13px] text-ink-3">{t.salary.getsPaid}</span><Money value={x.pay} className="text-[18px] font-[700]" /></span>
              <Chip tone={x.paid >= x.pay ? "good" : "warn"} className="max-md:hidden">{x.paid >= x.pay ? t.salary.allPaid : t.payroll.toPay}</Chip>
              <a href={`/print/slip/${x.id}`} target="_blank" rel="noreferrer" aria-label={t.salary.slip} title={t.salary.slip} className="btn btn-quiet btn-icon btn-sm"><PrinterIcon size={19} weight="duotone" /></a>
            </li>
          ))}
        </ul>
      ) : null}
      {(d.pay ?? []).map((x) => {
        const loans = Array.isArray(x.deductions.loans) ? (x.deductions.loans as { amount: number }[]).reduce((a, l) => a + n(l.amount), 0) : 0;
        const off: [string, number][] = [[p.penalties, n(x.deductions.penalties)], [p.cashHeld, n(x.deductions.cashHeld)], [p.carRent, n(x.deductions.carRent)], [p.loans, loans]];
        return (
          <details key={x.id} className="card group">
            <summary className="grid cursor-pointer grid-cols-[minmax(150px,1.4fr)_repeat(3,minmax(0,1fr))_28px] items-center gap-4 rounded-card px-6 py-4 max-md:grid-cols-[minmax(0,1fr)_auto_28px]">
              <span><span className="head block text-[17px]">{fmtPeriod(x.period, locale)}</span><span className="text-[14px] text-ink-2">{x.app} · {plural(t.drivers.payOrders, n(x.metrics.completedOrders), locale)}</span></span>
              <span className="max-md:hidden"><span className="block text-[13px] text-ink-3">{t.drivers.payEarned}</span><Money value={x.gross} className="font-[600]" /></span>
              <span className="max-md:hidden"><span className="block text-[13px] text-ink-3">{t.drivers.payOff}</span><Money value={-x.off} className="font-[600]" /></span>
              <span><span className="block text-[13px] text-ink-3">{t.drivers.payNet}</span><Money value={x.net} className={`text-[18px] font-[700] ${x.net < 0 ? "text-bad" : ""}`} /></span>
              <CaretDownIcon size={18} weight="bold" className="text-ink-3 transition-transform group-open:rotate-180" />
            </summary>
            <div className="grid gap-x-10 gap-y-1 border-t border-line px-6 py-4 text-[15px] sm:grid-cols-2">
              <dl>{[[p.orders, fmtNumber(n(x.metrics.completedOrders))], [p.daysWorked, fmtNumber(n(x.metrics.workingDays))], [p.km, fmtNumber(n(x.metrics.distanceKm))]].map(([k, v]) => <div key={k} className="flex justify-between py-1"><dt className="text-ink-2">{k}</dt><dd className="num tnum font-[580]">{v}</dd></div>)}</dl>
              <dl>{off.filter(([, v]) => v).map(([k, v]) => <div key={k} className="flex justify-between py-1"><dt className="text-ink-2">{k}</dt><dd><Money value={-v} className="font-[580]" /></dd></div>)}</dl>
            </div>
          </details>
        );
      })}
    </div>
  );
}

async function HistoryTab({ d, t, locale }: Words) {
  const user = await requireUser();
  const events = await loadActivity(user, t, locale, { take: 60, where: { OR: [{ entity: { in: ["Driver", "Document", "AppAccount", "PlatformAccount"] }, entityId: d.id }, { entity: "Vehicle", data: { path: ["driver"], equals: d.name } }] } });
  if (!events.length) return <div className="card"><Empty icon={ClockCounterClockwiseIcon} title={t.drivers.historyEmpty} /></div>;
  return (
    <Section>
      <ol className="relative ms-5 border-s-2 border-line">
        {events.map((e) => (
          <li key={e.id} className="relative ps-9 pb-6 last:pb-0">
            <span className="absolute -start-[21px] top-0 rounded-full ring-4 ring-surface"><Avatar name={e.who?.name ?? "?"} photoId={e.who?.photoId} size={40} /></span>
            <p className="leading-snug"><b className="font-[640]">{e.who?.name}</b> {e.text}</p>
            <p className="text-[13.5px] text-ink-3">{fmtMoment(e.at, locale, true)}</p>
          </li>
        ))}
      </ol>
    </Section>
  );
}
