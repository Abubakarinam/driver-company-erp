"use client";

import { useEffect, useRef, useState } from "react";
import { addDocumentAction, addManyDocumentsAction, renewCarPaperAction, updateDocumentAction } from "@/actions/docs";
import { fill, fmtHijri, plural } from "@/lib/format";
import { classifyDocumentFile } from "@/lib/importers/classify";
import { paperName } from "@/lib/paper-words";
import type { CarPaperKey } from "@/lib/papers";
import { Check, NoteField, SelectField, SheetForm, TextField } from "../form";
import { useI18n } from "../i18n";
import { FilePdfIcon, UploadSimpleIcon } from "../icons";
import { FileField, setFiles, shrink, usePreviews } from "../photos";
import { Picker } from "../picker";
import { driverItem } from "./items";
import { useOptions } from "./options";

export const DOC_KEYS = [
  "IQAMA", "PRIVATE_LICENSE", "LIGHT_TRANSPORT_LICENSE", "LICENSE_UNCLASSIFIED", "TGA_DRIVER_CARD", "PASSPORT", "WORK_CONTRACT", "MEDICAL", "INSURANCE", "PHOTO", "OTHER",
] as const;
export type DocKey = (typeof DOC_KEYS)[number];

export interface DocValues {
  id: string; type: DocKey; number: string | null; issueDate: string; expiryDate: string; notes: string | null; verified: boolean; fileId: string | null; backFileId: string | null;
}

/** Adding, renewing or changing one paper: front and back, the number and the dates. */
export function DocumentSheet({ open, onClose, driverId, type: preset, doc, renew }: { open: boolean; onClose: () => void; driverId?: string; type?: DocKey; doc?: DocValues; renew?: boolean }) {
  const { t, locale } = useI18n();
  const o = useOptions();
  const d = t.docs;
  const [type, setType] = useState<DocKey>(doc?.type ?? preset ?? "IQAMA");
  const [driver, setDriver] = useState(driverId ?? "");
  const [expiry, setExpiry] = useState(doc && !renew ? doc.expiryDate : "");
  const editing = Boolean(doc && !renew);
  const label = t.labels.doc[type];
  const name = locale === "en" ? label[0].toLowerCase() + label.slice(1) : label;
  const simple = type === "PHOTO";

  return (
    <SheetForm
      open={open} onClose={onClose} action={editing ? updateDocumentAction : addDocumentAction}
      title={renew ? fill(d.renewTitle, { name }) : editing ? fill(d.editTitle, { name }) : preset ? fill(d.addSlot, { name }) : d.addTitle}
      sub={renew ? d.renewSub : editing ? undefined : d.addSub} submit={t.common.save}
    >
      {editing ? <input type="hidden" name="id" value={doc!.id} /> : null}
      {driverId || editing ? <input type="hidden" name="driverId" value={driverId ?? ""} /> : (
        <Picker name="driverId" label={d.whichDriver} placeholder={t.cash.form.searchDriver} value={driver} onChange={setDriver} items={o ? o.drivers.map((x) => ({ ...driverItem(x, locale, t), end: undefined })) : null} />
      )}
      <SelectField label={d.type} name="type" value={type} onChange={(e) => setType(e.target.value as DocKey)} options={DOC_KEYS.map((k) => ({ value: k, label: t.labels.doc[k] }))} />
      <div className={simple ? "" : "grid grid-cols-2 gap-3"}>
        <FileField name="front" label={simple ? t.drivers.photo : d.front} text={d.chooseFront} currentId={editing ? doc!.fileId : null} className={simple ? "mx-auto aspect-[4/5] w-52" : "aspect-[1.586]"} />
        {simple ? null : <FileField name="back" label={d.backSide} text={d.chooseBack} currentId={editing ? doc!.backFileId : null} />}
      </div>
      {simple ? null : (
        <>
          <TextField label={d.number} name="number" defaultValue={doc?.number ?? ""} inputMode={type === "IQAMA" ? "numeric" : undefined} ltr autoComplete="off" />
          <div className="grid grid-cols-2 gap-3">
            <TextField label={d.issued} name="issueDate" type="date" defaultValue={renew ? "" : doc?.issueDate} optional />
            <TextField label={d.expires} name="expiryDate" type="date" value={expiry} onChange={(e) => setExpiry(e.target.value)} hint={/^\d{4}-\d{2}-\d{2}$/.test(expiry) ? fmtHijri(expiry, locale) : undefined} />
          </div>
          <NoteField label={t.common.note} name="notes" defaultValue={doc?.notes ?? ""} />
          <Check name="verified" label={d.verified} defaultChecked={editing ? doc!.verified : false} />
        </>
      )}
    </SheetForm>
  );
}

