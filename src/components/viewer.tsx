"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { useI18n } from "./i18n";
import { ArrowClockwiseIcon, ArrowSquareOutIcon, CaretLeftIcon, CaretRightIcon, DownloadSimpleIcon, FilePdfIcon, MagnifyingGlassMinusIcon, MagnifyingGlassPlusIcon, XIcon } from "./icons";

export interface ViewItem {
  id: string;
  title: string;
  pdf?: boolean;
}

const Ctx = createContext<{ open: (items: ViewItem[], start?: number) => void }>({ open: () => {} });
export const useViewer = () => useContext(Ctx);

/** Photos, cards and receipts in full size: zoom, turn, next, save. */
export function ViewerProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<{ items: ViewItem[]; i: number } | null>(null);
  const open = useCallback((items: ViewItem[], start = 0) => items.length && setState({ items, i: start }), []);
  const value = useMemo(() => ({ open: open as (items: ViewItem[], start?: number) => void }), [open]);
  return (
    <Ctx.Provider value={value}>
      {children}
      {state ? <Viewer items={state.items} i={state.i} go={(i) => setState((s) => (s ? { ...s, i } : s))} onClose={() => setState(null)} /> : null}
    </Ctx.Provider>
  );
}

function Viewer({ items, i, go, onClose }: { items: ViewItem[]; i: number; go: (i: number) => void; onClose: () => void }) {
  const { t } = useI18n();
  const ref = useRef<HTMLDialogElement>(null);
  const [turn, setTurn] = useState(0);
  const [zoom, setZoom] = useState(1);
  const x = items[i];
  useEffect(() => ref.current?.showModal(), []);
  useEffect(() => {
    setTurn(0);
    setZoom(1);
  }, [i]);
  const step = (d: number) => items.length > 1 && go((i + d + items.length) % items.length);
  const key = "grid size-11 place-items-center rounded-full bg-white/12 text-white hover:bg-white/24 focus-visible:outline-white";
  return (
    <dialog
      ref={ref}
      onClose={onClose}
      aria-label={x.title}
      onKeyDown={(e) => {
        const forward = document.dir === "rtl" ? "ArrowLeft" : "ArrowRight";
        if (e.key === "ArrowRight" || e.key === "ArrowLeft") step(e.key === forward ? 1 : -1);
        if (e.key === "+" || e.key === "=") setZoom((z) => Math.min(4, z + 0.5));
        if (e.key === "-") setZoom((z) => Math.max(1, z - 0.5));
      }}
      className="h-dvh max-h-none w-screen max-w-none bg-[#0b0d12]/96 text-white backdrop:bg-black/60"
    >
      <div className="flex h-full flex-col">
        <div className="flex shrink-0 items-center gap-2 px-5 py-4 max-sm:px-3">
          <p className="head min-w-0 flex-1 truncate text-[17px]">{x.title}{items.length > 1 ? <span className="num ms-3 text-[14px] font-normal opacity-70">{i + 1} / {items.length}</span> : null}</p>
          {x.pdf ? null : (
            <>
              <button type="button" className={`${key} max-sm:hidden`} aria-label={t.docs.viewer.zoomOut} disabled={zoom <= 1} onClick={() => setZoom((z) => Math.max(1, z - 0.5))}><MagnifyingGlassMinusIcon size={21} /></button>
              <button type="button" className={key} aria-label={t.docs.viewer.zoomIn} onClick={() => setZoom((z) => (z >= 4 ? 1 : z + 0.5))}><MagnifyingGlassPlusIcon size={21} /></button>
              <button type="button" className={key} aria-label={t.docs.viewer.rotate} onClick={() => setTurn((v) => v + 90)}><ArrowClockwiseIcon size={21} /></button>
            </>
          )}
          <a className={key} aria-label={t.common.download} href={`/files/${x.id}?download=1`}><DownloadSimpleIcon size={21} /></a>
          <button type="button" className={key} aria-label={t.common.close} onClick={onClose}><XIcon size={21} weight="bold" /></button>
        </div>
        <div className="relative min-h-0 flex-1">
          <div className="absolute inset-0 grid place-items-center overflow-auto p-4" onPointerDown={(e) => e.target === e.currentTarget && zoom === 1 && onClose()}>
            {x.pdf ? (
              <div className="grid justify-items-center gap-5 text-center">
                <FilePdfIcon size={84} weight="duotone" className="opacity-80" />
                <a className="btn btn-white btn-lg" href={`/files/${x.id}`} target="_blank" rel="noreferrer"><ArrowSquareOutIcon size={20} weight="bold" />{t.common.open} PDF</a>
              </div>
            ) : (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                key={`${i}-${x.id}`}
                src={`/files/${x.id}?w=1600`}
                alt={x.title}
                onDoubleClick={() => setZoom((z) => (z > 1 ? 1 : 2.5))}
                style={{ transform: `rotate(${turn}deg)`, ...(zoom > 1 ? { width: `${zoom * 80}vw`, maxWidth: "none" } : { maxHeight: turn % 180 ? "88vw" : "calc(100dvh - 120px)", maxWidth: turn % 180 ? "calc(100dvh - 120px)" : "min(1100px, 94vw)" }) }}
                className="m-auto rounded-2xl transition-transform"
              />
            )}
          </div>
          {items.length > 1 ? (
            <>
              <button type="button" aria-label={t.common.previous} className={`${key} absolute start-4 top-1/2`} onClick={() => step(-1)}><CaretLeftIcon size={22} weight="bold" className="rtl:rotate-180" /></button>
              <button type="button" aria-label={t.common.next} className={`${key} absolute end-4 top-1/2`} onClick={() => step(1)}><CaretRightIcon size={22} weight="bold" className="rtl:rotate-180" /></button>
            </>
          ) : null}
        </div>
      </div>
    </dialog>
  );
}
