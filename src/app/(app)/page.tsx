import type { Metadata } from "next";
import Link from "next/link";
import { loadActivity } from "@/lib/activity";
import { requireUser } from "@/lib/auth";
import { loadCars } from "@/lib/cars/view";
import { loadCashSummary, loadWaiting, type BoxView } from "@/lib/cash/view";
import { todayUTC } from "@/lib/dates";
import { loadDrivers } from "@/lib/drivers/view";
import { fill, fmtDate, fmtMoment, fmtPeriod, ltr, plural, sar } from "@/lib/format";
import { loadLastHandovers } from "@/lib/home";
import { getI18n } from "@/lib/i18n";
import { loadInbox, type InboxItem } from "@/lib/inbox";
import { paperName, timeLeft } from "@/lib/paper-words";
import { loadPapers } from "@/lib/papers";
import { Avatar } from "@/components/avatar";
import { CarPicture } from "@/components/car-picture";
import { MoneyBar } from "@/components/cash/bar";
import { BAR_COLOR, BAR_KEYS } from "@/components/cash/colors";
import { Envelopes, RejectedCard, RequestCard } from "@/components/cash/envelope";
import {
  BuildingsIcon, CalculatorIcon, CarSimpleIcon, CheckCircleIcon, ClockCounterClockwiseIcon, IdentificationCardIcon, LockIcon, MoneyWavyIcon, UserCircleIcon, UserPlusIcon, UsersThreeIcon, type Icon,
} from "@/components/icons";
import { Tiles, type TileKey } from "@/components/quick/tiles";
import { BigMoney, Money, Say } from "@/components/riyal";
import { PageHead } from "@/components/ui";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getI18n()).t.shell.nav.home };
}

type Words = { t: Awaited<ReturnType<typeof getI18n>>["t"]; locale: "en" | "ar" };

