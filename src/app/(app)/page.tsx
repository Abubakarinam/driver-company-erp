import type { Metadata } from "next";
import Link from "next/link";
import { loadActivity } from "@/lib/activity";
import { requireUser } from "@/lib/auth";
import { loadCars } from "@/lib/cars/view";
import { loadCashSummary, loadWaiting, type BoxView } from "@/lib/cash/view";
import { phaseOf } from "@/lib/draw/riyadh";
import { loadDrivers } from "@/lib/drivers/view";
import { fill, firstName, fmtDate, fmtMoment, fmtPeriod, ltr, plural, sar } from "@/lib/format";
import { loadLastHandovers } from "@/lib/home";
import { getI18n } from "@/lib/i18n";
import { loadInbox, riyadhHour, type InboxItem } from "@/lib/inbox";
import { paperName, timeLeft } from "@/lib/paper-words";
import { loadPapers } from "@/lib/papers";
import { Avatar } from "@/components/avatar";
import { CarPicture } from "@/components/car-picture";
import { MoneyBar } from "@/components/cash/bar";
import { BAR_COLOR, BAR_KEYS } from "@/components/cash/colors";
import { Envelopes, RejectedCard, RequestCard } from "@/components/cash/envelope";
import { InkFilter } from "@/components/cash/stamp";
import {
  BuildingsIcon, CalculatorIcon, CarSimpleIcon, CheckCircleIcon, ClockCounterClockwiseIcon, IdentificationCardIcon, LockIcon, MoneyWavyIcon, UserCircleIcon, UserPlusIcon, UsersThreeIcon, type Icon,
} from "@/components/icons";
import { Tiles, type TileKey } from "@/components/quick/tiles";
import { BigMoney, Money } from "@/components/riyal";
import { Scene } from "@/components/scene";
import { Chip, Section, STATE_TONE } from "@/components/ui";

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
    money || user.can("cash.hold") ? loadCashSummary(user) : null, loadLastHandovers(user), user.can("activity.view") ? loadActivity(user, t, locale, { take: 7 }) : null,
  ]);
  const h = t.home;
  const words = { t, locale };
  const hour = riyadhHour();
  const inUse = cars.filter((c) => c.status !== "SOLD");
  const out = inUse.filter((c) => c.driver);
  const empty = !cars.length && !drivers.length;
  const state = empty ? h.stateNoCars : [
    inUse.length ? fill(h.stateCars, { out: out.length, all: inUse.length }) : null,
    box ? fill(box.mine ? h.stateCashMine : h.stateCash, { left: sar(box.totals.left, locale) }) : null,
  ].filter(Boolean).join(" ");
  const other = inbox.filter((x) => !["confirm", "request", "rejected"].includes(x.kind));
  const owing = drivers.filter((d) => (d.net ?? 0) < 0 && d.status !== "EXITED").sort((a, b) => a.net! - b.net!);
  const next = papers.filter((p) => p.state === "soon");
  const holds = box?.mine && box.status === "OPEN";
  const tiles: TileKey[] = holds ? (user.can("cars.edit") ? ["giveCar", "borrow", "carCost", "office", "addDocument"] : ["borrow", "office", "carCost", "salary", "repaid"])
    : user.can("cash.give") ? ["giveCash", "giveCar", "borrow", "newDriver", "addDocument"] : ["askCash", "borrow", "salary", "repaid", "giveCar", "addDocument", "newDriver"];

  return (
    <>
      <InkFilter />
      <Scene phase={phaseOf(hour)} cars={(out.length > 3 ? out : inUse).slice(0, 7).map((c) => ({ id: c.id, body: c.body, color: c.color }))} mode="arrive" className="mb-5 h-[330px] rounded-[28px] max-md:h-[300px]">
        <div className="max-w-[640px] p-8 text-white max-md:p-6">
          <h1 className="display text-[38px] max-md:text-[29px]">{fill(hour < 12 ? h.morning : hour < 17 ? h.noon : h.evening, { name: firstName(user.name) })}</h1>
          <p className="mt-2 max-w-[44ch] text-[17px] leading-snug font-[520]">{state}</p>
        </div>
      </Scene>

      {denied ? <p role="status" className="mb-5 flex items-center gap-3 rounded-[20px] bg-warn-soft px-5 py-3.5 font-[580] text-warn"><LockIcon size={21} weight="fill" />{t.shell.deniedPage}</p> : null}
      {empty ? <Start {...words} /> : <Tiles keys={tiles} className="mb-7" />}

      {inbox.length ? (
        <section aria-labelledby="waiting" className="mb-7">
          <h2 id="waiting" className="head mb-3.5 text-[21px]">{h.waiting}</h2>
          <Envelopes items={waiting.mine} />
          <div className="grid gap-3">
            {waiting.requests.map((x) => <RequestCard key={x.id} h={x} />)}
            {waiting.rejected.filter((x) => inbox.some((i) => i.kind === "rejected" && i.id === x.id)).map((x) => <RejectedCard key={x.id} h={x} />)}
            {other.map((x, i) => <Wait key={i} x={x} {...words} />)}
          </div>
        </section>
      ) : empty ? null : (
        <p className="mb-7 flex items-center gap-3 rounded-[20px] bg-good-soft px-5 py-3.5 text-good"><CheckCircleIcon size={23} weight="fill" /><span><b className="font-[640]">{h.waitingNone}.</b> {h.waitingNoneText}</span></p>
      )}

      {box ? <Cash box={box} {...words} /> : null}

      {empty ? null : (
        <div className="gap-5 xl:columns-2 [&>*]:mb-5 [&>*]:break-inside-avoid">
          {money ? (
            <Section title={h.owing} action={owing.length > 5 ? <Link href="/drivers?show=owing" className="link">{h.owingAll}</Link> : null}>
              {owing.length ? (
                <ul className="-mx-2">
                  {owing.slice(0, 5).map((d) => (
                    <li key={d.id}>
                      <Link href={`/drivers/${d.id}?tab=money`} className="row rounded-2xl px-2 py-2 hover:bg-raised">
                        <Avatar name={d.name} photoId={d.photoId} size={44} />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-[600]">{locale === "ar" && d.nameAr ? d.nameAr : d.name}</span>
                          <span aria-hidden className="mt-1.5 block h-1.5 rounded-full" style={{ width: `${Math.max(4, (d.net! / owing[0].net!) * 100)}%`, background: "var(--c-drivers)" }} />
                        </span>
                        <Money value={-d.net!} className="ps-3 text-[17px] font-[680]" />
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : <p className="text-ink-2">{h.owingNone}</p>}
            </Section>
          ) : null}
          <Section title={h.expiring} action={next.length > 5 ? <Link href="/documents?show=soon" className="link">{t.common.seeAll}</Link> : null}>
            {next.length ? (
              <ul className="-mx-2">
                {next.slice(0, 5).map((p) => (
                  <li key={p.key}>
                    <Link href={p.owner === "driver" ? `/drivers/${p.ownerId}` : p.owner === "car" ? `/cars?car=${p.ownerId}` : "/documents?show=soon"} className="row rounded-2xl px-2 py-2 hover:bg-raised">
                      {p.car ? <span className="grid h-11 w-14 shrink-0 place-items-center"><CarPicture id={`x-${p.ownerId}`} body={p.car.body} color={p.car.color} width={54} /></span> : p.owner === "company" ? <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-brand-soft text-brand-text"><BuildingsIcon size={23} weight="duotone" /></span> : <Avatar name={p.name} photoId={p.photoId} size={44} />}
                      <span className="min-w-0 flex-1 leading-snug">
                        <span className="block truncate font-[600]">{p.car ? ltr(p.name) : locale === "ar" && p.nameAr ? p.nameAr : p.name}</span>
                        <span className="block truncate text-[14px] text-ink-2">{paperName(p.paper, t)} · {fmtDate(p.expires, locale, "short")}</span>
                      </span>
                      <Chip tone={p.daysLeft! <= 14 ? "bad" : STATE_TONE[p.state]}>{timeLeft(p.daysLeft!, t, locale)}</Chip>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : <p className="text-ink-2">{h.expiringNone}</p>}
          </Section>
          {moves.length ? (
            <Section title={h.lastHandovers} action={<Link href="/cars" className="link">{h.carsOpen}</Link>}>
              <ul className="-mx-2">
                {moves.map((m) => (
                  <li key={m.id}>
                    <Link href={`/cars?car=${m.car.id}`} className="row rounded-2xl px-2 py-2 hover:bg-raised">
                      <span className="grid h-11 w-[76px] shrink-0 place-items-center"><CarPicture id={`m-${m.id}`} body={m.car.body} color={m.car.color} width={74} /></span>
                      <span className="min-w-0 flex-1 leading-snug">
                        <span className="block truncate font-[600]">{fill(m.given ? h.gaveTo : h.tookFrom, { plate: m.car.plate, name: locale === "ar" && m.driver.nameAr ? m.driver.nameAr : m.driver.name })}</span>
                        <span className="block truncate text-[14px] text-ink-2">{fmtMoment(m.at, locale)}</span>
                      </span>
                      <Avatar name={m.driver.name} photoId={m.driver.photoId} size={36} />
                    </Link>
                  </li>
                ))}
              </ul>
            </Section>
          ) : null}
          {recent?.length ? (
            <Section title={h.recent} action={<Link href="/team?tab=activity" className="link">{t.common.seeAll}</Link>}>
              <ul className="grid gap-3.5">
                {recent.map((e) => (
                  <li key={e.id} className="flex items-start gap-3">
                    <Avatar name={e.who?.name ?? "·"} photoId={e.who?.photoId} size={34} />
                    <p className="min-w-0 flex-1 leading-snug"><b className="font-[640]">{e.who?.name ?? t.activity.system}</b> {e.href ? <Link href={e.href} className="hover:underline">{e.text}</Link> : e.text}<span className="block text-[13.5px] text-ink-3">{fmtMoment(e.at, locale)}</span></p>
                  </li>
                ))}
              </ul>
            </Section>
          ) : null}
        </div>
      )}
    </>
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
        text: x.difference ? <>{t.cash.difference}: <Money value={x.difference} plus className={`font-[620] ${x.difference < 0 ? "text-bad" : "text-good"}`} /></> : fmtMoment(x.at, locale), button: t.cash.closeMonth, href: `/cash?box=${x.boxId}`,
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
    <div className="card flex flex-wrap items-center gap-x-4 gap-y-3 px-5 py-4">
      {line.who ? <Avatar name={line.who.name} photoId={line.who.photoId} size={52} /> : <span className="grid size-[52px] shrink-0 place-items-center rounded-[18px] bg-brand-soft text-brand-text"><line.icon size={28} weight="duotone" /></span>}
      <div className="min-w-[180px] flex-1">
        <p className="head text-[17px]">{line.title}</p>
        {line.text ? <p className="text-ink-2">{line.text}</p> : null}
      </div>
      <Link href={line.href} className="btn btn-plain max-sm:w-full">{line.button}</Link>
    </div>
  );
}

function Cash({ box, t, locale }: { box: BoxView } & Words) {
  const parts = { ...box.totals.groups, left: Math.max(0, box.totals.left) };
  const period = fmtPeriod(box.period, locale);
  return (
    <section className="card mb-5 p-7 max-md:p-5">
      <div className="flex flex-wrap items-start justify-between gap-x-8 gap-y-4">
        <div>
          <h2 className="head text-[19px]">{fill(t.home.cash, { period })}</h2>
          <p className="mt-2 flex flex-wrap items-baseline gap-x-3">
            <BigMoney value={box.totals.left} className={`text-[clamp(38px,4.6vw,54px)] ${box.totals.left < 0 ? "text-bad" : ""}`} />
            <span className="text-[16px] font-[560] text-ink-2">{box.totals.left < 0 ? t.cash.leftMinus : t.cash.left}</span>
          </p>
        </div>
        <Link href={`/cash?box=${box.id}`} className="flex items-center gap-3 rounded-full bg-raised py-2 ps-2 pe-5 font-[600] hover:bg-sunken"><Avatar name={box.holder.name} photoId={box.holder.photoId} size={38} />{t.home.cashOpen}</Link>
      </div>
      <MoneyBar className="mt-5" height={34} label={fill(t.cash.barLabel, { period })} parts={parts} />
      <dl className="mt-4 flex flex-wrap gap-x-8 gap-y-2">
        {BAR_KEYS.filter((k) => parts[k] > 0).map((k) => (
          <div key={k} className="flex items-baseline gap-2.5"><i className="size-3 shrink-0 translate-y-px rounded-[4px]" style={{ background: BAR_COLOR[k] }} /><dt className="text-ink-2">{t.labels.group[k]}</dt><dd><Money value={parts[k]} className="font-[640]" /></dd></div>
        ))}
      </dl>
    </section>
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
      <h2 className="head text-[23px]">{t.home.start}</h2>
      <p className="mt-1 mb-4 text-ink-2">{t.home.startText}</p>
      <ol className="grid grid-cols-4 gap-4 max-lg:grid-cols-2 max-sm:grid-cols-1">
        {steps.map(([I, title, text, href]) => (
          <li key={href}>
            <Link href={href} className="card block h-full p-6 transition-transform hover:-translate-y-0.5">
              <span className="mb-4 grid size-14 place-items-center rounded-[20px] bg-brand-soft text-brand-text"><I size={30} weight="duotone" /></span>
              <span className="head block text-[18px]">{title}</span>
              <span className="mt-1 block text-ink-2">{text}</span>
            </Link>
          </li>
        ))}
      </ol>
    </section>
  );
}
