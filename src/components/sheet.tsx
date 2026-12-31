"use client";

import { useEffect, useId, useRef, useState } from "react";
import { XIcon } from "./icons";
import { useI18n } from "./i18n";

interface Props {
  open: boolean;
  onClose: () => void;
  title: React.ReactNode;
  sub?: React.ReactNode;
  wide?: boolean;
  /** A small box in the middle of the screen instead of a panel at the side. */
  box?: boolean;
  children: React.ReactNode;
}

/** A panel that slides in from the side (from below on phones). Its content starts fresh each time it opens. */
export function Sheet({ open, onClose, title, sub, wide, box, children }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const touched = useRef(false);
  const { t } = useI18n();
  const titleId = useId();
  const [shown, setShown] = useState(open);
  if (open && !shown) setShown(true);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) {
      touched.current = false;
      d.showModal();
    }
    if (!open) {
      if (d.open) d.close();
      const id = setTimeout(() => setShown(false), 340); // keep the content while the panel slides out
      return () => clearTimeout(id);
    }
  }, [open]);

  if (!shown) return null;
  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onClose={(e) => e.target === e.currentTarget && open && onClose()}
      onInput={() => (touched.current = true)}
      // A press outside closes it, but never while something typed would be lost.
      onPointerDown={(e) => e.target === e.currentTarget && !touched.current && onClose()}
      className={box ? "pop w-[min(460px,calc(100vw-32px))] overflow-hidden rounded-[26px] bg-surface shadow-float" : `sheet ${wide ? "sheet-wide" : ""}`}
    >
      <div className={`flex flex-col ${box ? "max-h-[88dvh]" : "h-full max-sm:max-h-[94dvh]"}`}>
        <header className="flex shrink-0 items-start justify-between gap-4 px-7 pt-6 pb-4 max-sm:px-5 max-sm:pt-5">
          <div className="min-w-0 pt-1">
            <h2 id={titleId} className="display text-[25px] max-sm:text-[22px]">{title}</h2>
            {sub ? <p className="mt-1.5 text-ink-2">{sub}</p> : null}
          </div>
          <button type="button" onClick={onClose} aria-label={t.common.close} className="btn btn-quiet btn-icon -me-2 shrink-0">
            <XIcon size={20} weight="bold" />
          </button>
        </header>
        {children}
      </div>
    </dialog>
  );
}
