"use client";

import { useState, useTransition } from "react";
import { removeDocumentAction, verifyDocumentAction } from "@/actions/docs";
import type { DriverFile, Paper } from "@/lib/drivers/view";
import { fill, fmtDate, fmtHijri, plural } from "@/lib/format";
import { Copy } from "../copy";
import { useI18n } from "../i18n";
import {
  ArrowsClockwiseIcon, BriefcaseIcon, DotsThreeIcon, EyeIcon, FilePdfIcon, FilesIcon, FirstAidIcon, IdentificationCardIcon, NotebookIcon, PencilSimpleIcon, PlusIcon, SealCheckIcon, SteeringWheelIcon,
  TrashIcon, UploadSimpleIcon, UserCircleIcon, type Icon,
} from "../icons";
import { Menu, MenuItem, MenuLine } from "../menu";
import { DocumentSheet, ManyDocumentsSheet, type DocKey, type DocValues } from "../quick/doc-sheets";
import { useToast } from "../toast";
import { stateColor, STATE_TONE, toneClass } from "../ui";
import { useViewer, type ViewItem } from "../viewer";

const SLOT_ICON: Record<string, Icon> = { IQAMA: IdentificationCardIcon, LICENCE: SteeringWheelIcon, TGA_DRIVER_CARD: UserCircleIcon, PASSPORT: NotebookIcon, WORK_CONTRACT: BriefcaseIcon, MEDICAL: FirstAidIcon };

const values = (p: Paper): DocValues => ({
  id: p.id, type: p.type as DocKey, number: p.number, issueDate: p.issued ?? "", expiryDate: p.expires ?? "", notes: p.notes, verified: p.verified, fileId: p.front?.id ?? null, backFileId: p.back?.id ?? null,
});

type Open = { kind: "add"; type?: DocKey } | { kind: "edit" | "renew"; paper: Paper } | { kind: "many"; files?: File[] };

/** The driver's papers as a wallet of cards. What is missing keeps its place, so it is seen at once. */
export function Wallet({ driverId, name, slots, others, older, canEdit }: {
  driverId: string; name: string; slots: DriverFile["slots"]; others: Paper[]; older: Paper[]; canEdit: boolean;
}) {
  const { t, locale } = useI18n();
  const viewer = useViewer();
  const [open, setOpen] = useState<{ o: Open; on: boolean; n: number } | null>(null);
  const [over, setOver] = useState(false);
  const show = (o: Open) => setOpen((x) => ({ o, on: true, n: (x?.n ?? 0) + 1 }));
  const close = () => setOpen((x) => (x ? { ...x, on: false } : x));
  const d = t.docs;
  const o = open?.o;

  return (
    <section
      aria-label={d.wallet}
      onDragOver={(e) => { if (canEdit && e.dataTransfer.types.includes("Files")) { e.preventDefault(); setOver(true); } }}
      onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setOver(false); }}
      onDrop={(e) => { if (!canEdit) return; e.preventDefault(); setOver(false); if (e.dataTransfer.files.length) show({ kind: "many", files: [...e.dataTransfer.files] }); }}
      className={`rounded-lg transition-shadow ${over ? "shadow-[0_0_0_3px_var(--brand-text)]" : ""}`}
    >
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 className="head text-xl">{d.wallet}</h2>
        {canEdit ? (
          <div className="flex flex-wrap gap-2.5">
            <button type="button" className="btn btn-plain" onClick={() => show({ kind: "many" })}><UploadSimpleIcon size={18} />{d.many}</button>
            <button type="button" className="btn btn-ink" onClick={() => show({ kind: "add" })}><PlusIcon size={18} weight="bold" />{d.addTitle}</button>
          </div>
        ) : null}
      </div>
      <div className="grid grid-cols-[repeat(auto-fill,minmax(244px,1fr))] gap-4 empty:hidden">
        {slots.map((s) => (s.paper ? <PaperCard key={s.paper.id} p={s.paper} name={name} canEdit={canEdit} onOpen={show} /> : null))}
        {others.map((p) => <PaperCard key={p.id} p={p} name={name} canEdit={canEdit} onOpen={show} />)}
      </div>
      {slots.some((s) => !s.paper) ? <h3 className="mt-6 mb-2 text-sm text-ink-2 first:mt-0">{d.filters.missing}</h3> : null}
      <div className="card grid divide-y divide-line overflow-hidden empty:hidden">
        {slots.filter((s) => !s.paper).map((s) => {
          const label = d.slots[s.key as keyof typeof d.slots];
          const I = SLOT_ICON[s.key] ?? FilesIcon;
          return (
            <button
              key={s.key} type="button" disabled={!canEdit} onClick={() => show({ kind: "add", type: s.type as DocKey })}
              className={`flex min-h-12 items-center gap-3 px-4 text-start ${canEdit ? "hover:bg-raised" : ""}`}
            >
              <I size={18} className="shrink-0 text-ink-2" />
              <span className="min-w-0 flex-1 font-medium">{label}</span>
              <span className={`text-sm ${s.required ? "text-warn" : "text-ink-3"}`}>{s.required ? d.required : t.common.optional}</span>
              {canEdit ? <span className="flex items-center gap-1.5 text-sm font-medium text-brand-text"><PlusIcon size={14} weight="bold" />{t.common.add}</span> : null}
            </button>
          );
        })}
      </div>

      {older.length ? (
        <details className="group mt-5">
          <summary className="flex min-h-11 w-fit items-center gap-2 rounded-md px-1 font-medium text-ink-2 hover:text-ink">
            <PlusIcon size={14} weight="bold" className="transition-transform group-open:rotate-45" />{d.older}<span className="num tnum text-sm text-ink-3">{older.length}</span>
          </summary>
          <ul className="card mt-2 divide-y divide-line px-5 py-1">
            {older.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-3">
                <span className="min-w-[150px] flex-1 font-medium">{t.labels.doc[p.type]}{p.number ? <span className="num tnum ms-2.5 text-sm font-normal text-ink-2">{p.number}</span> : null}</span>
                <span className="text-sm text-ink-2">{p.expires ? `${d.expires} ${fmtDate(p.expires, locale)} · ` : ""}{fill(d.replacedOn, { date: fmtDate(p.replaced, locale) })}</span>
                {p.front || p.back ? <button type="button" className="btn btn-quiet btn-sm" onClick={() => viewer.open(sides(p, t.labels.doc[p.type], d.viewer))}><EyeIcon size={18} />{d.view}</button> : null}
              </li>
            ))}
          </ul>
        </details>
      ) : null}

      {o ? (
        <div key={open.n} className="contents">
          {o.kind === "add" ? <DocumentSheet open={open.on} onClose={close} driverId={driverId} type={o.type} />
          : o.kind === "many" ? <ManyDocumentsSheet open={open.on} onClose={close} driverId={driverId} files={o.files} />
          : <DocumentSheet open={open.on} onClose={close} driverId={driverId} doc={values(o.paper)} renew={o.kind === "renew"} />}
        </div>
      ) : null}
    </section>
  );
}

