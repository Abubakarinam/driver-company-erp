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
import { Copy } from "@/components/copy";
import { ChargeButton, Statement, StatementLinks } from "@/components/drivers/account";
import { STATUS_TONE } from "@/components/drivers/badge";
import { Details } from "@/components/drivers/details";
import { Apps, DriverButtons, ReviewNote } from "@/components/drivers/head";
import { Gear } from "@/components/drivers/gear";
import { MoveCard, StartMove } from "@/components/drivers/moves";
import { Wallet } from "@/components/drivers/wallet";
import { BankIcon, CaretDownIcon, CaretLeftIcon, CarProfileIcon, ClockCounterClockwiseIcon, HandArrowDownIcon, HandCoinsIcon, KeyIcon, ListChecksIcon, MoneyWavyIcon, PlusIcon, PrinterIcon, UserIcon } from "@/components/icons";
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

  const edits = user.can("drivers.edit");
  return (
    <>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <Link href="/drivers" className="flex min-h-9 items-center gap-1.5 text-ink-2 hover:text-ink"><CaretLeftIcon size={14} weight="bold" className="rtl:rotate-180" />{t.drivers.title}</Link>
        <DriverButtons d={d} canEdit={edits} />
      </div>
      <div className="grid items-start gap-x-9 gap-y-6 lg:grid-cols-[272px_minmax(0,1fr)]">
      <Identity d={d} t={t} locale={locale} />
      <div className="min-w-0">
      <LinkTabs
        label={d.name} className="mb-6"
        items={tabs.map((x) => ({ href: x === "file" ? `/drivers/${d.id}` : `/drivers/${d.id}?tab=${x}`, on: x === tab, label: t.drivers.tabs[x], count: x === "file" && papers ? papers : undefined }))}
      />
      {d.review ? <ReviewNote id={d.id} reason={d.reviewReason} canEdit={edits} /> : null}
      {moving && tab !== "work" ? (
        <Link href={`/drivers/${d.id}?tab=work`} className="mb-5 flex flex-wrap items-center gap-x-4 gap-y-1 rounded-lg bg-brand-soft px-5 py-4 font-medium text-brand-text">
          <ListChecksIcon size={20} className="shrink-0" />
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
              <div className="min-w-[230px] flex-1"><h2 className="head text-lg">{t.drivers.moveNone}</h2><p className="max-w-[62ch] text-ink-2">{t.drivers.moveNoneText}</p></div>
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
      </div>
      </div>
    </>
  );
}

/** Who it is, what is owed and which car. It stays beside every tab. */
function Identity({ d, t, locale }: Words) {
  const v = d.values;
  const main = locale === "ar" && d.nameAr ? d.nameAr : d.name;
  const other = locale === "ar" ? (d.nameAr ? d.name : null) : d.nameAr;
  const company = locale === "ar" && d.company.nameAr ? d.company.nameAr : d.company.name;
  const facts: [string, string | null | undefined, string?][] = [
    [t.drivers.fields.number, d.number, d.number],
    [t.drivers.fields.iqamaNumber, d.kind === "FREELANCER" && !d.iqamaShown ? null : d.iqamaShown ?? "–", v.iqamaNumber ?? undefined],
    [t.drivers.fields.phone, v.phone ? fmtPhone(v.phone) : "–", v.phone ?? undefined],
    [t.drivers.fields.nationality, v.nationality], [t.drivers.fields.city, v.city], [t.drivers.fields.joinDate, v.joinDate ? fmtDate(v.joinDate, locale) : null], [t.common.company, company],
  ];
  const m = d.money;
  return (
    <aside className="grid gap-5 lg:sticky lg:top-7">
      <div className="flex items-center gap-4 lg:block">
        {d.photoId ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={`/files/${d.photoId}?w=480`} alt={d.name} className="aspect-square w-20 shrink-0 rounded-lg bg-sunken object-cover object-top lg:aspect-[1.12] lg:w-full" />
        ) : <span aria-hidden className="grid aspect-square w-20 shrink-0 place-items-center rounded-lg bg-raised text-ink-3 lg:aspect-[1.12] lg:w-full"><UserIcon size={24} weight="light" /></span>}
        <div className="min-w-0 lg:mt-4">
          <h1 className="display text-xl">{main}</h1>
          {other ? <p className="text-ink-2"><bdi lang={locale === "ar" ? "en" : "ar"}>{other}</bdi></p> : null}
          <div className="mt-2 flex flex-wrap items-center gap-2"><Chip tone={STATUS_TONE[d.status]}>{t.labels.status[d.status]}</Chip><span className="text-sm text-ink-2">{t.drivers.kinds[d.kind]}</span></div>
        </div>
      </div>

      <div className="card divide-y divide-line">
        {m ? (
          <div className="p-4">
            <p className="text-sm text-ink-2">{m.net < 0 ? t.money.owesCompany : m.net > 0 ? t.money.companyOwes : t.money.settled}</p>
            <BigMoney value={Math.abs(m.net)} className={`mt-1 text-2xl ${m.net < 0 ? "text-bad" : ""}`} />
            <div className="mt-3 grid grid-cols-2 gap-2">
              <QuickButton q={{ kind: "borrow", driverId: d.id }} className="btn btn-plain btn-sm !px-2">{t.money.lend}</QuickButton>
              <QuickButton q={{ kind: "repaid", driverId: d.id }} className="btn btn-plain btn-sm !px-2">{t.money.takeBack}</QuickButton>
            </div>
          </div>
        ) : null}
        {d.carNow ? (
          <Link href={`/cars?car=${d.carNow.car.id}`} className="flex items-center gap-3.5 p-4 hover:bg-canvas">
            <CarPicture id="head" body={d.carNow.car.body} color={d.carNow.car.color} width={92} />
            <span className="min-w-0 leading-snug"><span className="num block font-medium">{d.carNow.car.plate}</span><span className="block text-sm text-ink-2">{fill(t.cars.since, { date: fmtDate(d.carNow.from, locale, "short") })}</span></span>
          </Link>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-3 p-4">
            <span className="text-ink-2">{t.drivers.carNone}</span>
            {d.status !== "EXITED" ? <QuickButton q={{ kind: "giveCar", driverId: d.id }} className="btn btn-plain btn-sm"><KeyIcon />{t.drivers.giveCar}</QuickButton> : null}
          </div>
        )}
      </div>

      <dl className="grid gap-x-6 max-lg:grid-cols-2 max-sm:hidden">
        {facts.filter((f) => f[1]).map(([label, value, copy]) => (
          <div key={label} className="flex min-h-9 items-center justify-between gap-3 border-b border-line text-sm last:border-b-0">
            <dt className="shrink-0 text-ink-2">{label}</dt>
            <dd className="flex min-w-0 items-center gap-0.5"><span className="num tnum truncate">{value}</span>{copy && value !== "–" ? <Copy value={copy} label={label} /> : null}</dd>
          </div>
        ))}
      </dl>
    </aside>
  );
}

