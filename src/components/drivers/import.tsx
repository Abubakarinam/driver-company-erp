"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { addDriversAction, checkDriversAction, type ImportDone, type ImportView } from "@/actions/driver-import";
import type { CheckedRow, ImportField } from "@/lib/drivers/import";
import { fill, fmtDate, fmtPhone, plural } from "@/lib/format";
import { ActionForm, Field, SelectField, Submit } from "../form";
import { useI18n } from "../i18n";
import { CheckCircleIcon, CheckIcon, FileXlsIcon, UsersThreeIcon, WarningCircleIcon, WarningIcon } from "../icons";
import { RowHead } from "../salary/bits";
import { Chip } from "../ui";

const DATES: ImportField[] = ["iqamaEnds", "licenceEnds", "born", "joined"];
const REST: ImportField[] = ["nationality", "born", "passport", "city", "joined", "licenceEnds", "bank", "iban", "company", "note"];

/** Upload, look at the list, add everybody. The file itself is sent again at the end, so what is saved is what was in the Excel. */
export function DriverImport({ companies }: { companies: { id: string; name: string }[] }) {
  const { t, locale } = useI18n();
  const w = t.driverImport;
  const [file, setFile] = useState<File | null>(null);
  const [view, setView] = useState<ImportView | null>(null);
  const [ticked, setTicked] = useState<Set<number>>(new Set());
  const [kind, setKind] = useState("");
  const [company, setCompany] = useState(companies.length === 1 ? companies[0].id : "");
  const [done, setDone] = useState<ImportDone | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, start] = useTransition();
  const reset = () => { setView(null); setFile(null); setDone(null); setError(null); };

  if (done) return (
    <section className="card p-8 max-md:p-5">
      <span className="grid size-16 place-items-center rounded-3xl bg-good-soft text-good"><CheckCircleIcon size={36} weight="duotone" /></span>
      <h2 className="display mt-5 text-[27px]">{plural(w.done, done.drivers.length, locale)}</h2>
      <p className="mt-2 max-w-[64ch] text-ink-2">{w.doneText}</p>
      <div className="mt-6 flex flex-wrap gap-3">
        <a href="/drivers-file?kind=numbers" className="btn btn-primary btn-lg"><FileXlsIcon size={22} weight="fill" />{w.numbers}</a>
        <Link href="/drivers" className="btn btn-plain btn-lg"><UsersThreeIcon size={22} weight="duotone" />{w.toDrivers}</Link>
        {done.left ? <button type="button" className="btn btn-quiet btn-lg" onClick={reset}>{w.rest}</button> : null}
      </div>
      <ul className="mt-8 grid gap-x-10 border-t border-line sm:grid-cols-2 xl:grid-cols-3">
        {done.drivers.map((d) => <li key={d.id} className="border-b border-line"><Link href={`/drivers/${d.id}`} className="flex items-baseline justify-between gap-4 py-3 hover:underline"><span className="truncate font-[600]" dir="auto">{d.name}</span><span className="num tnum shrink-0 text-ink-2">{d.number}</span></Link></li>)}
      </ul>
    </section>
  );

  if (!view) return (
    <div className="grid gap-5 lg:grid-cols-2">
      <section className="card flex flex-col items-start p-7 max-md:p-5">
        <h2 className="head text-[21px]">1. {w.one}</h2>
        <p className="mt-2 mb-6 max-w-[56ch] text-ink-2">{w.oneText}</p>
        <a href="/drivers-file" className="btn btn-plain btn-lg mt-auto"><FileXlsIcon size={22} weight="duotone" />{w.download}</a>
      </section>
      <section className="card p-7 max-md:p-5">
        <h2 className="head text-[21px]">2. {w.two}</h2>
        <p className="mt-2 mb-6 max-w-[56ch] text-ink-2">{w.twoText}</p>
        <ActionForm
          className="grid gap-4"
          action={async (fd) => { const f = fd.get("file"); const r = await checkDriversAction(fd); if (r.ok && r.data && f instanceof File) { setFile(f); setTicked(new Set(r.data.rows.filter((x) => x.state === "good").map((x) => x.rowNo))); setView(r.data); } return r; }}
        >
          <Field label={w.file}><input type="file" name="file" accept=".xlsx" className="input !py-2.5" /></Field>
          <div><Submit className="btn-primary btn-lg">{w.check}</Submit></div>
        </ActionForm>
      </section>
    </div>
  );

  const by = (s: CheckedRow["state"]) => view.rows.filter((r) => r.state === s);
  const [good, ask, stop, here] = [by("good"), by("ask"), by("stop"), by("here")];
  const chosen = view.rows.filter((r) => ticked.has(r.rowNo));
  const needKind = chosen.some((r) => !r.v.kind);
  const needCompany = companies.length > 1 && chosen.some((r) => !r.companyId);
  const flip = (n: number) => setTicked((s) => { const x = new Set(s); if (!x.delete(n)) x.add(n); return x; });
  const save = () => start(async () => {
    const fd = new FormData();
    fd.set("file", file!); fd.set("rows", chosen.map((r) => r.rowNo).join()); fd.set("kind", kind); fd.set("companyId", company);
    setError(null);
    const r = await addDriversAction(fd);
    if (r.ok) { setDone(r.data!); window.scrollTo({ top: 0 }); } else setError(r.error);
  });
  const used = view.found.filter((x) => x.field || x.own);
  const unused = view.found.filter((x) => !x.field && !x.own);
  const list = (rows: CheckedRow[], title: string, tone: "good" | "warn" | "bad" | "plain", text?: string, tick?: boolean) => rows.length ? (
    <section>
      <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-1">
        <h2 className="head text-[20px]">{title}</h2><Chip tone={tone}>{rows.length}</Chip>
        {tick && rows.length > 3 ? <button type="button" className="link ms-auto min-h-10 text-[14.5px]" onClick={() => setTicked((s) => { const x = new Set(s); const all = rows.every((r) => x.has(r.rowNo)); rows.forEach((r) => (all ? x.delete(r.rowNo) : x.add(r.rowNo))); return x; })}>{rows.every((r) => ticked.has(r.rowNo)) ? w.none : w.all}</button> : null}
        {text ? <p className="w-full text-ink-2">{text}</p> : null}
      </div>
      <ul className="card divide-y divide-line overflow-hidden">{rows.map((r) => <Row key={r.rowNo} r={r} tick={tick ? { on: ticked.has(r.rowNo), flip: () => flip(r.rowNo) } : undefined} />)}</ul>
    </section>
  ) : null;

  return (
    <div className="grid gap-7">
      <div className="flex flex-wrap items-center gap-x-10 gap-y-3 border-y border-line-strong py-4">
        {([["good", good, "text-good"], ["ask", ask, "text-warn"], ["stop", stop, "text-bad"], ["here", here, "text-ink-2"]] as const).map(([k, rows, tone]) => <div key={k}><p className="text-[14px] text-ink-2">{w.counts[k]}</p><p className={`display num text-[27px] ${rows.length ? tone : "text-ink-3"}`}>{rows.length}</p></div>)}
        <button type="button" className="btn btn-plain ms-auto" onClick={reset}><FileXlsIcon size={20} weight="duotone" />{w.again}</button>
      </div>
      <p className="-mt-2 text-[14.5px] text-ink-2">{w.used}: {used.map((x) => x.text).join(", ")}.{unused.length ? <span className="text-ink-3"> {w.unused}: {unused.map((x) => x.text).join(", ")}.</span> : null}</p>
      {list(ask, w.counts.ask, "warn", w.askText, true)}
      {list(stop, w.counts.stop, "bad", w.stopText)}
      {list(good, w.counts.good, "good", undefined, true)}
      {list(here, w.counts.here, "plain", w.hereText)}

      {good.length + ask.length ? (
        <div className="z-30 md:sticky md:bottom-5">
          <div className="flex flex-wrap items-end justify-end gap-x-4 gap-y-3 rounded-card bg-surface p-4 shadow-float ring-1 ring-line">
            {error ? <p role="alert" className="flex min-w-[240px] flex-1 items-center gap-2 font-[600] text-bad"><WarningCircleIcon size={21} weight="fill" className="shrink-0" />{error}</p> : null}
            {needKind ? <SelectField label={w.noKind} name="kind" value={kind} onChange={(e) => setKind(e.target.value)} options={[{ value: "", label: "–" }, { value: "KAFALA", label: t.drivers.kinds.KAFALA }, { value: "FREELANCER", label: t.drivers.kinds.FREELANCER }]} /> : null}
            {needCompany ? <SelectField label={t.common.company} name="companyId" value={company} onChange={(e) => setCompany(e.target.value)} options={[{ value: "", label: "–" }, ...companies.map((c) => ({ value: c.id, label: c.name }))]} /> : null}
            <button type="button" className="btn btn-primary btn-lg" disabled={busy || !chosen.length || (needKind && !kind) || (needCompany && !company)} onClick={save}><UsersThreeIcon size={23} weight="fill" />{plural(w.add, chosen.length, locale)}</button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function Row({ r, tick }: { r: CheckedRow; tick?: { on: boolean; flip: () => void } }) {
  const { t, locale } = useI18n();
  const w = t.driverImport;
  const show = (f: ImportField) => (DATES.includes(f) ? fmtDate(r.v[f]!, locale) : r.v[f]!);
  const rest = REST.filter((f) => r.v[f]);
  const serious = r.state === "stop";
  return (
    <li className="flex">
      <RowHead n={r.rowNo} className={serious ? "!bg-bad-soft !text-bad" : r.state === "ask" ? "!bg-warn-soft !text-warn" : ""} />
      <label className={`grid min-w-0 flex-1 items-start gap-x-6 gap-y-2 px-5 py-3.5 md:grid-cols-[minmax(0,1.2fr)_150px_170px_minmax(0,1.5fr)_auto] ${tick ? "cursor-pointer hover:bg-raised" : ""} ${r.state === "here" ? "opacity-60" : ""}`}>
        <span className="min-w-0 leading-snug"><span className="block truncate font-[640]" dir="auto">{r.v.name ?? "–"}</span>{r.v.nameAr ? <span className="block truncate text-[13.5px] text-ink-2" dir="rtl">{r.v.nameAr}</span> : null}{r.v.kind ? <span className="text-[13.5px] text-ink-2">{t.drivers.kinds[r.v.kind as "KAFALA"]}</span> : null}</span>
        <span className="num tnum text-[14.5px]" dir="ltr">{r.v.phone ? fmtPhone(r.v.phone) : <span className="text-ink-3">–</span>}</span>
        <span className="text-[14.5px] leading-snug"><span className="num tnum block">{r.v.iqama ?? <span className="text-ink-3">–</span>}</span>{r.v.iqamaEnds ? <span className="block text-[13px] text-ink-2">{w.fields.iqamaEnds} {show("iqamaEnds")}</span> : null}</span>
        <span className="min-w-0 text-[13.5px] leading-relaxed text-ink-2">
          {r.points.map((p, i) => <span key={i} className={`flex items-start gap-1.5 font-[600] ${p.code === "NO_KIND" || p.code === "COURIER_SHARED" || p.code === "HERE" ? "text-ink-2" : serious ? "text-bad" : "text-warn"}`} dir="auto"><WarningIcon size={16} weight="fill" className="mt-[3px] shrink-0" />{fill(w.points[p.code], { a: p.a ?? "", f: p.field ? w.fields[p.field] : "" })}</span>)}
          {r.v.courier ? <span className="block"><span className="num tnum" dir="ltr">{r.v.courier}</span>{r.app ? ` · ${r.app}` : ""}</span> : null}
          {rest.map((f) => <span key={f} className="me-3 inline-block"><span className="text-ink-3">{w.fields[f]}</span> <bdi>{show(f)}</bdi></span>)}
        </span>
        {tick ? <><input type="checkbox" checked={tick.on} onChange={tick.flip} className="peer sr-only" /><span aria-hidden className={`grid size-7 place-items-center rounded-lg peer-focus-visible:outline-2 ${tick.on ? "bg-brand text-white" : "bg-surface shadow-[inset_0_0_0_2px_var(--line-strong)]"}`}>{tick.on ? <CheckIcon size={17} weight="bold" /> : null}</span></> : <span />}
      </label>
    </li>
  );
}
