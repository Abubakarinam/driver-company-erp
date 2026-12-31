"use client";

import { useMemo, useState, useTransition } from "react";
import { allNewDriversAction, newDriverFromRowAction, rowDriverAction, skipRowAction } from "@/actions/salary";
import type { SheetFile, SheetRowView } from "@/lib/salary/view";
import { fill, norm, plural } from "@/lib/format";
import { Check, Choice, SheetForm, TextField } from "../form";
import { useI18n } from "../i18n";
import { CheckIcon, DotsThreeIcon, FileXlsIcon, HashIcon, MagnifyingGlassIcon, ProhibitIcon, UserPlusIcon, UsersThreeIcon } from "../icons";
import { Menu, MenuItem } from "../menu";
import { Picker } from "../picker";
import { driverItem } from "../quick/items";
import { useOptions } from "../quick/options";
import { Money } from "../riyal";
import { useToast } from "../toast";
import { RowHead, Who } from "./bits";
import { Cells } from "./cells";

/** Step 1. Every row gets its person. Names are only suggestions; a person says yes. */
export function WhoStep({ s, canEdit }: { s: SheetFile; canEdit: boolean }) {
  const { t, locale } = useI18n();
  const w = t.salary;
  const toast = useToast();
  const [busy, start] = useTransition();
  const [pick, setPick] = useState<{ r: SheetRowView; on: boolean } | null>(null);
  const [fresh, setFresh] = useState<{ r: SheetRowView; on: boolean } | null>(null);
  const [all, setAll] = useState(false);
  const open = s.rows.filter((r) => !r.driver && !r.skip);
  const done = s.rows.filter((r) => r.driver || r.skip);
  const sure = open.filter((r) => r.sure);
  // Rows that look like nobody in the system. Rows with a likely driver or a mistyped number are never added as new people in one press.
  const strangers = open.filter((r) => r.name && !r.guesses.length && !r.numberText);
  const people = new Set(strangers.map((r) => norm(r.name!).split(/\s+/).filter(Boolean).sort().join(" "))).size;
  const many = canEdit ? (sure.length > 1 ? "sure" : strangers.length > 3 ? "new" : null) : null;
  const [byHand, setByHand] = useState(false);
  const shown = !many || byHand ? open : open.filter((r) => !(many === "sure" ? sure : strangers).includes(r) && !(many === "sure" && strangers.includes(r)));
  const byNumber = done.every((r) => r.skip || r.how === "NUMBER");
  const go = (f: () => Promise<{ ok: boolean; message?: string; error?: string }>) => start(async () => { const r = await f(); if (!r.ok) toast(r.error ?? "", true); });
  const set = (rowId: string, driverId: string | null) => go(() => rowDriverAction([{ rowId, driverId }]));

  return (
    <div className="grid gap-6">
      {open.length ? (
        <section>
          {many ? (
            <div className="mb-5 rounded-card bg-brand-soft p-7 max-md:p-5">
              <h3 className="head text-[21px]">{plural(many === "sure" ? w.sureTitle : w.newOnesTitle, many === "sure" ? sure.length : people, locale)}</h3>
              <p className="mt-1.5 max-w-[68ch] text-ink-2">{many === "sure" ? w.sureText : w.newOnesText}</p>
              <div className="mt-5 flex flex-wrap items-center gap-3">
                {many === "sure"
                  ? <button type="button" disabled={busy} className="btn btn-primary btn-lg" onClick={() => go(() => rowDriverAction(sure.map((r) => ({ rowId: r.id, driverId: r.guesses[0].id }))))}><CheckIcon size={20} weight="bold" />{plural(w.allSure, sure.length, locale)}</button>
                  : <button type="button" className="btn btn-primary btn-lg" onClick={() => setAll(true)}><UsersThreeIcon size={23} weight="fill" />{plural(w.allNew, people, locale)}</button>}
                <button type="button" aria-expanded={byHand} className="btn btn-quiet" onClick={() => setByHand((v) => !v)}>{byHand ? w.hideRows : w.byHand}</button>
              </div>
            </div>
          ) : null}
          {shown.length ? <ul className="card divide-y divide-line overflow-hidden">
            {shown.map((r) => (
              <li key={r.id} className="flex">
                <RowHead n={r.rowNo} />
                <div className="grid min-w-0 flex-1 items-center gap-x-6 gap-y-3 px-5 py-4 lg:grid-cols-[minmax(0,1fr)_110px_minmax(0,2.2fr)]">
                  <div className="min-w-0 leading-snug">
                    <p className="font-[640]" dir="auto">{r.name ?? "–"}</p>
                    <p className="text-[13.5px] text-ink-2">{[r.name2 ? fill(w.worksOn, { name: r.name2 }) : null].filter(Boolean).join(" · ")} {r.courierId ? <span className="num tnum text-ink-3">{r.courierId}</span> : null}</p>
                    {r.numberText ? <p className="text-[13.5px] text-bad"><HashIcon size={14} className="inline" /> <span className="num">{r.numberText}</span></p> : null}
                  </div>
                  {r.net !== null ? <Money value={r.net} className="font-[640]" /> : <span className="text-ink-3">–</span>}
                  {canEdit ? (
                    <div className="flex flex-wrap items-center gap-2 xl:flex-nowrap xl:whitespace-nowrap">
                      {r.guesses.map((g, i) => (
                        <button key={g.id} type="button" disabled={busy} onClick={() => set(r.id, g.id)} className={`flex min-h-12 items-center gap-3 rounded-2xl py-1.5 ps-1.5 pe-4 text-start transition-shadow ${i === 0 && r.sure ? "bg-brand-soft shadow-[inset_0_0_0_2px_var(--brand-text)]" : "bg-raised shadow-[inset_0_0_0_1px_var(--line)] hover:shadow-[inset_0_0_0_1px_var(--line-strong)]"}`}>
                          <Who p={g} locale={locale} size={36} />{i === 0 && r.sure ? <CheckIcon size={17} weight="bold" className="text-brand-text" /> : null}
                        </button>
                      ))}
                      <button type="button" className="btn btn-plain btn-sm" onClick={() => setPick({ r, on: true })}><MagnifyingGlassIcon size={17} weight="bold" />{r.guesses.length ? w.other : w.choose}</button>
                      <button type="button" className="btn btn-plain btn-sm" onClick={() => setFresh({ r, on: true })}><UserPlusIcon size={18} weight="duotone" />{w.newDriver}</button>
                      <Menu label={w.more} className="btn btn-quiet btn-icon btn-sm" button={<DotsThreeIcon size={22} weight="bold" />}><MenuItem icon={ProhibitIcon} onClick={() => go(() => skipRowAction(r.id, true))}>{w.skip}</MenuItem></Menu>
                    </div>
                  ) : null}
                  <Cells cells={r.cells} className="lg:col-span-3" />
                </div>
              </li>
            ))}
          </ul> : null}
        </section>
      ) : (
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3 rounded-card bg-good-soft px-6 py-5">
          <div className="min-w-[260px] flex-1"><p className="flex items-center gap-2.5 font-[640] text-good"><CheckIcon size={20} weight="bold" />{w.whoDone}</p>{byNumber ? null : <p className="mt-1 max-w-[70ch] text-ink-2">{w.whoKeep}</p>}</div>
          {byNumber ? null : <a href={`/salary-file?kind=numbers&id=${s.id}`} className="btn btn-plain"><FileXlsIcon size={20} weight="duotone" />{w.withNumbers}</a>}
        </div>
      )}

      {done.length ? (
        <ul className="card divide-y divide-line overflow-hidden">
          {done.map((r) => (
            <li key={r.id} className={`flex ${r.skip ? "opacity-55" : ""}`}>
              <RowHead n={r.rowNo} />
              <div className="grid min-w-0 flex-1 grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)_110px_auto] items-center gap-x-5 gap-y-1 px-5 py-2.5 max-md:grid-cols-[minmax(0,1fr)_auto]">
                <span className="min-w-0 truncate text-ink-2" dir="auto">{r.name ?? "–"}</span>
                {r.driver ? <Who p={r.driver} locale={locale} size={36} sub={r.how === "NUMBER" ? w.byNumber : fill(w.byPerson, { name: r.by ?? "" })} /> : <span className="text-[14px]">{fill(w.skipped, { name: r.by ?? "" })}</span>}
                {r.net !== null ? <Money value={r.net} className="font-[600]" /> : <span>–</span>}
                {canEdit ? <button type="button" disabled={busy} className="btn btn-quiet btn-sm" onClick={() => (r.skip ? go(() => skipRowAction(r.id, false)) : setPick({ r, on: true }))}>{r.skip ? w.unskip : w.change}</button> : <span />}
              </div>
            </li>
          ))}
        </ul>
      ) : null}

      {pick ? <Choose key={`p${pick.r.id}`} r={pick.r} open={pick.on} onClose={() => setPick({ ...pick, on: false })} /> : null}
      {fresh ? <Fresh key={`f${fresh.r.id}`} r={fresh.r} open={fresh.on} onClose={() => setFresh({ ...fresh, on: false })} /> : null}
      <SheetForm box open={all} onClose={() => setAll(false)} title={w.allNewTitle} sub={w.allNewText} action={allNewDriversAction} submit={plural(w.allNew, people, locale)}><input type="hidden" name="id" value={s.id} /><input type="hidden" name="rows" value={strangers.map((r) => r.id).join()} /></SheetForm>
    </div>
  );
}

