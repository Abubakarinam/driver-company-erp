"use client";

import Link from "next/link";
import { useDeferredValue, useMemo, useState } from "react";
import { fill, fmtDate, fmtHijri, fmtPeriod, ltr, matches, plural } from "@/lib/format";
import { paperName, timeLeft } from "@/lib/paper-words";
import type { PaperRow } from "@/lib/papers";
import { Avatar } from "../avatar";
import { CarPicture } from "../car-picture";
import { useI18n } from "../i18n";
import { ArrowsClockwiseIcon, BuildingsIcon, CheckCircleIcon, FilePdfIcon, MagnifyingGlassIcon, PlusIcon, XIcon } from "../icons";
import { CarPaperSheet, DocumentSheet, type DocKey } from "../quick/doc-sheets";
import { useQuick } from "../quick/provider";
import { Chip, Empty, STATE_TONE } from "../ui";
import { useViewer } from "../viewer";

export const PAPER_SHOWS = ["expired", "soon", "missing", "all"] as const;
export type PaperShow = (typeof PAPER_SHOWS)[number];
type Kind = "all" | "drivers" | "cars";

const isMissing = (p: PaperRow) => p.state === "missing" || p.state === "absent";
const TEST: Record<PaperShow, (p: PaperRow) => boolean> = { expired: (p) => p.state === "expired", soon: (p) => p.state === "soon", missing: isMissing, all: () => true };
const STEP = 60;

/** Every paper of the company in one place, the nearest expiry first, with the button that renews it. */
export function PaperList({ papers, first, months }: { papers: PaperRow[]; first: PaperShow; months: string[] }) {
  const { t, locale } = useI18n();
  const d = t.docs;
  const { can } = useQuick();
  const [show, setShow] = useState<PaperShow>(first);
  const [month, setMonth] = useState<string | null>(null);
  const [kind, setKind] = useState<Kind>("all");
  const [q, setQ] = useState("");
  const [max, setMax] = useState(STEP);
  const [open, setOpen] = useState<{ p: PaperRow; on: boolean; n: number } | null>(null);
  const search = useDeferredValue(q);

  const ofKind = useMemo(() => papers.filter((p) => kind === "all" || (kind === "drivers" ? p.owner === "driver" : p.owner === "car")), [papers, kind]);
  const list = useMemo(() => ofKind.filter((p) => (search
    ? matches([p.name, p.nameAr, p.number, p.name.replace(/\s/g, ""), paperName(p.paper, t)].filter(Boolean).join(" "), search)
    : month ? p.state !== "expired" && p.expires?.startsWith(month) : TEST[show](p))), [ofKind, search, month, show, t]);
  const groups = useMemo(() => {
    const by = new Map<string, PaperRow[]>();
    for (const p of list.slice(0, max)) {
      const k = p.state === "expired" ? "expired" : isMissing(p) || !p.expires ? "none" : p.expires.slice(0, 7);
      by.set(k, [...(by.get(k) ?? []), p]);
    }
    return [...by].sort(([a], [b]) => (a === "expired" ? -1 : b === "expired" ? 1 : a === "none" ? 1 : b === "none" ? -1 : a.localeCompare(b)));
  }, [list, max]);

  const choose = (s: PaperShow) => {
    setShow(s); setMonth(null); setQ(""); setMax(STEP);
    window.history.replaceState(null, "", `/documents?show=${s}`);
  };
  const edit = (p: PaperRow) => setOpen((x) => ({ p, on: true, n: (x?.n ?? 0) + 1 }));
  const close = () => setOpen((x) => (x ? { ...x, on: false } : x));
  const o = open?.p;

  return (
    <>
      <YearAhead papers={ofKind} months={months} month={search ? null : month} onPick={(m) => { setQ(""); setMax(STEP); if (m === "expired") choose("expired"); else setMonth((x) => (x === m ? null : m)); }} />

      <div className="mt-6 mb-4 flex flex-wrap items-center gap-2.5">
        <div role="group" aria-label={t.common.status} className="-mx-1 flex gap-1 overflow-x-auto px-1 py-1 [scrollbar-width:none]">
          {PAPER_SHOWS.map((s) => {
            const on = !search && !month && show === s;
            return (
              <button key={s} type="button" aria-pressed={on} onClick={() => choose(s)} className={`flex min-h-10 shrink-0 items-center gap-2 rounded-full px-4 font-[590] transition-colors ${on ? "bg-ink text-surface" : "text-ink-2 hover:bg-sunken hover:text-ink"}`}>
                {d.filters[s]}<span className={`num tnum text-[13px] ${on ? "opacity-70" : "text-ink-3"}`}>{ofKind.filter(TEST[s]).length}</span>
              </button>
            );
          })}
          {month ? <button type="button" aria-pressed onClick={() => setMonth(null)} className="flex min-h-10 shrink-0 items-center gap-2 rounded-full bg-ink px-4 font-[590] text-surface">{fmtPeriod(month, locale)}<XIcon size={14} weight="bold" /></button> : null}
        </div>
        <label className="relative ms-auto w-[270px] max-md:w-full">
          <span className="sr-only">{t.common.search}</span>
          <MagnifyingGlassIcon size={19} className="pointer-events-none absolute start-4 top-1/2 -translate-y-1/2 text-ink-3" />
          <input value={q} onChange={(e) => { setQ(e.target.value); setMax(STEP); }} placeholder={d.searchPlaceholder} className="input !bg-surface !ps-11" />
        </label>
        <select aria-label={d.columns.who} value={kind} onChange={(e) => setKind(e.target.value as Kind)} className="input !w-auto !bg-surface max-md:!w-full">
          {(["all", "drivers", "cars"] as const).map((k) => <option key={k} value={k}>{d.kinds[k]}</option>)}
        </select>
      </div>

      <div className="card p-6 max-md:p-4">
        {groups.length ? groups.map(([k, rows]) => (
          <section key={k} className="mt-8 first:mt-0">
            <h2 className="head flex items-baseline gap-2.5 border-b-2 border-ink pb-2 text-[17px]">{k === "expired" ? d.filters.expired : k === "none" ? d.noDate : fmtPeriod(k, locale)}<span className="num tnum text-[14px] font-[560] text-ink-3">{rows.length}</span></h2>
            <ul className="divide-y divide-line">{rows.map((p) => <Row key={p.key} p={p} canEdit={p.owner === "driver" ? can("documents.edit") : p.owner === "car" ? can("cars.edit") : can("settings.manage")} onEdit={() => edit(p)} />)}</ul>
          </section>
        )) : search ? <Empty icon={MagnifyingGlassIcon} title={t.common.nothingFound} text={t.common.tryOther} />
          : <Empty icon={CheckCircleIcon} title={show === "missing" ? d.nothingMissing : d.allClear} text={show === "soon" ? d.allClearText : undefined} />}
        {list.length > max ? <button type="button" className="btn btn-plain mt-6 w-full" onClick={() => setMax((n) => n + STEP)}>{fill(d.showMore, { n: Math.min(STEP, list.length - max) })}</button> : null}
      </div>

      {o ? (
        <div key={open.n} className="contents">
          {o.owner === "car" ? <CarPaperSheet open={open.on} onClose={close} vehicleId={o.ownerId} plate={o.name} paper={o.paper as "registration" | "insurance"} />
          : <DocumentSheet
              open={open.on} onClose={close} driverId={o.ownerId} type={o.doc ? undefined : (o.paper as DocKey)} renew={Boolean(o.doc && o.expires)}
              doc={o.doc ? { id: o.doc.id, type: o.paper as DocKey, number: o.number, issueDate: o.issued ?? "", expiryDate: o.expires ?? "", notes: o.doc.notes, verified: o.verified, fileId: o.doc.front?.id ?? null, backFileId: o.doc.back?.id ?? null } : undefined}
            />}
        </div>
      ) : null}
    </>
  );
}