/** Many files at once: each gets a type from its file name, which can be corrected before saving. */
export function ManyDocumentsSheet({ open, onClose, driverId, files: first }: { open: boolean; onClose: () => void; driverId: string; files?: File[] }) {
  const { t, locale } = useI18n();
  const [files, setList] = useState<{ file: File; type: DocKey }[]>([]);
  const [plain, setPlain] = useState<File[]>([]);
  const pick = useRef<HTMLInputElement>(null);
  const real = useRef<HTMLInputElement>(null);
  const urls = usePreviews(plain);

  const add = async (list: File[]) => {
    const ok = list.filter((f) => /^image\/(jpeg|png|webp)$|^application\/pdf$/.test(f.type));
    const next = await Promise.all(ok.map(async (f) => ({ file: await shrink(f), type: classifyDocumentFile(f.name) as DocKey })));
    setList((l) => [...l, ...next].slice(0, 20));
  };
  const started = useRef(false);
  useEffect(() => {
    if (!started.current && first?.length) void add(first);
    started.current = true;
  }, [first]);
  useEffect(() => {
    setPlain(files.map((f) => f.file));
    setFiles(real.current, files.map((f) => f.file));
  }, [files]);

  return (
    <SheetForm open={open} onClose={onClose} title={t.docs.many} sub={t.docs.manySub} action={addManyDocumentsAction} submit={plural(t.docs.manySubmit, files.length, locale)}>
      <input type="hidden" name="driverId" value={driverId} />
      <input ref={real} type="file" name="files" multiple hidden tabIndex={-1} />
      <input ref={pick} type="file" multiple hidden tabIndex={-1} accept="image/jpeg,image/png,image/webp,application/pdf" onChange={(e) => { void add([...(e.target.files ?? [])]); e.target.value = ""; }} />
      <button
        type="button"
        onClick={() => pick.current?.click()}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => { e.preventDefault(); void add([...e.dataTransfer.files]); }}
        className="grid min-h-[116px] place-items-center content-center gap-1.5 rounded-[20px] border-2 border-dashed border-line-strong px-4 text-center hover:border-brand-text hover:bg-raised"
      >
        <UploadSimpleIcon size={30} weight="duotone" className="text-brand-text" />
        <span className="font-[590]">{t.docs.manyDrop}</span>
      </button>
      {files.map((x, i) => (
        <div key={`${x.file.name}-${i}`} className="row rounded-2xl bg-raised p-2.5">
          <span className="grid h-14 w-[88px] shrink-0 place-items-center overflow-hidden rounded-xl bg-sunken">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {urls[i] ? <img src={urls[i]} alt="" className="size-full object-cover" /> : <FilePdfIcon size={28} weight="duotone" className="text-bad" />}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[13px] text-ink-2" dir="ltr">{x.file.name}</span>
            <select
              name="types" aria-label={t.docs.type} value={x.type}
              onChange={(e) => setList((l) => l.map((y, k) => (k === i ? { ...y, type: e.target.value as DocKey } : y)))}
              className="input mt-1 !min-h-10 bg-surface"
            >
              {DOC_KEYS.map((k) => <option key={k} value={k}>{t.labels.doc[k]}</option>)}
            </select>
          </span>
        </div>
      ))}
    </SheetForm>
  );
}

export function CarPaperSheet({ open, onClose, vehicleId, plate, paper }: { open: boolean; onClose: () => void; vehicleId: string; plate: string; paper: CarPaperKey }) {
  const { t } = useI18n();
  const name = paperName(paper, t);
  return (
    <SheetForm open={open} onClose={onClose} box title={fill(t.docs.renewTitle, { name })} sub={plate} action={renewCarPaperAction} submit={t.common.save}>
      <input type="hidden" name="vehicleId" value={vehicleId} />
      <input type="hidden" name="paper" value={paper} />
      <TextField label={t.docs.expires} name="expiryDate" type="date" />
      {paper === "registration" || paper === "insurance" ? <TextField label={t.docs.number} name="number" ltr optional /> : null}
    </SheetForm>
  );
}