function Choose({ r, open, onClose }: { r: SheetRowView; open: boolean; onClose: () => void }) {
  const { t, locale } = useI18n();
  const w = t.salary;
  const o = useOptions();
  const [who, setWho] = useState(r.driver?.id ?? "");
  const items = useMemo(() => (o ? o.drivers.map((d) => driverItem(d, locale, t)) : null), [o, locale, t]);
  return (
    <SheetForm open={open} onClose={onClose} title={fill(w.chooseTitle, { name: r.name ?? fill(w.row, { n: r.rowNo }) })} sub={r.name2 ? fill(w.worksOn, { name: r.name2 }) : undefined} action={async () => rowDriverAction([{ rowId: r.id, driverId: who || null }])} submit={t.common.save}>
      <Picker name="driver" label={w.choose} placeholder={t.cash.form.searchDriver} items={items} value={who} onChange={setWho} autoFocus />
      <Cells cells={r.cells} open />
    </SheetForm>
  );
}

function Fresh({ r, open, onClose }: { r: SheetRowView; open: boolean; onClose: () => void }) {
  const { t } = useI18n();
  const w = t.salary;
  const [kind, setKind] = useState<"KAFALA" | "FREELANCER">(r.name2 || !r.courierId ? "FREELANCER" : "KAFALA");
  return (
    <SheetForm open={open} onClose={onClose} title={w.newTitle} sub={w.newSub} action={newDriverFromRowAction} submit={w.newSubmit}>
      <input type="hidden" name="rowId" value={r.id} />
      <TextField label={t.drivers.fields.fullNameEn} name="name" defaultValue={r.name ?? ""} autoComplete="off" />
      <Choice name="kind" label={t.drivers.fields.kind} value={kind} onChange={setKind} options={(["KAFALA", "FREELANCER"] as const).map((k) => ({ value: k, label: t.drivers.kinds[k], hint: t.drivers.kindHints[k] }))} />
      <TextField label={t.drivers.fields.phone} name="phone" type="tel" placeholder="05X XXX XXXX" ltr optional />
      <Check name="anyway" label={w.phoneAnyway} />
    </SheetForm>
  );
}
