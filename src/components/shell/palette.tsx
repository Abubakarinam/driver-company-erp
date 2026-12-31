"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { fill, matches, norm, parseAmount, sar } from "@/lib/format";
import { Avatar } from "../avatar";
import { CarPicture } from "../car-picture";
import { useI18n } from "../i18n";
import { ArrowRightIcon, HandCoinsIcon, MagnifyingGlassIcon, XIcon, type Icon } from "../icons";
import { Plate } from "../plate";
import { allowed, useQuick, type Quick } from "../quick/provider";
import { useOptions } from "../quick/options";
import { ACTIONS, type NavItem } from "./nav";

interface Hit {
  key: string;
  group: string;
  title: string;
  sub?: string;
  face: React.ReactNode;
  end?: React.ReactNode;
  go: () => void;
}

const Tile = ({ icon: I }: { icon: Icon }) => (
  <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-brand-soft text-brand-text"><I size={22} weight="duotone" /></span>
);

/**
 * One box for everything: a driver, a plate, an iqama, a page, or something to do.
 * "50 imran" goes straight to lending 50 riyals to Imran.
 */
export function Palette({ open, onClose, nav }: { open: boolean; onClose: () => void; nav: NavItem[] }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (open && d && !d.open) d.showModal();
    if (!open && d?.open) d.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      onClose={() => open && onClose()}
      onPointerDown={(e) => e.target === e.currentTarget && onClose()}
      className="pop mt-[11dvh] w-[min(680px,calc(100vw-24px))] overflow-hidden rounded-[28px] bg-surface shadow-float max-sm:mt-3"
    >
      {open ? <Inner onClose={onClose} nav={nav} /> : null}
    </dialog>
  );
}

