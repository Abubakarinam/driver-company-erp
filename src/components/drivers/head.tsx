"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { endUseAction, useAccountAction } from "@/actions/costs";
import { addAppAccountAction, markCheckedAction, setAppAccountAction, setDriverStatusAction } from "@/actions/drivers";
import type { DriverFile } from "@/lib/drivers/view";
import { dayInRiyadh } from "@/lib/dates";
import { fill, fmtDate } from "@/lib/format";
import { Picker } from "../picker";
import { driverItem } from "../quick/items";
import { Choice, NoteField, SelectField, SheetForm, TextField } from "../form";
import { useI18n } from "../i18n";
import { ArrowsLeftRightIcon, CheckIcon, DoorOpenIcon, DotsThreeIcon, PencilSimpleIcon, PhoneIcon, PlusIcon, PrinterIcon, UserCircleIcon, WarningCircleIcon, WhatsappLogoIcon } from "../icons";
import { Menu, MenuItem } from "../menu";
import { DriverSheet } from "../quick/driver-sheet";
import { useOptions } from "../quick/options";
import { useToast } from "../toast";
import { Chip } from "../ui";

const STATUSES = ["ONBOARDING", "ACTIVE", "ON_LEAVE", "ABROAD", "SUSPENDED", "EXITED"] as const;

/** Reaching the driver and changing the file. */
export function DriverButtons({ d, canEdit }: { d: DriverFile; canEdit: boolean }) {
  const { t } = useI18n();
  const [edit, setEdit] = useState<{ on: boolean; n: number }>({ on: false, n: 0 });
  const [status, setStatus] = useState<{ on: boolean; n: number }>({ on: false, n: 0 });
  const [pick, setPick] = useState<(typeof STATUSES)[number]>(d.status);
  const w = t.drivers;
  const chat = (d.values.whatsapp ?? d.values.phone)?.replace(/\D/g, "");
  return (
    <div className="flex flex-wrap items-center gap-2.5">
      {chat ? <a className="btn btn-ink" href={`https://wa.me/${chat}`} target="_blank" rel="noreferrer"><WhatsappLogoIcon size={21} weight="fill" />{w.whatsapp}</a> : null}
      {d.values.phone ? <a className="btn btn-plain" href={`tel:${d.values.phone}`}><PhoneIcon size={20} weight="duotone" />{w.call}</a> : null}
      {canEdit ? <button type="button" className="btn btn-plain" onClick={() => setEdit((x) => ({ on: true, n: x.n + 1 }))}><PencilSimpleIcon size={20} weight="duotone" />{t.common.edit}</button> : null}
      <Menu label={t.common.more} className="btn btn-plain btn-icon" button={<DotsThreeIcon size={24} weight="bold" />} start>
        <MenuItem icon={PrinterIcon} href={`/print/driver/${d.id}`} newTab>{w.printFile}</MenuItem>
        {canEdit ? <MenuItem icon={DoorOpenIcon} href={`/drivers/${d.id}?tab=work`}>{w.moveNone}</MenuItem> : null}
        {canEdit ? <MenuItem icon={UserCircleIcon} onClick={() => { setPick(d.status); setStatus((x) => ({ on: true, n: x.n + 1 })); }}>{w.changeStatus}</MenuItem> : null}
      </Menu>
      {edit.n ? <DriverSheet key={`e${edit.n}`} open={edit.on} onClose={() => setEdit((x) => ({ ...x, on: false }))} driver={d.values} /> : null}
      {status.n ? (
        <SheetForm key={`s${status.n}`} open={status.on} onClose={() => setStatus((x) => ({ ...x, on: false }))} title={w.changeStatus} sub={w.changeStatusSub} action={setDriverStatusAction} submit={t.common.save}>
          <input type="hidden" name="driverId" value={d.id} />
          <Choice name="status" columns={2} value={pick} onChange={setPick} options={STATUSES.map((s) => ({ value: s, label: t.labels.status[s] }))} />
          <NoteField label={w.statusNote} name="note" />
        </SheetForm>
      ) : null}
    </div>
  );
}

/** Shown while something in the file was not clear when it was brought in. */
export function ReviewNote({ id, reason, canEdit }: { id: string; reason: string | null; canEdit: boolean }) {
  const { t } = useI18n();
  const toast = useToast();
  const [busy, start] = useTransition();
  return (
    <div className="mb-5 flex flex-wrap items-center gap-4 rounded-card bg-warn-soft px-5 py-4 text-warn">
      <WarningCircleIcon size={26} weight="fill" className="shrink-0" />
      <p className="min-w-[200px] flex-1 font-[620]">{t.drivers.toCheck}{reason ? <span className="block font-normal text-ink" dir="auto">{reason}</span> : null}</p>
      {canEdit ? <button type="button" disabled={busy} className="btn btn-ink" onClick={() => start(async () => { const r = await markCheckedAction(id); toast(r.ok ? (r.message ?? "") : r.error, !r.ok); })}><CheckIcon size={18} weight="bold" />{t.drivers.checkDone}</button> : null}
    </div>
  );
}

