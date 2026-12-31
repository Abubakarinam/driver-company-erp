"use client";

import { useState, useTransition } from "react";
import { addAppAccountAction, markCheckedAction, setAppAccountAction, setDriverStatusAction } from "@/actions/drivers";
import type { DriverFile } from "@/lib/drivers/view";
import { fill, fmtDate } from "@/lib/format";
import { Choice, NoteField, SelectField, SheetForm, TextField } from "../form";
import { useI18n } from "../i18n";
import { CheckIcon, DotsThreeIcon, PencilSimpleIcon, PhoneIcon, PlusIcon, PrinterIcon, UserCircleIcon, WarningCircleIcon, WhatsappLogoIcon } from "../icons";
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

/** The driver's IDs in the delivery apps. One ID belongs to one driver, always. */
export function Apps({ driverId, apps, canEdit }: { driverId: string; apps: DriverFile["apps"]; canEdit: boolean }) {
  const { t, locale } = useI18n();
  const toast = useToast();
  const o = useOptions();
  const [busy, start] = useTransition();
  const [open, setOpen] = useState<{ on: boolean; n: number }>({ on: false, n: 0 });
  const w = t.drivers;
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
            </li>
          ))}
        </ul>
      ) : <p className="text-ink-2">{w.appsEmpty}</p>}
      <p className="mt-3 text-[13.5px] text-ink-3">{w.appNote}</p>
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
