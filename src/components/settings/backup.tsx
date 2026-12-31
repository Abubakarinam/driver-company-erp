"use client";

import { backupNowAction, saveBackupPathAction } from "@/actions/settings";
import type { Backups } from "@/lib/backup";
import { fill, fmtMoment, fmtNumber } from "@/lib/format";
import { ActionForm, Submit, TextField } from "../form";
import { useI18n } from "../i18n";
import { DatabaseIcon, FilesIcon, SealCheckIcon, WarningIcon } from "../icons";
import { Section } from "../ui";

/** The daily copy: when it was made, where it is, and a second place for it. */
export function BackupCard({ b, path }: { b: Backups; path: string | null }) {
  const { t, locale } = useI18n();
  const s = t.settings;
  const w = s.copy;
  const last = b.recent[0];
  const note = (text: string) => <p className="flex items-start gap-2 rounded-2xl bg-warn-soft px-4 py-3 text-warn"><WarningIcon size={20} weight="fill" className="mt-0.5 shrink-0" />{text}</p>;
  return (
    <Section title={w.title}>
      {b.on ? (
        <div className="-mt-2 grid gap-4">
          <p className="text-ink-2">{w.text}</p>
          {b.good ? (
            <div className="flex items-center gap-4 rounded-[20px] bg-good-soft px-5 py-4">
              <SealCheckIcon size={38} weight="duotone" className="shrink-0 text-good" />
              <div className="min-w-0 leading-snug"><p className="text-[14px] text-good">{w.last}</p><p className="text-[18px] font-[660]">{fmtMoment(b.good.at, locale, true)}</p><p className="text-[14px] text-ink-2">{fill(w.size, { rows: fmtNumber(b.good.rows), files: fmtNumber(b.good.files), mb: b.good.mb })}</p></div>
            </div>
          ) : <p className="rounded-2xl bg-raised px-4 py-3">{w.never}</p>}
          {last && !last.ok ? note(fill(w.failed, { why: last.message ?? "" })) : last?.secondOk === false ? note(fill(w.secondBad, { why: last.message ?? "" })) : !path ? note(w.none) : null}
          <p className="text-[14px] text-ink-2">{w.folder}: <bdi dir="ltr" className="break-all">{b.folder}</bdi><br />{w.keep}</p>
          <ActionForm action={saveBackupPathAction} className="flex flex-wrap items-end gap-3">
            <TextField name="path" label={w.second} hint={w.secondHint} ltr defaultValue={path ?? ""} placeholder="E:\Copy" className="min-w-[240px] flex-1" />
            <Submit className="btn-plain mb-6">{t.common.save}</Submit>
          </ActionForm>
          <ActionForm action={backupNowAction}><Submit className="btn-ink"><DatabaseIcon size={19} weight="duotone" />{w.now}</Submit></ActionForm>
        </div>
      ) : <p className="-mt-2 text-ink-2">{w.off}</p>}
      <div className="mt-5 border-t border-line pt-5"><p className="mb-3 text-ink-2">{s.backupText}</p><a href="/export" className="btn btn-plain w-fit"><FilesIcon size={19} weight="duotone" />{s.backupButton}</a></div>
    </Section>
  );
}
