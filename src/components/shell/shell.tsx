"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import type { InboxItem } from "@/lib/inbox";
import type { Right } from "@/lib/rights";
import { Avatar } from "../avatar";
import { useI18n } from "../i18n";
import { CaretUpDownIcon, ListIcon, MagnifyingGlassIcon, PlusIcon, SignOutIcon, TranslateIcon, UserIcon } from "../icons";
import { Mark } from "../mark";
import { Menu, MenuItem, MenuLine } from "../menu";
import { allowed, QuickProvider, useQuick } from "../quick/provider";
import { Sheet } from "../sheet";
import { ViewerProvider } from "../viewer";
import { BellFace, BellList } from "./bell";
import { ACTIONS, GROUPS, navFor, type NavItem } from "./nav";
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
    return <img src={`/files/${org.logoId}?w=120`} alt="" width={size} height={size} style={{ borderRadius: 7 }} className="shrink-0 bg-white object-contain shadow-[0_0_0_1px_var(--line)]" />;
  }
  return <Mark size={size} />;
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

      {/* Desktop: one light menu with everything that is needed on every page. */}
      <aside className="fixed inset-y-0 start-0 z-40 flex w-62 flex-col border-e border-line bg-canvas px-3 pt-3.5 pb-3 max-md:hidden">
        <div className="mb-3 flex items-center gap-1">
          <Link href="/" className="flex min-h-10 min-w-0 flex-1 items-center gap-2.5 rounded-md px-1.5">
            <Logo org={org} size={28} />
            <span className="head line-clamp-2 leading-tight">{org.name}</span>
          </Link>
          <Menu start label={t.shell.bell} className="btn btn-icon btn-sm btn-quiet relative" button={<BellFace count={inbox.length} />}>
            <div className="w-[380px]"><BellList items={inbox} /></div>
          </Menu>
        </div>
        <button type="button" onClick={() => setSearch(true)} className="flex min-h-9 w-full items-center gap-2 rounded-md bg-surface ps-2.5 pe-2 text-start text-sm text-ink-3 shadow-[inset_0_0_0_1px_var(--line-strong)] transition-colors hover:text-ink-2">
          <MagnifyingGlassIcon size={16} className="shrink-0" />
          <span className="flex-1 truncate">{t.common.search}</span>
          <kbd className="num rounded-sm bg-raised px-1.5 font-sans text-xs leading-5 text-ink-3">Ctrl K</kbd>
        </button>
        {actions.length ? (
          <div className="mt-2 [&>div>button]:w-full">
            <Menu start className="btn btn-plain" button={<><PlusIcon />{t.shell.new}</>}>
              {actions.map((a) => <MenuItem key={a.key} icon={a.icon} onClick={() => quick.open(a.q)}>{t.shell.actions[a.key]}</MenuItem>)}
            </Menu>
          </div>
        ) : null}
        <nav aria-label={t.shell.menu} className="mt-4 grid gap-4">
          {GROUPS.map((g) => {
            const items = nav.filter((n) => n.group === g);
            return items.length ? (
              <div key={g ?? "home"} className="grid gap-px">
                {g ? <p className="px-2.5 pb-1 text-xs font-medium text-ink-3">{t.shell.groups[g]}</p> : null}
                {items.map((n) => {
                  const on = isOn(n.href);
                  const count = counts[n.key];
                  return (
                    <Link
                      key={n.href} href={n.href} aria-current={on ? "page" : undefined}
                      className={`flex min-h-8.5 items-center gap-2.5 rounded-md px-2.5 font-medium transition-colors ${on ? "bg-surface text-ink shadow-[0_0_0_1px_var(--line),var(--shadow-press)]" : "text-ink-2 hover:bg-sunken/70 hover:text-ink"}`}
                    >
                      <n.icon size={18} weight={on ? "fill" : "regular"} className={`shrink-0 ${on ? "text-brand-text" : ""}`} />
                      <span className="flex-1 truncate">{t.shell.nav[n.key]}</span>
                      {count ? <span className="num tnum rounded-sm bg-bad-soft px-1.5 text-xs leading-5 font-medium text-bad">{count}</span> : null}
                    </Link>
                  );
                })}
              </div>
            ) : null;
          })}
        </nav>
        <div className="mt-auto pt-3">
          <Menu
            up start label={user.name}
            className="flex w-full items-center gap-2.5 rounded-md p-1.5 text-start transition-colors hover:bg-sunken/70"
            button={
              <>
                <Avatar name={user.name} photoId={user.photoId} size={30} />
                <span className="min-w-0 flex-1 text-sm">
                  <span className="block truncate leading-snug font-medium">{user.name}</span>
                  <span className="block truncate text-xs text-ink-3">{user.role}</span>
                </span>
                <CaretUpDownIcon size={14} className="shrink-0 text-ink-3" />
              </>
            }
          >
            {account}
          </Menu>
        </div>
      </aside>

      {/* Phone: a short bar on top */}
      <header className="sticky top-0 z-30 flex items-center gap-1 border-b border-line bg-surface px-4 pt-[max(6px,env(safe-area-inset-top))] pb-1.5 md:hidden">
        <Link href="/" className="row min-w-0 flex-1"><Logo org={org} size={28} /><span className="head truncate text-base">{org.name}</span></Link>
        <button type="button" aria-label={t.common.search} onClick={() => setSearch(true)} className="grid size-11 place-items-center rounded-md text-ink-2 hover:bg-raised"><MagnifyingGlassIcon size={18} /></button>
        <button type="button" aria-label={t.shell.bell} onClick={() => setSheet("bell")} className="relative -me-2 grid size-11 place-items-center rounded-md text-ink-2 hover:bg-raised"><BellFace count={inbox.length} /></button>
      </header>

      <div className="md:ms-62 md:min-h-dvh">
        <main id="page" tabIndex={-1} className="mx-auto max-w-[1360px] px-9 pt-7 pb-20 outline-none max-md:px-4 max-md:pt-5 max-md:pb-28">{children}</main>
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