export default async function HomePage({ searchParams }: { searchParams: Promise<{ denied?: string }> }) {
  const user = await requireUser();
  const [{ t, locale }, { denied }] = await Promise.all([getI18n(), searchParams]);
  const money = user.can("money.view") || user.can("cash.give");
  const [cars, drivers, inbox, waiting, papers, box, moves, recent] = await Promise.all([
    loadCars(user), loadDrivers(user), loadInbox(user), loadWaiting(user), loadPapers(user),
    money || user.can("cash.hold") ? loadCashSummary(user) : null, loadLastHandovers(user, 6), user.can("activity.view") ? loadActivity(user, t, locale, { take: 6 }) : null,
  ]);
  const h = t.home;
  const words = { t, locale };
  const inUse = cars.filter((c) => c.status !== "SOLD");
  const out = inUse.filter((c) => c.driver);
  const working = drivers.filter((d) => d.status !== "EXITED");
  const empty = !cars.length && !drivers.length;
  const other = inbox.filter((x) => !["confirm", "request", "rejected"].includes(x.kind));
  const next = papers.filter((p) => p.state === "soon");
  const expired = papers.filter((p) => p.state === "expired").length;
  const holds = box?.mine && box.status === "OPEN";
  const tiles: TileKey[] = holds ? (user.can("cars.edit") ? ["borrow", "office", "giveCar", "carCost"] : ["borrow", "office", "carCost", "repaid"])
    : user.can("cash.give") ? ["giveCash", "giveCar", "borrow"] : ["askCash", "giveCar", "borrow", "addDocument"];
  const owed = working.filter((d) => (d.net ?? 0) < 0);
  const toPay = working.filter((d) => (d.net ?? 0) > 0);
  const sum = (list: typeof working) => list.reduce((a, d) => a + Math.abs(d.net!), 0);

  if (empty) return <><PageHead title={h.start} sub={h.startText} /><Start {...words} /></>;
  return (
    <>
      <PageHead title={fmtDate(todayUTC(), locale, "long")}><Tiles keys={tiles} /></PageHead>
      {denied ? <p role="status" className="mb-5 flex items-center gap-2.5 rounded-md bg-warn-soft px-4 py-3 text-warn"><LockIcon size={18} />{t.shell.deniedPage}</p> : null}

      {/* The company in one strip: the cash first, then the three numbers that decide the day. */}
      <section className={`card mb-8 grid grid-cols-1 overflow-hidden ${box ? "xl:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]" : ""}`}>
        {box ? <Cash box={box} {...words} /> : null}
        <div className={`grid grid-cols-3 max-sm:grid-cols-1 ${box ? "border-line max-xl:border-t xl:border-s" : ""} [&>*+*]:border-line sm:[&>*+*]:border-s max-sm:[&>*+*]:border-t`}>
          {money ? (
            <>
              <Figure href="/drivers?show=owing" label={h.owedByDrivers} note={owed.length ? plural(t.drivers.count, owed.length, locale) : h.owingNone}><Money value={sum(owed)} whole /></Figure>
              <Figure href="/payroll" label={h.toPay} note={plural(t.drivers.count, toPay.length, locale)}><Money value={sum(toPay)} whole /></Figure>
            </>
          ) : <Figure href="/drivers" label={t.drivers.title} note={plural(h.noCar, working.filter((d) => !d.car).length, locale)}><span className="num">{working.length}</span></Figure>}
          <Figure href="/documents?show=expired" label={h.papersOut} note={plural(h.papersSoon, next.length, locale)}><span className={`num ${expired ? "text-bad" : ""}`}>{expired}</span></Figure>
          {money ? null : <Figure href="/cars" label={t.cars.title} note={fill(h.carsOut, { out: out.length })}><span className="num">{inUse.length}</span></Figure>}
        </div>
      </section>

      <div className="mb-8 grid grid-cols-1 items-start gap-x-8 gap-y-8 xl:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
        <section aria-labelledby="waiting" className="min-w-0">
          <Title id="waiting" count={inbox.length || undefined}>{h.waiting}</Title>
          <Envelopes items={waiting.mine} />
          <div className="card divide-y divide-line overflow-hidden empty:hidden [&>*]:!rounded-none [&>*]:!shadow-none">
            {waiting.requests.map((x) => <RequestCard key={x.id} h={x} />)}
            {waiting.rejected.filter((x) => inbox.some((i) => i.kind === "rejected" && i.id === x.id)).map((x) => <RejectedCard key={x.id} h={x} />)}
            {other.map((x, i) => <Wait key={i} x={x} {...words} />)}
          </div>
          {inbox.length ? null : <p className="card flex items-center gap-2.5 px-5 py-4 text-ink-2"><CheckCircleIcon size={18} className="shrink-0 text-good-mark" />{h.waitingNone}</p>}
        </section>
        <section aria-labelledby="expiring" className="min-w-0">
          <Title id="expiring" action={<Link href="/documents?show=soon" className="link text-sm">{t.common.seeAll}</Link>}>{h.expiring}</Title>
          {next.length ? (
            <ul className="card divide-y divide-line overflow-hidden">
              {next.slice(0, 5).map((p) => (
                <li key={p.key}>
                  <Link href={p.owner === "driver" ? `/drivers/${p.ownerId}` : p.owner === "car" ? `/cars?car=${p.ownerId}` : "/documents?show=soon"} className="flex items-center gap-3 px-4 py-2 hover:bg-canvas">
                    {p.car ? <span className="grid h-8 w-12 shrink-0 place-items-center"><CarPicture id={`x-${p.ownerId}`} body={p.car.body} color={p.car.color} width={48} /></span> : p.owner === "company" ? <span className="grid h-8 w-12 shrink-0 place-items-center text-ink-3"><BuildingsIcon size={18} /></span> : <span className="grid w-12 shrink-0 place-items-center"><Avatar name={p.name} photoId={p.photoId} size={30} /></span>}
                    <span className="min-w-0 flex-1 truncate font-medium">{p.car ? ltr(p.name) : locale === "ar" && p.nameAr ? p.nameAr : p.name}<span className="font-normal text-ink-2"> · {paperName(p.paper, t)}</span></span>
                    <span className={`tnum shrink-0 text-sm ${p.daysLeft! <= 14 ? "font-medium text-bad" : "text-ink-2"}`}>{timeLeft(p.daysLeft!, t, locale)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : <p className="card px-5 py-4 text-ink-2">{h.expiringNone}</p>}
        </section>
      </div>

      {inUse.length ? <Fleet cars={inUse} out={out.length} {...words} /> : null}

      <div className="grid grid-cols-1 items-start gap-x-8 gap-y-8 xl:grid-cols-2">
        {recent?.length ? (
          <section>
            <Title action={<Link href="/team?tab=activity" className="link text-sm">{t.common.seeAll}</Link>}>{h.recent}</Title>
            <ul className="card divide-y divide-line">
              {recent.map((e) => (
                <li key={e.id} className="flex items-center gap-3 px-4 py-2.5">
                  <Avatar name={e.who?.name ?? "·"} photoId={e.who?.photoId} size={28} />
                  <p className="min-w-0 flex-1 truncate"><b className="font-medium">{e.who?.name ?? t.activity.system}</b> <span className="text-ink-2">{e.href ? <Link href={e.href} className="hover:underline">{e.text}</Link> : e.text}</span></p>
                  <time dateTime={e.at} className="tnum shrink-0 text-sm text-ink-3">{fmtMoment(e.at, locale)}</time>
                </li>
              ))}
            </ul>
          </section>
        ) : null}
        {moves.length ? (
          <section>
            <Title>{h.lastHandovers}</Title>
            <ul className="card divide-y divide-line">
              {moves.map((m) => (
                <li key={m.id}>
                  <Link href={`/cars?car=${m.car.id}`} className="flex min-h-[48.5px] items-center gap-3 px-4 py-2 hover:bg-canvas">
                    <CarPicture id={`m-${m.id}`} body={m.car.body} color={m.car.color} width={m.car.body === "MOTORCYCLE" ? 38 : 52} className="w-[52px]" />
                    <span className="min-w-0 flex-1 truncate">{fill(m.given ? h.gaveTo : h.tookFrom, { plate: m.car.plate, name: locale === "ar" && m.driver.nameAr ? m.driver.nameAr : m.driver.name })}</span>
                    <time dateTime={m.at} className="tnum shrink-0 text-sm text-ink-3">{fmtMoment(m.at, locale)}</time>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ) : null}
      </div>
    </>
  );
}

const Title = ({ id, count, action, children }: { id?: string; count?: number; action?: React.ReactNode; children: React.ReactNode }) => (
  <div className="mb-3 flex items-baseline justify-between gap-4"><h2 id={id} className="head text-lg">{children}{count ? <span className="ms-2 text-sm font-normal text-ink-3"><span className="num">{count}</span></span> : null}</h2>{action}</div>
);

const Figure = ({ href, label, note, children }: { href: string; label: string; note: string; children: React.ReactNode }) => (
  <Link href={href} className="group flex flex-col px-5 py-5 transition-colors hover:bg-canvas max-sm:grid max-sm:grid-cols-[1fr_auto] max-sm:items-center max-sm:gap-x-4 max-sm:py-3.5">
    <span className="text-sm text-ink-2">{label}</span>
    <span className="display mt-2 text-2xl max-sm:row-span-2 max-sm:mt-0 max-sm:text-xl">{children}</span>
    <span className="mt-auto pt-2 text-sm text-ink-3 max-sm:pt-0">{note}</span>
  </Link>
);

/** Every car in its bay, with its plate and who drives it. Cars without a driver stand first, because they can be given out. */
function Fleet({ cars, out, t, locale }: { cars: Awaited<ReturnType<typeof loadCars>>; out: number } & Words) {
  const list = [...cars].sort((a, b) => Number(Boolean(a.driver)) - Number(Boolean(b.driver))).slice(0, 14);
  return (
    <section className="mb-8">
      <Title action={<Link href="/cars" className="link text-sm">{t.home.carsOpen}</Link>}>{fill(t.home.stateCars, { out, all: cars.length })}</Title>
      <ul className="grid grid-cols-7 gap-x-2.5 gap-y-4 max-xl:grid-cols-5 max-lg:grid-cols-4 max-md:grid-cols-3 max-sm:grid-cols-2">
        {list.map((c) => (
          <li key={c.id}>
            <Link href={`/cars?car=${c.id}`} className="group block">
              <span className="grid h-[92px] place-items-center rounded-lg bg-raised px-3 transition-colors group-hover:bg-sunken">
                <CarPicture id={`f-${c.id}`} body={c.body} color={c.color} width={c.body === "MOTORCYCLE" ? 92 : 122} className="h-auto max-w-full" />
              </span>
              <span className="mt-2 block px-0.5 leading-snug">
                <span className="num block text-sm font-medium">{c.plate}</span>
                <span className={`block truncate text-sm ${c.driver ? "text-ink-2" : c.status === "AVAILABLE" ? "text-good" : "text-warn"}`}>{c.driver ? (locale === "ar" && c.driver.nameAr ? c.driver.nameAr : c.driver.name) : t.labels.carStatus[c.status]}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** One thing that waits for this person, with the button that answers it. */
function Wait({ x, t, locale }: { x: InboxItem } & Words) {
  const h = t.home;
  const p = (v: string) => fmtPeriod(v, locale);
  let line: { icon: Icon; title: string; text?: React.ReactNode; button: string; href: string; who?: { name: string; photoId: string | null } };
  switch (x.kind) {
    case "counted":
      line = {
        icon: CalculatorIcon, who: { name: x.who, photoId: x.whoPhoto }, title: fill(t.cash.countedBy, { name: x.who, amount: sar(x.counted, locale), period: p(x.period) }),
        text: x.difference ? <>{t.cash.difference}: <Money value={x.difference} plus className={`font-medium ${x.difference < 0 ? "text-bad" : "text-good"}`} /></> : fmtMoment(x.at, locale), button: t.cash.closeMonth, href: `/cash?box=${x.boxId}`,
      };
      break;
    case "late": line = { icon: ClockCounterClockwiseIcon, title: fill(t.cash.lateMonth, { period: p(x.period) }), text: t.cash.lateMonthText, button: h.cashOpen, href: `/cash?box=${x.boxId}` }; break;
    case "payroll": line = { icon: MoneyWavyIcon, title: fill(h.payrollTitle, { period: p(x.period) }), text: h.payrollText, button: h.payrollButton, href: `/payroll/${x.runId}` }; break;
    case "papers":
      line = {
        icon: IdentificationCardIcon, title: plural(h.papersTitle, x.count, locale), text: [x.names.join(locale === "ar" ? "، " : ", "), x.more ? plural(h.papersMore, x.more, locale) : null].filter(Boolean).join(" "),
        button: h.papersButton, href: "/documents?show=expired",
      };
      break;
    case "review": line = { icon: UserCircleIcon, title: plural(h.reviewTitle, x.count, locale), text: h.reviewText, button: h.reviewButton, href: "/drivers?show=review" }; break;
    default: return null;
  }
  return (
    <div className="flex flex-wrap items-center gap-x-3.5 gap-y-3 px-4 py-3">
      {line.who ? <Avatar name={line.who.name} photoId={line.who.photoId} size={32} /> : <span className="grid w-8 shrink-0 place-items-center text-ink-2 max-sm:hidden"><line.icon size={20} /></span>}
      <div className="min-w-[180px] flex-1">
        <p className="font-medium"><Say>{line.title}</Say></p>
        {line.text ? <p className="text-sm text-ink-2">{line.text}</p> : null}
      </div>
      <Link href={line.href} className="btn btn-plain btn-sm max-sm:w-full">{line.button}</Link>
    </div>
  );
}

function Cash({ box, t, locale }: { box: BoxView } & Words) {
  const parts = { ...box.totals.groups, left: Math.max(0, box.totals.left) };
  const period = fmtPeriod(box.period, locale);
  return (
    <div className="px-5 py-5">
      <div className="flex items-baseline justify-between gap-4"><h2 className="text-sm text-ink-2">{fill(t.home.cash, { period })}</h2><Link href={`/cash?box=${box.id}`} className="link text-sm">{t.home.cashOpen}</Link></div>
      <p className="mt-1.5 flex flex-wrap items-baseline gap-x-2.5">
        <BigMoney value={box.totals.left} className={`text-3xl ${box.totals.left < 0 ? "text-bad" : ""}`} />
        <span className="text-ink-3">{box.totals.left < 0 ? t.cash.leftMinus : t.cash.left}</span>
      </p>
      <MoneyBar className="mt-4" height={10} label={fill(t.cash.barLabel, { period })} parts={parts} />
      <dl className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-sm">
        {BAR_KEYS.filter((k) => parts[k] > 0 && k !== "left").map((k) => (
          <div key={k} className="flex items-baseline gap-1.5"><i className="size-2 shrink-0 rounded-[2px]" style={{ background: BAR_COLOR[k] }} /><dt className="text-ink-2">{t.labels.group[k]}</dt><dd><Money value={parts[k]} className="font-medium" /></dd></div>
        ))}
      </dl>
    </div>
  );
}

/** The first day: four steps, each one a page away. */
function Start({ t }: Words) {
  const s = t.home.steps;
  const steps: [Icon, string, string, string][] = [
    [BuildingsIcon, s.company, s.companyText, "/settings"], [UserPlusIcon, s.drivers, s.driversText, "/drivers"], [CarSimpleIcon, s.cars, s.carsText, "/cars"], [UsersThreeIcon, s.accounts, s.accountsText, "/team"],
  ];
  return (
    <section className="mb-7">
      <ol className="grid grid-cols-4 gap-4 max-lg:grid-cols-2 max-sm:grid-cols-1">
        {steps.map(([I, title, text, href]) => (
          <li key={href}>
            <Link href={href} className="card block h-full p-5 transition-colors hover:bg-raised">
              <I size={18} className="mb-3 text-ink-3" />
              <span className="head block text-lg">{title}</span>
              <span className="mt-1 block text-ink-2">{text}</span>
            </Link>
          </li>
        ))}
      </ol>
    </section>
  );
}
