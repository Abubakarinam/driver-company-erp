"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import type { InboxItem } from "@/lib/inbox";
import type { Right } from "@/lib/rights";
import { Avatar } from "../avatar";
import { useI18n } from "../i18n";
import { ListIcon, MagnifyingGlassIcon, PlusIcon, SignOutIcon, TranslateIcon, UserIcon } from "../icons";
import { Mark } from "../mark";
import { Menu, MenuItem, MenuLine } from "../menu";
import { allowed, QuickProvider, useQuick } from "../quick/provider";
import { Sheet } from "../sheet";
import { ViewerProvider } from "../viewer";
import { BellFace, BellList } from "./bell";
import { ACTIONS, navFor, type NavItem } from "./nav";
import { Palette } from "./palette";
import { ThemeChoice } from "./theme";

export interface ShellProps {
  org: { name: string; logoId: string | null };
  user: { name: string; role: string; photoId: string | null };
  rights: Right[];
  inbox: InboxItem[];
  /** Small numbers next to the menu, for example how many papers have expired. */
  counts: Partial<Record<NavItem["key"], number>>;
  children: React.ReactNode;
}

export function Shell(p: ShellProps) {
  return (
    <ViewerProvider>
      <QuickProvider rights={p.rights}>
        <Frame {...p} />
      </QuickProvider>
    </ViewerProvider>
  );
}

function Logo({ org, size = 42 }: { org: ShellProps["org"]; size?: number }) {
  if (org.logoId) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={`/files/${org.logoId}?w=120`} alt="" width={size} height={size} style={{ borderRadius: size * 0.3 }} className="shrink-0 bg-white object-contain" />;
  }
  return <Mark size={size} inverse />;
}

