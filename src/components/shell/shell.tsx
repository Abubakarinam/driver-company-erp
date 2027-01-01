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

function Logo({ org, size = 32 }: { org: ShellProps["org"]; size?: number }) {
  if (org.logoId) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={`/files/${org.logoId}?w=120`} alt="" width={size} height={size} style={{ borderRadius: 8 }} className="shrink-0 bg-white object-contain" />;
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
    <Link key={n.href} href={n.href} aria-current={isOn(n.href) ? "page" : undefined} className="grid min-h-14 flex-1 content-center justify-items-center gap-0.5 text-xs font-medium text-ink-2 aria-[current]:text-brand-text">
      <n.icon size={22} weight={isOn(n.href) ? "fill" : "regular"} />
      <span className="max-w-full truncate">{n.key === "cash" ? t.shell.cashShort : t.shell.nav[n.key]}</span>
    </Link>
  );

  const account = (
    <>
      <MenuItem icon={UserIcon} href="/me">{t.shell.profile}</MenuItem>
      <a role="menuitem" href="/lang" className="flex min-h-11 items-center gap-3 rounded-md px-3 font-medium hover:bg-raised">
        <TranslateIcon size={18} className="opacity-80" />
        {t.shell.language}
      </a>
      <div className="px-1 py-1"><ThemeChoice /></div>
      <MenuLine />
      <form action="/logout" method="post">
        <button role="menuitem" type="submit" className="flex min-h-11 w-full items-center gap-3 rounded-md px-3 text-start font-medium text-bad hover:bg-raised">
          <SignOutIcon size={18} className="rtl:-scale-x-100" />
          {t.shell.signOut}
        </button>
      </form>
    </>
  );

  return (
    <div className="min-h-dvh">
      <a href="#page" className="fixed start-4 top-4 z-[60] -translate-y-24 rounded-md bg-surface px-4 py-2.5 font-medium shadow-float focus:translate-y-0">{t.shell.skip}</a>

      {/* Desktop: a quiet dark menu. Blue marks only the open page. */}
      <aside className="fixed inset-y-0 start-0 z-40 flex w-60 flex-col bg-frame px-3 pt-4 pb-3 text-white max-md:hidden">
        <Link href="/" className="row mb-5 min-h-10 rounded-md px-2 focus-visible:outline-white">
          <Logo org={org} />
          <span className="head line-clamp-2 text-base leading-tight">{org.name}</span>
        </Link>
        <nav aria-label={t.shell.menu} className="grid gap-0.5">
          {nav.map((n) => {
            const on = isOn(n.href);
            const count = counts[n.key];
            return (
              <Link
                key={n.href}
                href={n.href}
                aria-current={on ? "page" : undefined}
                className={`flex min-h-9 items-center gap-2.5 rounded-md px-2.5 transition-colors focus-visible:outline-white ${on ? "bg-brand font-medium text-white" : "text-white/75 hover:bg-white/8 hover:text-white"}`}
              >
                <n.icon size={18} className="shrink-0" />
                <span className="flex-1 truncate">{t.shell.nav[n.key]}</span>
                {count ? <span className="num tnum text-sm text-[#ff9a95]">{count}</span> : null}
              </Link>
            );
          })}
        </nav>
        <div className="mt-auto">
          <Menu
            up start label={user.name}
            className="flex w-full items-center gap-2.5 rounded-md p-2 text-start transition-colors hover:bg-white/8 focus-visible:outline-white"
            button={
              <>
                <Avatar name={user.name} photoId={user.photoId} size={32} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate leading-snug font-medium">{user.name}</span>
                  <span className="block truncate text-sm text-white/65">{user.role}</span>
                </span>
              </>
            }
          >
            {account}
          </Menu>
        </div>
      </aside>

      {/* Phone: a short dark bar on top */}
      <header className="sticky top-0 z-30 flex items-center gap-3 bg-frame px-4 pt-[max(10px,env(safe-area-inset-top))] pb-2.5 text-white md:hidden">
        <Link href="/" className="row min-w-0 flex-1"><Logo org={org} size={28} /><span className="head truncate text-base">{org.name}</span></Link>
        <button type="button" aria-label={t.common.search} onClick={() => setSearch(true)} className="grid size-11 place-items-center rounded-md hover:bg-white/8"><MagnifyingGlassIcon size={18} /></button>
        <button type="button" aria-label={t.shell.bell} onClick={() => setSheet("bell")} className="relative -me-2 grid size-11 place-items-center rounded-md hover:bg-white/8"><BellFace count={inbox.length} /></button>
      </header>

      <div className="bg-canvas md:ms-60 md:min-h-dvh">
        <div className="sticky top-0 z-20 flex min-h-15 items-center gap-3 border-b border-line bg-canvas px-8 max-md:hidden">
          <button type="button" onClick={() => setSearch(true)} className="flex min-h-9 w-full max-w-[400px] items-center gap-2.5 rounded-md bg-surface ps-3 pe-2 text-start text-ink-3 shadow-[inset_0_0_0_1px_var(--line-strong)] transition-colors hover:text-ink-2">
            <MagnifyingGlassIcon size={18} className="shrink-0" />
            <span className="flex-1 truncate">{t.shell.searchPlaceholder}</span>
            <kbd className="num rounded-sm bg-raised px-1.5 font-sans text-xs leading-5 text-ink-3">Ctrl K</kbd>
          </button>
          <div className="ms-auto flex items-center gap-2">
            <Menu label={t.shell.bell} className="btn btn-icon btn-quiet relative !min-h-9 !w-9" button={<BellFace count={inbox.length} />}>
              <div className="w-[380px]"><BellList items={inbox} /></div>
            </Menu>
            {actions.length ? (
              <Menu className="btn btn-plain !min-h-9 !px-3" button={<><PlusIcon size={18} />{t.shell.new}</>}>
                {actions.map((a) => <MenuItem key={a.key} icon={a.icon} onClick={() => quick.open(a.q)}>{t.shell.actions[a.key]}</MenuItem>)}
              </Menu>
            ) : null}
          </div>
        </div>
        <main id="page" tabIndex={-1} className="mx-auto max-w-[1440px] px-8 pt-7 pb-20 outline-none max-md:px-4 max-md:pt-5 max-md:pb-28">{children}</main>
      </div>

      <nav aria-label={t.shell.menu} className="fixed inset-x-0 bottom-0 z-30 flex items-center border-t border-line bg-surface px-1 pb-[env(safe-area-inset-bottom)] md:hidden">
        {tabs.slice(0, half).map(tab)}
        {actions.length ? (
          <button type="button" aria-label={t.shell.new} onClick={() => setSheet("new")} className="mx-2 grid size-11 shrink-0 place-items-center rounded-md bg-brand text-white">
            <PlusIcon size={18} />
          </button>
        ) : null}
        {tabs.slice(half).map(tab)}
        <button type="button" onClick={() => setSheet("more")} className="grid min-h-14 flex-1 content-center justify-items-center gap-0.5 text-xs font-medium text-ink-2">
          <ListIcon size={18} />
          {t.shell.more}
        </button>
      </nav>

      <Sheet open={sheet === "new"} onClose={() => setSheet(null)} title={t.shell.new}>
        <div className="grid divide-y divide-line overflow-y-auto px-5 pb-8">
          {actions.map((a) => (
            <button key={a.key} type="button" onClick={() => { setSheet(null); quick.open(a.q); }} className="flex min-h-13 items-center gap-3 text-start font-medium">
              <a.icon size={20} className="shrink-0 text-ink-3" />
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
            <Link key={n.href} href={n.href} className="flex min-h-12 items-center gap-3 rounded-md px-3 font-medium hover:bg-raised">
              <n.icon size={20} className="text-ink-3" />
              <span className="flex-1">{t.shell.nav[n.key]}</span>
              {counts[n.key] ? <span className="num tnum text-bad">{counts[n.key]}</span> : null}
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