function MoneyTab({ d, t, locale, canEdit }: Words & { canEdit: boolean }) {
  const m = d.money!;
  const period = fmtPeriod(m.period, locale);
  const line = (label: string, value: number) => (
    <div className="px-4 py-3.5">
      <dt className="text-sm text-ink-2">{label}</dt>
      <dd className="mt-1"><Money value={value} className={`text-lg font-semibold ${value < 0 ? "text-bad" : ""}`} /></dd>
    </div>
  );
  return (
    <div className="grid grid-cols-1 gap-6">
      <div className="flex flex-wrap gap-2">
        <QuickButton q={{ kind: "borrow", driverId: d.id }} className="btn btn-primary"><HandCoinsIcon />{t.money.lend}</QuickButton>
        <QuickButton q={{ kind: "salary", driverId: d.id }} className="btn btn-plain"><BankIcon />{t.money.paySalary}</QuickButton>
        <QuickButton q={{ kind: "repaid", driverId: d.id }} className="btn btn-plain"><HandArrowDownIcon />{t.money.takeBack}</QuickButton>
        {canEdit ? <ChargeButton driverId={d.id} /> : null}
      </div>
      <dl className="card grid grid-cols-[repeat(auto-fit,minmax(150px,1fr))] overflow-hidden max-sm:grid-cols-2 [&>*]:-ms-px [&>*]:-mt-px [&>*]:border-s [&>*]:border-t [&>*]:border-line">
        {line(t.money.pay, m.pay)}
        {m.borrowedOpen > 0 ? line(t.money.borrowedOpen, -m.borrowedOpen) : null}
        {m.loan || m.loans.some((l) => l.left) ? line(t.money.loans, m.loan) : null}
        {line(fill(t.money.borrowedMonth, { period }), m.borrowed)}
        {line(fill(t.money.paidMonth, { period }), m.paid)}
      </dl>
        {m.loans.length ? (
          <Section title={t.money.loansTitle}>
            <ul className="grid gap-5 md:grid-cols-2">
              {m.loans.map((l) => (
                <li key={l.id}>
                  <div className="flex items-baseline justify-between gap-3"><span className="font-medium">{t.labels.loan[l.type]}</span><Chip tone={l.status === "ACTIVE" ? "brand" : "good"}>{t.labels.loanStatus[l.status]}</Chip></div>
                  <div className="my-2 h-2 overflow-hidden rounded-full bg-sunken"><i className="block h-full rounded-full bg-good-mark" style={{ width: `${(1 - l.left / l.total) * 100}%` }} /></div>
                  <p className="text-sm text-ink-2">{fill(t.money.loanLeft, { left: sar(l.left, locale), total: sar(l.total, locale) })}</p>
                  <p className="text-sm text-ink-3">{[fill(t.money.loanSince, { date: fmtDate(l.since, locale) }), l.monthly ? fill(t.money.loanEach, { amount: sar(l.monthly, locale) }) : null, l.reason].filter(Boolean).join(" · ")}</p>
                </li>
              ))}
            </ul>
          </Section>
        ) : null}
      <Section title={t.money.statement} action={<StatementLinks driverId={d.id} />}><Statement rows={m.statement} driverId={d.id} canEdit={canEdit} /></Section>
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
            <div className="mb-6 flex flex-wrap items-center gap-x-7 gap-y-4 rounded-lg bg-raised px-6 py-5">
              <Link href={`/cars?car=${c.car.id}`}><CarPicture id="now" body={c.car.body} color={c.car.color} width={190} /></Link>
              <div><Plate plate={c.car.plate} width={132} /></div>
              <p className="min-w-[180px] flex-1 leading-relaxed"><span className="block font-medium">{c.car.title}</span><span className="text-ink-2">{fill(t.cars.since, { date: fmtDate(c.from, locale) })}, {plural(t.cars.forDays, c.days, locale)}</span>{c.rent ? <span className="block text-ink-2">{t.cars.rent}: <Money value={c.rent} /></span> : null}</p>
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
      <Link href={`/cars?car=${c.car.id}`} className="min-w-[190px] flex-1 leading-snug hover:underline"><span className="num block font-medium">{c.car.plate}</span><span className="text-sm text-ink-2">{fmtDate(c.from, locale)} – {fmtDate(c.to, locale)} · {plural(t.common.days, c.days, locale)}</span></Link>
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
              <Link href={`/payroll/sheet/${x.sheetId}`} className="head text-lg hover:underline">{fmtPeriod(x.period, locale)}</Link>
              <span className="max-md:hidden"><span className="block text-sm text-ink-3">{t.salary.salaryNet}</span><Money value={x.net} className={`font-medium ${x.net < 0 ? "text-bad" : ""}`} /></span>
              <span className="max-md:hidden"><span className="block text-sm text-ink-3">{t.salary.take}</span><Money value={x.take} className="font-medium" /></span>
              <span><span className="block text-sm text-ink-3">{t.salary.getsPaid}</span><Money value={x.pay} className="text-lg font-semibold" /></span>
              <Chip tone={x.paid >= x.pay ? "good" : "warn"} className="max-md:hidden">{x.paid >= x.pay ? t.salary.allPaid : t.payroll.toPay}</Chip>
              <a href={`/print/slip/${x.id}`} target="_blank" rel="noreferrer" aria-label={t.salary.slip} title={t.salary.slip} className="btn btn-quiet btn-icon btn-sm"><PrinterIcon size={18} /></a>
            </li>
          ))}
        </ul>
      ) : null}
      {(d.pay ?? []).map((x) => {
        const loans = Array.isArray(x.deductions.loans) ? (x.deductions.loans as { amount: number }[]).reduce((a, l) => a + n(l.amount), 0) : 0;
        const off: [string, number][] = [[p.penalties, n(x.deductions.penalties)], [p.cashHeld, n(x.deductions.cashHeld)], [p.carRent, n(x.deductions.carRent)], [p.loans, loans]];
        return (
          <details key={x.id} className="card group">
            <summary className="grid cursor-pointer grid-cols-[minmax(150px,1.4fr)_repeat(3,minmax(0,1fr))_28px] items-center gap-4 rounded-lg px-6 py-4 max-md:grid-cols-[minmax(0,1fr)_auto_28px]">
              <span><span className="head block text-lg">{fmtPeriod(x.period, locale)}</span><span className="text-sm text-ink-2">{x.app} · {plural(t.drivers.payOrders, n(x.metrics.completedOrders), locale)}</span></span>
              <span className="max-md:hidden"><span className="block text-sm text-ink-3">{t.drivers.payEarned}</span><Money value={x.gross} className="font-medium" /></span>
              <span className="max-md:hidden"><span className="block text-sm text-ink-3">{t.drivers.payOff}</span><Money value={-x.off} className="font-medium" /></span>
              <span><span className="block text-sm text-ink-3">{t.drivers.payNet}</span><Money value={x.net} className={`text-lg font-semibold ${x.net < 0 ? "text-bad" : ""}`} /></span>
              <CaretDownIcon size={18} weight="bold" className="text-ink-3 transition-transform group-open:rotate-180" />
            </summary>
            <div className="grid gap-x-10 gap-y-1 border-t border-line px-6 py-4 text-base sm:grid-cols-2">
              <dl>{[[p.orders, fmtNumber(n(x.metrics.completedOrders))], [p.daysWorked, fmtNumber(n(x.metrics.workingDays))], [p.km, fmtNumber(n(x.metrics.distanceKm))]].map(([k, v]) => <div key={k} className="flex justify-between py-1"><dt className="text-ink-2">{k}</dt><dd className="num tnum font-medium">{v}</dd></div>)}</dl>
              <dl>{off.filter(([, v]) => v).map(([k, v]) => <div key={k} className="flex justify-between py-1"><dt className="text-ink-2">{k}</dt><dd><Money value={-v} className="font-medium" /></dd></div>)}</dl>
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
            <p className="leading-snug"><b className="font-medium">{e.who?.name}</b> {e.text}</p>
            <p className="text-sm text-ink-3">{fmtMoment(e.at, locale, true)}</p>
          </li>
        ))}
      </ol>
    </Section>
  );
}