function Inner({ onClose, nav }: { onClose: () => void; nav: NavItem[] }) {
  const { t, locale } = useI18n();
  const router = useRouter();
  const quick = useQuick();
  const o = useOptions();
  const [q, setQ] = useState("");
  const [active, setActive] = useState(0);
  const list = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => input.current?.focus(), []);

  const hits = useMemo(() => {
    const go = (href: string) => () => {
      onClose();
      router.push(href);
    };
    const act = (x: Quick) => () => {
      onClose();
      quick.open(x);
    };
    const out: Hit[] = [];
    const words = norm(q).split(/\s+/).filter(Boolean);
    const r = t.shell.results;
    const drivers = [...(o?.drivers ?? []), ...(o?.former ?? []).map((d) => ({ ...d, car: null as string | null }))];
    const text = (d: (typeof drivers)[number]) => [d.name, d.nameAr, d.iqama, d.phone, d.car, d.car?.replace(" ", ""), d.company].filter(Boolean).join(" ");
    const name = (d: (typeof drivers)[number]) => (locale === "ar" && d.nameAr ? d.nameAr : d.name);

    // A small number next to a name is an amount to lend.
    const number = words.find((w) => parseAmount(w) !== null && w.length <= 5);
    const rest = words.filter((w) => w !== number).join(" ");
    if (number && rest && allowed("borrow", quick.can)) {
      for (const d of (o?.drivers ?? []).filter((x) => matches([x.name, x.nameAr].join(" "), rest)).slice(0, 3)) {
        out.push({
          key: `lend${d.id}`, group: r.actions, title: fill(t.cash.form.submitBorrow, { amount: sar(parseAmount(number)!, locale), name: name(d) }), sub: t.shell.actions.borrow,
          face: <Tile icon={HandCoinsIcon} />, end: <Avatar name={d.name} photoId={d.photoId} size={36} />, go: act({ kind: "borrow", driverId: d.id, amount: number }),
        });
      }
    }
    if (words.length) {
      for (const d of drivers.filter((x) => matches(text(x), q)).slice(0, 6)) {
        out.push({
          key: d.id, group: r.drivers, title: name(d), sub: [d.company, d.iqama, d.car ?? undefined].filter(Boolean).join(" · "),
          face: <Avatar name={d.name} photoId={d.photoId} size={44} />, end: d.car ? <Plate plate={d.car} width={66} /> : undefined, go: go(`/drivers/${d.id}`),
        });
      }
      for (const c of (o?.cars ?? []).filter((x) => matches([x.plate, x.plate.replace(" ", ""), x.title, x.driver?.name].filter(Boolean).join(" "), q)).slice(0, 5)) {
        out.push({
          key: c.id, group: r.cars, title: c.title || c.plate, sub: c.driver?.name ?? t.labels.carStatus[c.status],
          face: <span className="grid h-11 w-[72px] shrink-0 place-items-center"><CarPicture id={`s${c.id}`} body={c.body} color={c.color} width={72} /></span>,
          end: <Plate plate={c.plate} width={66} />, go: go(`/cars?car=${c.id}`),
        });
      }
    }
    for (const a of ACTIONS.filter((x) => allowed(x.q.kind, quick.can) && (!words.length || matches(t.shell.actions[x.key], q)))) {
      out.push({ key: a.key, group: r.actions, title: t.shell.actions[a.key], face: <Tile icon={a.icon} />, go: act(a.q) });
    }
    if (words.length) {
      for (const n of nav.filter((x) => matches(t.shell.nav[x.key], q))) out.push({ key: n.href, group: r.pages, title: t.shell.nav[n.key], face: <Tile icon={n.icon} />, go: go(n.href) });
    }
    return out;
  }, [q, o, t, locale, nav, onClose, quick, router]);

  const move = (to: number) => {
    const next = Math.max(0, Math.min(hits.length - 1, to));
    setActive(next);
    list.current?.querySelector(`[data-i="${next}"]`)?.scrollIntoView({ block: "nearest" });
  };

  return (
    <div className="flex max-h-[74dvh] flex-col">
      <div className="relative flex shrink-0 items-center border-b border-line">
        <MagnifyingGlassIcon size={24} className="pointer-events-none absolute start-6 text-ink-3" />
        <input
          ref={input}
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setActive(0);
            list.current?.scrollTo({ top: 0 });
          }}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") { e.preventDefault(); move(active + 1); }
            if (e.key === "ArrowUp") { e.preventDefault(); move(active - 1); }
            if (e.key === "Enter") { e.preventDefault(); hits[active]?.go(); }
          }}
          role="combobox"
          aria-expanded
          aria-controls="palette-list"
          aria-label={t.common.search}
          placeholder={t.shell.searchHint}
          className="min-h-[72px] w-full bg-transparent ps-16 pe-14 text-[19px] outline-none placeholder:text-ink-3"
        />
        <button type="button" onClick={onClose} aria-label={t.common.close} className="btn btn-quiet btn-icon btn-sm absolute end-4"><XIcon size={18} weight="bold" /></button>
      </div>
      <div ref={list} id="palette-list" role="listbox" aria-label={t.common.search} className="overflow-y-auto overscroll-contain p-2.5">
        {hits.length ? hits.map((h, i) => (
          <div key={h.key}>
            {i === 0 || hits[i - 1].group !== h.group ? <p className="px-3.5 pt-3 pb-1.5 text-[13px] font-[560] text-ink-3">{h.group}</p> : null}
            <div
              data-i={i}
              role="option"
              aria-selected={i === active}
              onPointerMove={() => i !== active && setActive(i)}
              onClick={h.go}
              className={`row cursor-pointer rounded-2xl px-3 py-2 ${i === active ? "bg-raised" : ""}`}
            >
              {h.face}
              <span className="min-w-0 flex-1">
                <span className="block truncate font-[600]">{h.title}</span>
                {h.sub ? <span className="block truncate text-[13.5px] text-ink-2">{h.sub}</span> : null}
              </span>
              {h.end}
              <ArrowRightIcon size={17} weight="bold" className={`shrink-0 text-ink-3 rtl:rotate-180 ${i === active ? "" : "opacity-0"}`} />
            </div>
          </div>
        )) : (
          <div className="px-6 py-12 text-center">
            <p className="head text-[17px]">{o ? t.common.nothingFound : "…"}</p>
            {o ? <p className="mt-1 text-ink-2">{t.common.tryOther}</p> : null}
          </div>
        )}
      </div>
    </div>
  );
}
