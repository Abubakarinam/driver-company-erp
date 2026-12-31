"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { Icon } from "./icons";

/** A small list of choices under a button. Closes on a press outside, on Escape and after a choice. */
export function Menu({ button, label, className = "btn btn-plain", children, up, start }: {
  button: React.ReactNode; label?: string; className?: string; children: React.ReactNode; up?: boolean; start?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const outside = (e: PointerEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [open]);

  return (
    <div
      ref={box}
      className="relative"
      onKeyDown={(e) => {
        if (e.key === "Escape" && open) {
          e.stopPropagation();
          setOpen(false);
          trigger.current?.focus();
        }
        if (open && (e.key === "ArrowDown" || e.key === "ArrowUp")) {
          e.preventDefault();
          const all = [...(box.current?.querySelectorAll<HTMLElement>("[role=menuitem]") ?? [])];
          const i = all.indexOf(document.activeElement as HTMLElement);
          all[(i + (e.key === "ArrowDown" ? 1 : -1) + all.length) % all.length]?.focus();
        }
      }}
    >
      <button ref={trigger} type="button" aria-haspopup="menu" aria-expanded={open} aria-label={label} onClick={() => setOpen((v) => !v)} className={className}>
        {button}
      </button>
      {open ? (
        <div
          role="menu"
          onClick={(e) => (e.target as HTMLElement).closest("[role=menuitem]") && setOpen(false)}
          className={`rise absolute z-40 grid min-w-[232px] gap-0.5 rounded-[20px] bg-surface p-2 text-ink shadow-float ring-1 ring-line ${up ? "bottom-[calc(100%+8px)]" : "top-[calc(100%+8px)]"} ${start ? "start-0" : "end-0"}`}
        >
          {children}
        </div>
      ) : null}
    </div>
  );
}

export function MenuItem({ icon: I, children, href, onClick, tone, end, newTab }: { icon?: Icon; children: React.ReactNode; href?: string; onClick?: () => void; tone?: "bad"; end?: React.ReactNode; newTab?: boolean }) {
  const cls = `flex min-h-11 w-full items-center gap-3 rounded-xl px-3 text-start font-[540] hover:bg-raised focus-visible:bg-raised ${tone === "bad" ? "text-bad" : ""}`;
  const inner = (
    <>
      {I ? <I size={20} weight="duotone" className="shrink-0 opacity-80" /> : null}
      <span className="flex-1">{children}</span>
      {end}
    </>
  );
  if (href) return <Link role="menuitem" href={href} target={newTab ? "_blank" : undefined} className={cls}>{inner}</Link>;
  return <button role="menuitem" type="button" onClick={onClick} className={cls}>{inner}</button>;
}

export const MenuLine = () => <div className="mx-2 my-1 h-px bg-line" />;
