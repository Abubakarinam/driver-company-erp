"use client";

import { useEffect, useRef, useState } from "react";
import { useI18n } from "./i18n";
import { CameraIcon, FilePdfIcon, TrashIcon, UploadSimpleIcon, XIcon } from "./icons";

const IMAGES = "image/jpeg,image/png,image/webp";

/** Online, one form may only carry about 4 MB, so many photos together have to be lighter there. */
const LIGHT = process.env.NEXT_PUBLIC_LIGHT_PHOTOS === "1";

/** Makes big phone photos smaller before they are sent, so they save quickly on a slow connection. */
export async function shrink(file: File, max = LIGHT ? 1400 : 2000): Promise<File> {
  if (!file.type.startsWith("image/") || file.size < (LIGHT ? 220_000 : 700_000)) return file;
  try {
    const img = await createImageBitmap(file, { imageOrientation: "from-image" });
    const k = Math.min(1, max / Math.max(img.width, img.height));
    const c = document.createElement("canvas");
    c.width = Math.round(img.width * k);
    c.height = Math.round(img.height * k);
    c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
    const blob = await new Promise<Blob | null>((done) => c.toBlob(done, "image/jpeg", LIGHT ? 0.72 : 0.86));
    return blob && blob.size < file.size ? new File([blob], file.name.replace(/\.\w+$/, "") + ".jpg", { type: "image/jpeg" }) : file;
  } catch {
    return file;
  }
}

export function setFiles(input: HTMLInputElement | null, files: File[]) {
  if (!input) return;
  const dt = new DataTransfer();
  files.forEach((f) => dt.items.add(f));
  input.files = dt.files;
}

/** Local previews of chosen files. The addresses are given back when they are no longer shown. */
export function usePreviews(files: File[]) {
  const [urls, setUrls] = useState<string[]>([]);
  useEffect(() => {
    const u = files.map((f) => (f.type.startsWith("image/") ? URL.createObjectURL(f) : ""));
    setUrls(u);
    return () => u.forEach((x) => x && URL.revokeObjectURL(x));
  }, [files]);
  return urls;
}

/** Several photos at once, with previews. On a phone the camera opens from here. */
export function PhotosField({ name, label, hint, max = 8 }: { name: string; label: React.ReactNode; hint?: string; max?: number }) {
  const { t } = useI18n();
  const [files, setList] = useState<File[]>([]);
  const [over, setOver] = useState(false);
  const real = useRef<HTMLInputElement>(null);
  const pick = useRef<HTMLInputElement>(null);
  const urls = usePreviews(files);
  useEffect(() => setFiles(real.current, files), [files]);

  const add = async (list: FileList | null) => {
    const next = await Promise.all([...(list ?? [])].filter((f) => f.type.startsWith("image/")).map((f) => shrink(f)));
    setList((l) => [...l, ...next].slice(0, max));
  };

  return (
    <div className="field">
      <span>{label}</span>
      <input ref={real} type="file" name={name} multiple hidden tabIndex={-1} />
      <input ref={pick} type="file" accept={IMAGES} multiple hidden tabIndex={-1} onChange={(e) => { void add(e.target.files); e.target.value = ""; }} />
      <div
        className="grid grid-cols-4 gap-2 max-sm:grid-cols-3"
        onDragOver={(e) => { e.preventDefault(); setOver(true); }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => { e.preventDefault(); setOver(false); void add(e.dataTransfer.files); }}
      >
        {files.map((f, i) => (
          <span key={`${f.name}-${f.lastModified}-${i}`} className="rise relative aspect-square overflow-hidden rounded-2xl bg-sunken">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {urls[i] ? <img src={urls[i]} alt="" className="size-full object-cover" /> : null}
            <button type="button" aria-label={t.common.removePhoto} onClick={() => setList((l) => l.filter((_, k) => k !== i))} className="absolute end-1.5 top-1.5 grid size-8 place-items-center rounded-full bg-black/60 text-white">
              <XIcon size={15} weight="bold" />
            </button>
          </span>
        ))}
        {files.length < max ? (
          <button
            type="button"
            onClick={() => pick.current?.click()}
            className={`grid place-items-center content-center gap-1.5 rounded-2xl border-2 border-dashed px-3 text-center transition-colors ${files.length ? "aspect-square" : "col-span-full min-h-[116px]"} ${over ? "border-brand-text bg-brand-soft" : "border-line-strong hover:border-brand-text hover:bg-raised"}`}
          >
            <CameraIcon size={files.length ? 26 : 30} weight="duotone" className="text-brand-text" />
            {files.length ? null : <span className="font-[590]">{t.common.takePhoto}</span>}
            {files.length || !hint ? null : <span className="text-[13px] text-ink-3">{hint}</span>}
          </button>
        ) : null}
      </div>
    </div>
  );
}

/** One side of a card or paper: a place with the shape of the card, filled by a photo or a PDF. */
export function FileField({ name, label, text, pdf = true, currentId, onFile, className = "aspect-[1.586]" }: {
  name: string; label: React.ReactNode; text: string; pdf?: boolean; currentId?: string | null; onFile?: (f: File | null) => void; className?: string;
}) {
  const { t } = useI18n();
  const [file, setFile] = useState<File[]>([]);
  const [over, setOver] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const urls = usePreviews(file);
  const types = pdf ? `${IMAGES},application/pdf` : IMAGES;

  const take = async (list: FileList | null) => {
    const f = list?.[0];
    if (!f || !types.split(",").includes(f.type)) return;
    const small = await shrink(f);
    setFiles(input.current, [small]);
    setFile([small]);
    onFile?.(small);
  };

  const shown = urls[0] || (currentId && !file.length ? `/files/${currentId}?w=480` : "");
  return (
    <div className="field">
      <span>{label}</span>
      <div
        className={`relative overflow-hidden rounded-[18px] ${className} ${over ? "bg-brand-soft" : "bg-raised"}`}
        onDragOver={(e) => { e.preventDefault(); setOver(true); }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => { e.preventDefault(); setOver(false); void take(e.dataTransfer.files); }}
      >
        <button type="button" onClick={() => input.current?.click()} className={`absolute inset-0 grid place-items-center content-center gap-1.5 rounded-[18px] px-4 text-center ${shown ? "" : "border-2 border-dashed border-line-strong hover:border-brand-text"}`}>
          {shown ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={shown} alt="" className="absolute inset-0 size-full object-cover" />
          ) : file[0] ? (
            <>
              <FilePdfIcon size={36} weight="duotone" className="text-bad" />
              <span className="max-w-full truncate text-[13.5px] font-[560]" dir="ltr">{file[0].name}</span>
            </>
          ) : (
            <>
              <UploadSimpleIcon size={28} weight="duotone" className="text-brand-text" />
              <span className="text-[13.5px] text-ink-2">{text}</span>
            </>
          )}
        </button>
        {file.length ? (
          <button
            type="button"
            aria-label={t.common.removePhoto}
            onClick={() => { setFiles(input.current, []); setFile([]); onFile?.(null); }}
            className="absolute end-2 top-2 grid size-9 place-items-center rounded-full bg-black/60 text-white"
          >
            <TrashIcon size={17} weight="bold" />
          </button>
        ) : null}
      </div>
      <input ref={input} type="file" name={name} accept={types} hidden tabIndex={-1} onChange={(e) => void take(e.target.files)} />
    </div>
  );
}
