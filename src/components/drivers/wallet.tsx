"use client";

import { useState, useTransition } from "react";
import { removeDocumentAction, verifyDocumentAction } from "@/actions/docs";
import type { DriverFile, Paper } from "@/lib/drivers/view";
import { fill, fmtDate, fmtHijri, plural } from "@/lib/format";
import { Stamp } from "../cash/stamp";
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
      className={`rounded-[28px] transition-shadow ${over ? "shadow-[0_0_0_3px_var(--brand-text)]" : ""}`}
    >
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 className="head text-[21px]">{d.wallet}</h2>
        {canEdit ? (
          <div className="flex flex-wrap gap-2.5">
            <button type="button" className="btn btn-plain" onClick={() => show({ kind: "many" })}><UploadSimpleIcon size={19} weight="duotone" />{d.many}</button>
            <button type="button" className="btn btn-ink" onClick={() => show({ kind: "add" })}><PlusIcon size={18} weight="bold" />{d.addTitle}</button>
          </div>
        ) : null}
      </div>
      <div className="grid grid-cols-[repeat(auto-fill,minmax(290px,1fr))] gap-5">
        {slots.map((s) => {
          const label = d.slots[s.key as keyof typeof d.slots];
          if (s.paper) return <PaperCard key={s.paper.id} p={s.paper} name={name} canEdit={canEdit} onOpen={show} />;
          const I = SLOT_ICON[s.key] ?? FilesIcon;
          return (
            <button
              key={s.key} type="button" disabled={!canEdit} onClick={() => show({ kind: "add", type: s.type as DocKey })}
              className={`group grid min-h-[290px] place-items-center content-center gap-1 rounded-card border-2 border-dashed px-6 text-center transition-colors ${s.required ? "border-warn-mark/60" : "border-line-strong"} ${canEdit ? "hover:border-brand-text hover:bg-surface" : ""}`}
            >
              <span className={`mb-2 grid size-14 place-items-center rounded-[20px] ${s.required ? "bg-warn-soft text-warn" : "bg-surface text-ink-2"}`}><I size={30} weight="duotone" /></span>
              <span className="head text-[16.5px]">{canEdit ? fill(d.addSlot, { name: locale === "en" ? label[0].toLowerCase() + label.slice(1) : label }) : label}</span>
              <span className={`text-[14px] ${s.required ? "text-warn" : "text-ink-3"}`}>{s.required ? d.required : t.common.optional}</span>
            </button>
          );
        })}
        {others.map((p) => <PaperCard key={p.id} p={p} name={name} canEdit={canEdit} onOpen={show} />)}
      </div>

      {older.length ? (
        <details className="group mt-5">
          <summary className="flex min-h-11 w-fit items-center gap-2 rounded-xl px-1 font-[590] text-ink-2 hover:text-ink">
            <PlusIcon size={15} weight="bold" className="transition-transform group-open:rotate-45" />{d.older}<span className="num tnum text-[13px] text-ink-3">{older.length}</span>
          </summary>
          <ul className="card mt-2 divide-y divide-line px-5 py-1">
            {older.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-3">
                <span className="min-w-[150px] flex-1 font-[580]">{t.labels.doc[p.type]}{p.number ? <span className="num tnum ms-2.5 text-[14px] font-normal text-ink-2">{p.number}</span> : null}</span>
                <span className="text-[14px] text-ink-2">{p.expires ? `${d.expires} ${fmtDate(p.expires, locale)} · ` : ""}{fill(d.replacedOn, { date: fmtDate(p.replaced, locale) })}</span>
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
      <span className="absolute inset-0 flex flex-col justify-between bg-[linear-gradient(125deg,var(--brand-soft),var(--raised)_70%)] p-5 text-start">
        <span className="flex items-start justify-between gap-3"><span className="head text-[17px]">{label}</span>{f ? <FilePdfIcon size={34} weight="duotone" className="text-bad" /> : null}</span>
        <span>
          {p.number ? <span className="num tnum block text-[21px] font-[620] tracking-[0.04em]">{p.number}</span> : null}
          <span className="block truncate text-[14px] text-ink-2">{name}</span>
        </span>
        <span className="text-[13px] text-ink-3">{f ? "PDF" : d.noScan}</span>
      </span>
    );

  return (
    <article className={`card flex flex-col p-2.5 ${busy ? "opacity-60" : ""}`}>
      <div className="relative aspect-[1.586] [perspective:1400px]">
        <button
          type="button" onClick={() => (files.length ? viewer.open(files, turned && files.length > 1 ? 1 : 0) : canEdit ? onOpen({ kind: "edit", paper: p }) : undefined)} aria-label={`${d.view}: ${label}`}
          className="absolute inset-0 rounded-[15px] transition-transform duration-500 [transform-style:preserve-3d] motion-reduce:transition-none" style={{ transform: turned ? "rotateY(180deg)" : undefined }}
        >
          <span className="absolute inset-0 overflow-hidden rounded-[15px] shadow-[inset_0_0_0_1px_var(--line)] [backface-visibility:hidden]">{face(p.front ?? null, false)}</span>
          {p.back ? <span className="absolute inset-0 [transform:rotateY(180deg)] overflow-hidden rounded-[15px] [backface-visibility:hidden]">{face(p.back, true)}</span> : null}
        </button>
        {p.state === "expired" ? <span className="pointer-events-none absolute inset-0 grid place-items-center rounded-[15px] bg-surface/45"><Stamp text={d.expired} size="lg" tone="bad" /></span> : null}
        {p.back ? (
          <button type="button" onClick={() => setTurned((v) => !v)} className="absolute end-2.5 bottom-2.5 flex min-h-9 items-center gap-1.5 rounded-full bg-black/65 px-3.5 text-[13px] font-[600] text-white hover:bg-black/80">
            <ArrowsClockwiseIcon size={15} weight="bold" />{turned ? d.viewer.front : d.viewer.back}
          </button>
        ) : null}
      </div>
      <div className="flex flex-1 flex-col px-2.5 pt-3.5 pb-1.5">
        <div className="flex items-start gap-2">
          <h3 className="head min-w-0 flex-1 text-[16.5px]">
            {label}
            {p.verified ? <SealCheckIcon size={19} weight="fill" aria-label={d.verified} className="ms-1.5 inline -translate-y-px text-good-mark" /> : null}
          </h3>
          {canEdit ? (
            <Menu label={t.common.more} className="btn btn-quiet btn-icon btn-sm -me-1.5 -mt-1.5" button={<DotsThreeIcon size={22} weight="bold" />}>
              {files.length ? <MenuItem icon={EyeIcon} onClick={() => viewer.open(files)}>{d.view}</MenuItem> : null}
              <MenuItem icon={PencilSimpleIcon} onClick={() => onOpen({ kind: "edit", paper: p })}>{t.common.edit}</MenuItem>
              {p.type !== "OTHER" ? <MenuItem icon={ArrowsClockwiseIcon} onClick={() => onOpen({ kind: "renew", paper: p })}>{d.renew}</MenuItem> : null}
              {p.verified ? null : <MenuItem icon={SealCheckIcon} onClick={() => act(() => verifyDocumentAction(p.id))}>{d.verify}</MenuItem>}
              <MenuLine />
              <MenuItem icon={TrashIcon} tone="bad" onClick={() => act(() => removeDocumentAction(p.id))}>{d.remove}</MenuItem>
            </Menu>
          ) : null}
        </div>
        <p className="flex min-h-7 items-center gap-1 text-[15px] text-ink-2">
          {p.number ? <><span className="num tnum">{p.number}</span><Copy value={p.number} label={label} /></> : <span className="text-ink-3">{d.noNumber}</span>}
        </p>
        {p.state === "not_applicable" ? (p.notes ? <p className="text-[14px] text-ink-2" dir="auto">{p.notes}</p> : null) : p.expires ? (
          <div className="mt-2.5">
            <div className="h-1.5 overflow-hidden rounded-full bg-sunken"><i className={`block h-full rounded-full ${stateColor(p.state)}`} style={{ width: `${p.state === "expired" ? 100 : Math.max(3, (p.lifeLeft ?? 0) * 100)}%` }} /></div>
            <div className="mt-2 flex items-start justify-between gap-3">
              <span className={`font-[620] ${p.state === "expired" ? "text-bad" : p.state === "soon" ? "text-warn" : ""}`}>
                {p.daysLeft! < 0 ? plural(d.expiredSince, -p.daysLeft!, locale) : p.daysLeft === 0 ? d.expiresToday : plural(t.common.daysLeft, p.daysLeft!, locale)}
              </span>
              <span className="text-end text-[14px] leading-snug text-ink-2">{fmtDate(p.expires, locale)}<span className="block text-[12.5px] text-ink-3">{fmtHijri(p.expires, locale)}</span></span>
            </div>
          </div>
        ) : <p className={`chip ${toneClass(STATE_TONE.missing)} mt-2 w-fit`}>{d.noExpiry}</p>}
        <span className="flex-1" />
        {canEdit && urgent ? <button type="button" onClick={() => onOpen({ kind: "renew", paper: p })} className={`btn btn-sm mt-3.5 mb-1 !min-h-11 w-full ${p.state === "expired" ? "btn-primary" : "btn-plain"}`}><ArrowsClockwiseIcon size={17} weight="bold" />{d.renew}</button> : null}
      </div>
    </article>
  );
}