/** The driver's courier IDs, who really works on them, and the IDs of others this driver works on. */
export function Apps({ driverId, apps, worksOn, canEdit }: { driverId: string; apps: DriverFile["apps"]; worksOn: DriverFile["worksOn"]; canEdit: boolean }) {
  const { t, locale } = useI18n();
  const toast = useToast();
  const o = useOptions();
  const [busy, start] = useTransition();
  const [open, setOpen] = useState<{ on: boolean; n: number }>({ on: false, n: 0 });
  const [use, setUse] = useState<{ a: DriverFile["apps"][number]; on: boolean } | null>(null);
  const [user, setUser] = useState("");
  const w = t.drivers;
  const now = worksOn.filter((x) => !x.until);
  const stopUse = (id: string) => start(async () => { const r = await endUseAction(id); toast(r.ok ? (r.message ?? "") : r.error, !r.ok); });
  const turn = (id: string, active: boolean) => start(async () => {
    const fd = new FormData();
    fd.set("id", id);
    if (active) fd.set("active", "1");
    const r = await setAppAccountAction(fd);
    toast(r.ok ? (r.message ?? "") : r.error, !r.ok);
  });
  return (
    <section className="card p-6 max-md:p-5">
      <div className="mb-3 flex min-h-9 items-center justify-between gap-3">
        <h2 className="head text-[19px]">{w.apps}</h2>
        {canEdit ? <button type="button" className="btn btn-plain btn-sm" onClick={() => setOpen((x) => ({ on: true, n: x.n + 1 }))}><PlusIcon size={16} weight="bold" />{t.common.add}</button> : null}
      </div>
      {apps.length ? (
        <ul className="divide-y divide-line">
          {apps.map((a) => (
            <li key={a.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-3">
              <span className="min-w-[150px] flex-1"><span className="block font-[610]">{a.app}</span><span className="text-[14px] text-ink-2"><span className="num tnum">{a.externalId}</span>{a.city ? ` · ${a.city}` : ""}{a.since ? ` · ${w.appSince} ${fmtDate(a.since, locale)}` : ""}</span></span>
              <Chip tone={a.status === "ACTIVE" ? "good" : "plain"}>{w.appStates[a.status]}</Chip>
              {canEdit && a.status !== "CLOSED" ? <button type="button" disabled={busy} className="btn btn-quiet btn-sm" onClick={() => turn(a.id, a.status !== "ACTIVE")}>{a.status === "ACTIVE" ? w.appStop : w.appStart}</button> : null}
              {canEdit && a.status === "ACTIVE" ? <button type="button" className="btn btn-quiet btn-sm" onClick={() => { setUser(""); setUse({ a, on: true }); }}>{w.appUse}</button> : null}
              {a.users.map((u) => <span key={u.id} className="flex basis-full items-center gap-2 text-[14.5px]"><ArrowsLeftRightIcon size={17} className="shrink-0 text-ink-3" /><Link href={`/drivers/${u.driverId}`} className="hover:underline">{fill(w.appUsedBy, { name: u.name, date: fmtDate(u.since, locale) })}</Link>{canEdit ? <button type="button" disabled={busy} className="link text-[14px]" onClick={() => stopUse(u.id)}>{w.appUseEnd}</button> : null}</span>)}
            </li>
          ))}
        </ul>
      ) : now.length ? null : <p className="text-ink-2">{w.appsEmpty}</p>}
      {now.map((u) => <p key={u.id} className="flex flex-wrap items-center gap-x-3 border-t border-line py-3 first:border-t-0"><span className="min-w-[150px] flex-1"><span className="block font-[610]">{u.app}</span><Link href={`/drivers/${u.ownerId}`} className="text-[14px] text-ink-2 hover:underline"><span className="num tnum">{u.externalId}</span> · {fill(w.appUsed, { name: u.owner, date: fmtDate(u.since, locale) })}</Link></span>{canEdit ? <button type="button" disabled={busy} className="btn btn-quiet btn-sm" onClick={() => stopUse(u.id)}>{w.appUseEnd}</button> : null}</p>)}
      <p className="mt-3 text-[13.5px] text-ink-3">{w.appNote}</p>
      {use ? (
        <SheetForm key={use.a.id} open={use.on} onClose={() => setUse({ ...use, on: false })} title={fill(w.appUseTitle, { id: use.a.externalId })} sub={w.appNote} action={useAccountAction} submit={w.appUseSubmit}>
          <input type="hidden" name="accountId" value={use.a.id} />
          <Picker name="driverId" label={t.cash.form.driver} placeholder={t.cash.form.searchDriver} items={o ? o.drivers.filter((x) => x.id !== driverId).map((x) => driverItem(x, locale, t)) : null} value={user} onChange={setUser} />
          <TextField label={w.appSince} name="date" type="date" defaultValue={dayInRiyadh()} />
          <NoteField label={w.statusNote} name="note" />
        </SheetForm>
      ) : null}
      {open.n ? (
        <SheetForm key={open.n} open={open.on} onClose={() => setOpen((x) => ({ ...x, on: false }))} title={w.appAdd} sub={w.appNote} action={addAppAccountAction} submit={t.common.save}>
          <input type="hidden" name="driverId" value={driverId} />
          <SelectField label={w.appPlatform} name="platformId" options={(o?.platforms ?? []).map((p) => ({ value: p.id, label: p.name }))} />
          <TextField label={w.appId} name="externalId" inputMode="numeric" ltr autoComplete="off" />
          <div className="grid grid-cols-2 gap-3">
            <TextField label={w.appCity} name="city" optional />
            <TextField label={w.appSince} name="startDate" type="date" optional />
          </div>
        </SheetForm>
      ) : null}
    </section>
  );
}

export const spokenAge = (n: number | null, words: string) => (n === null ? null : fill(words, { n }));