function Row({ p, canEdit, onEdit }: { p: PaperRow; canEdit: boolean; onEdit: () => void }) {
  const { t, locale } = useI18n();
  const viewer = useViewer();
  const d = t.docs;
  const label = paperName(p.paper, t);
  const name = p.car ? ltr(p.name) : locale === "ar" && p.nameAr ? p.nameAr : p.name;
  const front = p.doc?.front ?? null;
  const files = [front ? { ...front, title: `${label}: ${name}` } : null, p.doc?.back ? { ...p.doc.back, title: `${label}: ${name}` } : null].filter((x) => x !== null);
  const frame = "grid h-[62px] w-[98px] shrink-0 place-items-center overflow-hidden rounded-[10px]";
  const href = p.owner === "driver" ? `/drivers/${p.ownerId}` : p.owner === "car" ? `/cars?car=${p.ownerId}` : "/settings";
  return (
    <li className="grid grid-cols-[98px_minmax(0,1.15fr)_minmax(0,1fr)_minmax(130px,0.7fr)_auto_116px] items-center gap-x-5 gap-y-2 py-3.5 max-lg:grid-cols-[98px_minmax(0,1fr)_auto] max-sm:gap-x-3.5">
      <div className="max-lg:row-span-2 max-lg:self-start">
        {front ? (
          <button type="button" aria-label={`${d.view}: ${label}, ${name}`} onClick={() => viewer.open(files)} className={`${frame} bg-sunken shadow-[0_0_0_1px_var(--line)] transition-transform hover:scale-[1.04]`}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {front.pdf ? <FilePdfIcon size={30} weight="duotone" className="text-bad" /> : <img src={`/files/${front.id}?w=240`} alt="" loading="lazy" className={`size-full object-cover ${p.state === "expired" ? "opacity-60 grayscale" : ""}`} />}
          </button>
        ) : p.car ? <span className={frame}><CarPicture id={`p-${p.key}`} body={p.car.body} color={p.car.color} width={94} /></span>
        : p.owner === "company" ? <span className={`${frame} bg-brand-soft text-brand-text`}><BuildingsIcon size={29} weight="duotone" /></span>
        : <span className={`${frame} border-2 border-dashed ${p.state === "absent" ? "border-warn-mark/60" : "border-line-strong"} text-center text-[12px] leading-tight text-ink-3`}>{p.state === "absent" ? null : d.noScan}</span>}
      </div>
      <Link href={href} className="flex min-w-0 items-center gap-3 hover:underline max-lg:order-1">
        {p.owner === "driver" ? <Avatar name={p.name} photoId={p.photoId} size={38} className="max-sm:hidden" /> : null}
        <span className="min-w-0 leading-snug"><span className="block truncate font-[620]">{name}</span><span className="hidden truncate text-[13.5px] text-ink-3 lg:block">{p.owner === "company" ? d.companies : p.company}</span></span>
      </Link>
      <div className="min-w-0 leading-snug max-lg:order-3 max-lg:col-start-2">
        <span className="block truncate font-[560]">{label}</span>
        {p.number ? <span className="num tnum block truncate text-[14px] text-ink-2">{p.number}</span> : null}
        {p.expires ? <span className="block text-[14px] text-ink-2 lg:hidden">{fmtDate(p.expires, locale)}</span> : null}
      </div>
      <div className="leading-snug max-lg:hidden">
        {p.expires ? <><span className="tnum block font-[560]">{fmtDate(p.expires, locale)}</span><span className="tnum block text-[13.5px] text-ink-3">{fmtHijri(p.expires, locale)}</span></> : null}
      </div>
      <div className="max-lg:order-2 lg:min-w-[126px]"><Chip tone={STATE_TONE[p.state] === "plain" && p.state === "absent" ? "warn" : STATE_TONE[p.state]}>{isMissing(p) ? (p.doc ? d.noExpiry : d.filters.missing) : p.daysLeft === null ? d.valid : timeLeft(p.daysLeft, t, locale)}</Chip></div>
      <div className="max-lg:order-4 max-lg:justify-self-end">
        {!canEdit ? null : p.owner === "company" ? <Link href="/settings" className="btn btn-plain btn-sm w-full">{d.renew}</Link> : (
          <button type="button" className={`btn btn-sm w-full ${p.state === "expired" || p.state === "absent" ? "btn-primary" : "btn-plain"}`} onClick={onEdit}>{isMissing(p) ? <PlusIcon size={15} weight="bold" /> : <ArrowsClockwiseIcon size={16} weight="bold" />}{isMissing(p) ? t.common.add : d.renew}</button>
        )}
      </div>
    </li>
  );
}