function Frame({ org, user, rights, inbox, counts, children }: ShellProps) {
  const { t } = useI18n();
  const path = usePathname();
  const quick = useQuick();
  const [search, setSearch] = useState(false);
  const [sheet, setSheet] = useState<"new" | "more" | "bell" | null>(null);
  const nav = useMemo(() => navFor(rights), [rights]);
  const isOn = (href: string) => (href === "/" ? path === "/" : path === href || path.startsWith(`${href}/`));
  const actions = ACTIONS.filter((a) => allowed(a.q.kind, quick.can));
  const closeSearch = useCallback(() => setSearch(false), []);

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearch(true);
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);
  useEffect(() => setSheet(null), [path]);

  const tabs = nav.filter((n) => ["home", "cash", "drivers", "cars"].includes(n.key)).slice(0, 4);
  const half = Math.ceil(tabs.length / 2);
  const tab = (n: NavItem) => (
    <Link key={n.href} href={n.href} aria-current={isOn(n.href) ? "page" : undefined} className="grid min-h-14 flex-1 content-center justify-items-center gap-0.5 text-[11px] font-[600] text-ink-2 aria-[current]:text-brand-text">
      <n.icon size={25} weight={isOn(n.href) ? "fill" : "regular"} />
      <span className="max-w-full truncate">{n.key === "cash" ? t.shell.cashShort : t.shell.nav[n.key]}</span>
    </Link>
  );

  const account = (
    <>
      <MenuItem icon={UserIcon} href="/me">{t.shell.profile}</MenuItem>
      <a role="menuitem" href="/lang" className="flex min-h-11 items-center gap-3 rounded-xl px-3 font-[540] hover:bg-raised">
        <TranslateIcon size={20} weight="duotone" className="opacity-80" />
        {t.shell.language}
      </a>
      <div className="px-1 py-1"><ThemeChoice /></div>
      <MenuLine />
      <form action="/logout" method="post">
        <button role="menuitem" type="submit" className="flex min-h-11 w-full items-center gap-3 rounded-xl px-3 text-start font-[540] text-bad hover:bg-raised">
          <SignOutIcon size={20} weight="duotone" className="rtl:-scale-x-100" />
          {t.shell.signOut}
        </button>
      </form>
    </>
  );

  return (
    <div className="min-h-dvh md:bg-frame">
      <a href="#page" className="fixed start-4 top-4 z-[60] -translate-y-24 rounded-xl bg-surface px-4 py-2.5 font-[600] shadow-float focus:translate-y-0">{t.shell.skip}</a>

      {/* Desktop: a coloured frame with the menu. The page scrolls under its rounded edge. */}
      <aside className="fixed inset-y-0 start-0 z-40 flex w-[244px] flex-col px-3.5 pt-5 pb-3.5 text-white max-md:hidden">
        <Link href="/" className="row mb-7 rounded-2xl px-2 focus-visible:outline-white">
          <Logo org={org} />
          <span className="head line-clamp-2 text-[17.5px] leading-[1.18]">{org.name}</span>
        </Link>
        <nav aria-label={t.shell.menu} className="grid gap-1">
          {nav.map((n) => {
            const on = isOn(n.href);
            const count = counts[n.key];
            return (
              <Link
                key={n.href}
                href={n.href}
                aria-current={on ? "page" : undefined}
                className={`flex min-h-[46px] items-center gap-3.5 rounded-[15px] px-3.5 text-[15.5px] font-[590] transition-colors focus-visible:outline-white ${on ? "bg-white text-[#12141a]" : "text-white/85 hover:bg-white/12 hover:text-white"}`}
              >
                <n.icon size={22} weight={on ? "fill" : "duotone"} className={on ? "text-brand" : ""} />
                <span className="flex-1 truncate">{t.shell.nav[n.key]}</span>
                {count ? <span className={`num tnum min-w-6 rounded-full px-1.5 text-center text-[13px] leading-6 font-[680] ${on ? "bg-[#e5202f] text-white" : "bg-white/20"}`}>{count}</span> : null}
              </Link>
            );
          })}
        </nav>
        <div className="mt-auto">
          <Menu
            up start label={user.name}
            className="flex w-full items-center gap-3 rounded-[18px] bg-white/12 p-2.5 text-start transition-colors hover:bg-white/20 focus-visible:outline-white"
            button={
              <>
                <Avatar name={user.name} photoId={user.photoId} size={40} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate leading-snug font-[620]">{user.name}</span>
                  <span className="block truncate text-[13px] text-white/80">{user.role}</span>
                </span>
              </>
            }
          >
            {account}
          </Menu>
        </div>
      </aside>
      <div aria-hidden className="pointer-events-none fixed inset-y-2.5 start-[244px] end-2.5 z-30 rounded-[30px] shadow-[0_0_0_60px_var(--frame)] max-md:hidden" />

      {/* Phone: a short coloured bar on top */}
      <header className="sticky top-0 z-30 flex items-center gap-3 bg-frame px-4 pt-[max(10px,env(safe-area-inset-top))] pb-2.5 text-white md:hidden">
        <Link href="/" className="row min-w-0 flex-1"><Logo org={org} size={34} /><span className="head truncate text-[17px]">{org.name}</span></Link>
        <button type="button" aria-label={t.common.search} onClick={() => setSearch(true)} className="grid size-11 place-items-center rounded-full bg-white/14"><MagnifyingGlassIcon size={21} weight="bold" /></button>
        <button type="button" aria-label={t.shell.bell} onClick={() => setSheet("bell")} className="relative grid size-11 place-items-center rounded-full bg-white/14"><BellFace count={inbox.length} /></button>
      </header>

      <div className="bg-canvas md:ms-[244px] md:me-2.5 md:min-h-dvh md:rounded-[30px] md:pt-2.5">
        <div className="sticky top-2.5 z-20 flex items-center gap-3 rounded-t-[30px] bg-canvas/92 px-8 pt-4 pb-3 backdrop-blur-md max-md:hidden lg:px-10">
          <button type="button" onClick={() => setSearch(true)} className="flex min-h-12 w-full max-w-[430px] items-center gap-3 rounded-full bg-surface ps-4.5 pe-3 text-start text-ink-3 shadow-card transition-colors hover:text-ink-2">
            <MagnifyingGlassIcon size={20} weight="bold" className="shrink-0" />
            <span className="flex-1 truncate">{t.shell.searchPlaceholder}</span>
            <kbd className="num rounded-lg font-sans bg-raised px-2 py-1 text-[12px] font-[600] text-ink-3">Ctrl K</kbd>
          </button>
          <div className="ms-auto flex items-center gap-2.5">
            <Menu label={t.shell.bell} className="btn btn-icon relative !min-h-12 !w-12 rounded-full bg-surface shadow-card hover:bg-raised" button={<BellFace count={inbox.length} />}>
              <div className="w-[380px]"><BellList items={inbox} /></div>
            </Menu>
            {actions.length ? (
              <Menu className="btn btn-ink !min-h-12 rounded-full !ps-4.5 !pe-5.5" button={<><PlusIcon size={18} weight="bold" />{t.shell.new}</>}>
                {actions.map((a) => <MenuItem key={a.key} icon={a.icon} onClick={() => quick.open(a.q)}>{t.shell.actions[a.key]}</MenuItem>)}
              </Menu>
            ) : null}
          </div>
        </div>
        <main id="page" tabIndex={-1} className="mx-auto max-w-[1320px] px-8 pt-3 pb-20 outline-none max-md:px-4 max-md:pt-5 max-md:pb-32 lg:px-10">{children}</main>
      </div>

      <nav aria-label={t.shell.menu} className="fixed inset-x-0 bottom-0 z-30 flex items-center border-t border-line bg-surface/95 px-1 pb-[env(safe-area-inset-bottom)] backdrop-blur-md md:hidden">
        {tabs.slice(0, half).map(tab)}
        {actions.length ? (
          <button type="button" aria-label={t.shell.new} onClick={() => setSheet("new")} className="mx-1.5 -mt-6 grid size-[58px] shrink-0 place-items-center rounded-[22px] bg-brand text-white shadow-float">
            <PlusIcon size={27} weight="bold" />
          </button>
        ) : null}
        {tabs.slice(half).map(tab)}
        <button type="button" onClick={() => setSheet("more")} className="grid min-h-14 flex-1 content-center justify-items-center gap-0.5 text-[11px] font-[600] text-ink-2">
          <ListIcon size={25} />
          {t.shell.more}
        </button>
      </nav>

      <Sheet open={sheet === "new"} onClose={() => setSheet(null)} title={t.shell.new}>
        <div className="grid grid-cols-2 gap-2.5 overflow-y-auto px-5 pb-8">
          {actions.map((a) => (
            <button key={a.key} type="button" onClick={() => { setSheet(null); quick.open(a.q); }} className="grid min-h-[104px] content-between justify-items-start rounded-[20px] bg-raised p-4 text-start leading-snug font-[600]">
              <a.icon size={28} weight="duotone" className="text-brand-text" />
              {t.shell.actions[a.key]}
            </button>
          ))}
        </div>
      </Sheet>
      <Sheet open={sheet === "bell"} onClose={() => setSheet(null)} title={t.shell.bell}>
        <div className="overflow-y-auto px-3 pb-8 [&_.head]:hidden"><BellList items={inbox} onPick={() => setSheet(null)} /></div>
      </Sheet>
      <Sheet open={sheet === "more"} onClose={() => setSheet(null)} title={user.name} sub={user.role}>
        <div className="grid gap-1 overflow-y-auto px-4 pb-8">
          {nav.filter((n) => !tabs.includes(n)).map((n) => (
            <Link key={n.href} href={n.href} className="flex min-h-13 items-center gap-3.5 rounded-2xl px-3 text-[16px] font-[590] hover:bg-raised">
              <n.icon size={24} weight="duotone" className="text-brand-text" />
              <span className="flex-1">{t.shell.nav[n.key]}</span>
              {counts[n.key] ? <span className="num tnum rounded-full bg-bad-soft px-2.5 text-[14px] leading-6 font-[660] text-bad">{counts[n.key]}</span> : null}
            </Link>
          ))}
          <MenuLine />
          {account}
        </div>
      </Sheet>
      <Palette open={search} onClose={closeSearch} nav={nav} />
    </div>
  );
}
