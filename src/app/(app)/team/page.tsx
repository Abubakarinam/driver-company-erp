import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { loadActivity } from "@/lib/activity";
import { ago, shownEmail } from "@/lib/ago";
import { requireUser } from "@/lib/auth";
import { cashInHand } from "@/lib/cash";
import { dayInRiyadh } from "@/lib/dates";
import { db } from "@/lib/db";
import { fmtDate, fmtPhone } from "@/lib/format";
import { getI18n } from "@/lib/i18n";
import { can, rightsOf, type Role } from "@/lib/rights";
import { Avatar } from "@/components/avatar";
import { ClockCounterClockwiseIcon } from "@/components/icons";
import { Accounts, NewAccount, RoleTable, type Account } from "@/components/team/accounts";
import { Empty, LinkTabs, PageHead, Section } from "@/components/ui";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getI18n()).t.team.title };
}

const ORDER: Role[] = ["OWNER", "MANAGER", "ADMIN", "ACCOUNTANT", "SUPERVISOR", "DOCUMENTS", "VIEWER"];
const PAGE = 60;

export default async function TeamPage({ searchParams }: { searchParams: Promise<{ tab?: string; who?: string; before?: string }> }) {
  const user = await requireUser();
  const [people, log] = [user.can("team.manage"), user.can("activity.view")];
  if (!people && !log) redirect("/?denied=1");
  const [{ t, locale }, params] = await Promise.all([getI18n(), searchParams]);
  const tab = log && (params.tab === "activity" || !people) ? "activity" : "people";
  const rows = await db.user.findMany({ where: { organizationId: user.organizationId }, orderBy: { createdAt: "asc" } });

  let content: React.ReactNode;
  if (tab === "people") {
    const holds = await Promise.all(rows.map(async (u) => (can(u, "cash.hold") || u.role !== "VIEWER" ? Number(await cashInHand(u.id)) : 0)));
    const list = rows.map((u, i): Account => ({
      id: u.id, name: u.name, email: shownEmail(u.email), phone: u.phone, phoneShown: u.phone ? fmtPhone(u.phone) : null, role: u.role, customRights: u.customRights, rights: rightsOf(u), locale: u.locale,
      active: u.active, photoId: u.photoFileId, seen: u.lastSeenAt ? ago(u.lastSeenAt, t, locale) : null, holds: holds[i], me: u.id === user.id,
    })).sort((a, b) => Number(b.active) - Number(a.active) || ORDER.indexOf(a.role) - ORDER.indexOf(b.role));
    content = <><Accounts list={list} isOwner={user.role === "OWNER"} /><RoleTable /></>;
  } else {
    const who = rows.find((u) => u.id === params.who);
    const events = await loadActivity(user, t, locale, { take: PAGE, before: Number.isNaN(Date.parse(params.before ?? "")) ? undefined : params.before, where: who ? { userId: who.id } : undefined });
    const days = [...new Set(events.map((e) => dayInRiyadh(new Date(e.at))))];
    const q = who ? `&who=${who.id}` : "";
    content = (
      <>
        <LinkTabs label={t.activity.everyone} className="mb-4" items={[{ href: "/team?tab=activity", label: t.activity.everyone, on: !who }, ...rows.map((u) => ({ href: `/team?tab=activity&who=${u.id}`, label: u.name, on: u.id === who?.id }))]} />
        <Section>
          {events.length ? days.map((d) => (
            <section key={d} className="mt-6 first:mt-0">
              <h2 className="border-b border-line pb-2 font-medium">{d === dayInRiyadh() ? t.common.today : fmtDate(d, locale, "long")}</h2>
              <ul className="divide-y divide-line">
                {events.filter((e) => dayInRiyadh(new Date(e.at)) === d).map((e) => {
                  const line = <><b className="font-medium">{e.who?.name ?? t.activity.system}</b> {e.text}</>;
                  return (
                    <li key={e.id} className="flex items-center gap-3.5 py-2.5">
                      <Avatar name={e.who?.name ?? "·"} photoId={e.who?.photoId} size={36} />
                      <p className="min-w-0 flex-1 leading-snug">{e.href ? <Link href={e.href} className="hover:underline">{line}</Link> : line}</p>
                      <time dateTime={e.at} className="num tnum shrink-0 text-sm text-ink-3">{new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Riyadh" }).format(new Date(e.at))}</time>
                    </li>
                  );
                })}
              </ul>
            </section>
          )) : <Empty icon={ClockCounterClockwiseIcon} title={t.activity.empty} />}
          {events.length === PAGE ? <Link href={`/team?tab=activity${q}&before=${encodeURIComponent(events[PAGE - 1].at)}`} className="btn btn-plain mt-5 w-full">{t.activity.older}</Link> : null}
        </Section>
      </>
    );
  }
  return (
    <>
      <PageHead title={t.team.title}>{tab === "people" ? <NewAccount isOwner={user.role === "OWNER"} /> : null}</PageHead>
      {people && log ? <LinkTabs label={t.team.title} className="mb-5" items={(["people", "activity"] as const).map((x) => ({ href: x === "people" ? "/team" : "/team?tab=activity", label: t.team.tabs[x], on: x === tab }))} /> : null}
      {content}
    </>
  );
}