/** One column for each month, so a heavy month is seen long before it comes. */
function YearAhead({ papers, months, month, onPick }: { papers: PaperRow[]; months: string[]; month: string | null; onPick: (m: string) => void }) {
  const { t, locale } = useI18n();
  const d = t.docs;
  const cols = [
    { key: "expired", label: d.filters.expired, n: papers.filter((p) => p.state === "expired").length, color: "var(--bad-mark)" },
    ...months.map((m) => {
      const here = papers.filter((p) => p.state !== "expired" && p.expires?.startsWith(m));
      return { key: m, label: fmtPeriod(m, locale, false), n: here.length, color: here.some((p) => p.state === "soon") ? "var(--warn-mark)" : "var(--c-drivers)" };
    }),
  ];
  const top = Math.max(1, ...cols.map((c) => c.n));
  return (
    <section className="card p-6 pb-4 max-md:p-4">
      <h2 className="head text-[19px]">{d.ahead}</h2>
      <p className="mt-0.5 text-ink-2">{d.aheadText}</p>
      <div className="mt-4 -mx-2 flex gap-1 overflow-x-auto px-2 [scrollbar-width:none]">
        {cols.map((c, i) => (
          <button
            key={c.key} type="button" disabled={!c.n} aria-pressed={month === c.key} onClick={() => onPick(c.key)}
            aria-label={plural(d.inMonth, c.n, locale, { month: c.key === "expired" ? c.label : fmtPeriod(c.key, locale) })}
            className={`group flex min-w-[58px] flex-1 flex-col items-center rounded-2xl px-1 pt-2 pb-2.5 transition-colors ${i === 0 ? "me-3" : ""} ${month === c.key ? "bg-brand-soft" : "enabled:hover:bg-raised"}`}
          >
            <span className="flex h-[104px] w-full flex-col items-center justify-end gap-1">
              <span className={`num tnum text-[14px] font-[650] ${c.n ? "" : "text-ink-3"}`}>{c.n || "–"}</span>
              <span className="w-full max-w-[34px] rounded-[5px]" style={{ height: c.n ? Math.max(5, (c.n / top) * 76) : 3, background: c.n ? c.color : "var(--line-strong)" }} />
            </span>
            <span className={`mt-2 text-[13px] ${c.key === "expired" ? "font-[620] text-bad" : "text-ink-2"}`}>{locale === "en" && c.key !== "expired" ? c.label.slice(0, 3) : c.label}</span>
          </button>
        ))}
      </div>
    </section>
  );
}