function sides(p: Paper, name: string, words: { front: string; back: string }): ViewItem[] {
  return [p.front ? { ...p.front, title: p.back ? `${name}: ${words.front}` : name } : null, p.back ? { ...p.back, title: `${name}: ${words.back}` } : null].filter((x) => x !== null);
}

function PaperCard({ p, name, canEdit, onOpen }: { p: Paper; name: string; canEdit: boolean; onOpen: (o: Open) => void }) {
  const { t, locale } = useI18n();
  const viewer = useViewer();
  const toast = useToast();
  const [turned, setTurned] = useState(false);
  const [busy, start] = useTransition();
  const d = t.docs;
  const label = t.labels.doc[p.type];
  const files = sides(p, label, d.viewer);
  const act = (f: () => Promise<{ ok: boolean; message?: string; error?: string }>) => start(async () => {
    const r = await f();
    toast((r.ok ? r.message : r.error) ?? "", !r.ok);
  });
  const urgent = p.state === "expired" || p.state === "soon";

  const face = (f: Paper["front"], back: boolean) =>
    f && !f.pdf ? (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={`/files/${f.id}?w=900`} alt={`${label}: ${back ? d.viewer.back : d.viewer.front}`} className="absolute inset-0 size-full object-cover" />
    ) : (
      <span className="absolute inset-0 flex flex-col justify-between bg-raised p-5 text-start">
        <span className="flex items-start justify-between gap-3"><span className="head text-lg">{label}</span>{f ? <FilePdfIcon size={24} className="text-bad" /> : null}</span>
        <span>
          {p.number ? <span className="num tnum block text-xl font-medium tracking-[0.04em]">{p.number}</span> : null}
          <span className="block truncate text-sm text-ink-2">{name}</span>
        </span>
        <span className="text-sm text-ink-3">{f ? "PDF" : d.noScan}</span>
      </span>
    );

  return (
    <article className={`card flex flex-col p-2.5 ${busy ? "opacity-60" : ""}`}>
      <div className="relative aspect-[1.586] [perspective:1400px]">
        <button
          type="button" onClick={() => (files.length ? viewer.open(files, turned && files.length > 1 ? 1 : 0) : canEdit ? onOpen({ kind: "edit", paper: p }) : undefined)} aria-label={`${d.view}: ${label}`}
          className="absolute inset-0 rounded-lg transition-transform duration-500 [transform-style:preserve-3d] motion-reduce:transition-none" style={{ transform: turned ? "rotateY(180deg)" : undefined }}
        >
          <span className="absolute inset-0 overflow-hidden rounded-lg shadow-[inset_0_0_0_1px_var(--line)] [backface-visibility:hidden]">{face(p.front ?? null, false)}</span>
          {p.back ? <span className="absolute inset-0 [transform:rotateY(180deg)] overflow-hidden rounded-lg [backface-visibility:hidden]">{face(p.back, true)}</span> : null}
        </button>
        {p.state === "expired" ? <span className="pointer-events-none absolute inset-0 rounded-lg bg-surface/45" /> : null}
        {p.back ? (
          <button type="button" onClick={() => setTurned((v) => !v)} className="absolute end-2 bottom-2 flex min-h-8 items-center gap-1.5 rounded-md bg-black/60 px-2.5 text-sm font-medium text-white hover:bg-black/80">
            <ArrowsClockwiseIcon size={14} weight="bold" />{turned ? d.viewer.front : d.viewer.back}
          </button>
        ) : null}
      </div>
      <div className="flex flex-1 flex-col px-2.5 pt-3.5 pb-1.5">
        <div className="flex items-start gap-2">
          <h3 className="head min-w-0 flex-1 text-lg">
            {label}
            {p.verified ? <SealCheckIcon size={18} weight="fill" aria-label={d.verified} className="ms-1.5 inline -translate-y-px text-good-mark" /> : null}
          </h3>
          {canEdit ? (
            <Menu label={t.common.more} className="btn btn-quiet btn-icon btn-sm -me-1.5 -mt-1.5" button={<DotsThreeIcon size={18} weight="bold" />}>
              {files.length ? <MenuItem icon={EyeIcon} onClick={() => viewer.open(files)}>{d.view}</MenuItem> : null}
              <MenuItem icon={PencilSimpleIcon} onClick={() => onOpen({ kind: "edit", paper: p })}>{t.common.edit}</MenuItem>
              {p.type !== "OTHER" ? <MenuItem icon={ArrowsClockwiseIcon} onClick={() => onOpen({ kind: "renew", paper: p })}>{d.renew}</MenuItem> : null}
              {p.verified ? null : <MenuItem icon={SealCheckIcon} onClick={() => act(() => verifyDocumentAction(p.id))}>{d.verify}</MenuItem>}
              <MenuLine />
              <MenuItem icon={TrashIcon} tone="bad" onClick={() => act(() => removeDocumentAction(p.id))}>{d.remove}</MenuItem>
            </Menu>
          ) : null}
        </div>
        <p className="flex min-h-7 items-center gap-1 text-base text-ink-2">
          {p.number ? <><span className="num tnum">{p.number}</span><Copy value={p.number} label={label} /></> : <span className="text-ink-3">{d.noNumber}</span>}
        </p>
        {p.state === "not_applicable" ? (p.notes ? <p className="text-sm text-ink-2" dir="auto">{p.notes}</p> : null) : p.expires ? (
          <div className="mt-2.5">
            <div className="h-1.5 overflow-hidden rounded-full bg-sunken"><i className={`block h-full rounded-full ${stateColor(p.state)}`} style={{ width: `${p.state === "expired" ? 100 : Math.max(3, (p.lifeLeft ?? 0) * 100)}%` }} /></div>
            <div className="mt-2 flex flex-wrap items-baseline justify-between gap-x-2 whitespace-nowrap">
              <span className={`font-medium ${p.state === "expired" ? "text-bad" : p.state === "soon" ? "text-warn" : ""}`}>
                {p.daysLeft! < 0 ? plural(d.expiredSince, -p.daysLeft!, locale) : p.daysLeft === 0 ? d.expiresToday : plural(t.common.daysLeft, p.daysLeft!, locale)}
              </span>
              <span className="ms-auto text-sm text-ink-2">{fmtDate(p.expires, locale)}</span>
              <span className="basis-full text-end text-xs text-ink-3">{fmtHijri(p.expires, locale)}</span>
            </div>
          </div>
        ) : <p className={`chip ${toneClass(STATE_TONE.missing)} mt-2 w-fit`}>{d.noExpiry}</p>}
        <span className="flex-1" />
        {canEdit && urgent ? <button type="button" onClick={() => onOpen({ kind: "renew", paper: p })} className={`btn btn-sm mt-3 mb-1 w-full ${p.state === "expired" ? "btn-primary" : "btn-plain"}`}><ArrowsClockwiseIcon size={16} weight="bold" />{d.renew}</button> : null}
      </div>
    </article>
  );
}
