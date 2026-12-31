"use client";

import { useEffect, useId, useRef, useState } from "react";
import { matches } from "@/lib/format";
import { Avatar } from "./avatar";
import { useI18n } from "./i18n";
import { CheckIcon, MagnifyingGlassIcon } from "./icons";

export interface PickItem {
  id: string;
  title: string;
  sub?: React.ReactNode;
  /** Everything this item can be found by. */
  search: string;
  photoId?: string | null;
  picture?: React.ReactNode;
  end?: React.ReactNode;
  /** Why it cannot be chosen now, for example "Has 2612 BTA". */
  blocked?: string;
}

const face = (x: PickItem, size: number) => x.picture ?? <Avatar name={x.title} photoId={x.photoId} size={size} />;

/** Choosing one person or car: faces and plates are visible straight away, typing narrows the list. */
export function Picker({ name, label, placeholder, items, value, onChange, autoFocus }: {
  name: string; label: React.ReactNode; placeholder: string; items: PickItem[] | null; value: string; onChange: (id: string) => void; autoFocus?: boolean;
}) {
  const { t } = useI18n();
  const [q, setQ] = useState("");
  const [active, setActive] = useState(0);
  const list = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const id = useId();
  const chosen = items?.find((x) => x.id === value);
  const found = (items ?? []).filter((x) => matches(x.search, q)).sort((a, b) => Number(Boolean(a.blocked)) - Number(Boolean(b.blocked)));

  useEffect(() => {
    if (autoFocus && window.matchMedia("(pointer: fine)").matches) input.current?.focus();
  }, [autoFocus]);

  const pick = (x: PickItem | undefined) => {
    if (!x || x.blocked) return;
    onChange(x.id);
    setQ("");
  };

  return (
    <div className="field">
      <span id={`${id}l`}>{label}</span>
      <input type="hidden" name={name} value={value} />
      {chosen ? (
        <div className="row rounded-2xl bg-brand-soft p-2.5 pe-3 shadow-[inset_0_0_0_2px_var(--brand-text)]">
          {face(chosen, 46)}
          <span className="min-w-0 flex-1">
            <span className="block truncate font-[620]">{chosen.title}</span>
            {chosen.sub ? <span className="block truncate text-[13.5px] text-ink-2">{chosen.sub}</span> : null}
          </span>
          <button
            type="button"
            className="btn btn-sm btn-quiet"
            onClick={() => {
              onChange("");
              setTimeout(() => input.current?.focus(), 0);
            }}
          >
            {t.cash.form.changeDriver}
          </button>
        </div>
      ) : (
        <div className="overflow-hidden rounded-[18px] bg-raised shadow-[inset_0_0_0_1px_var(--line)] focus-within:shadow-[inset_0_0_0_2px_var(--brand-text)]">
          <div className="relative">
            <MagnifyingGlassIcon size={19} className="pointer-events-none absolute start-4 top-1/2 -translate-y-1/2 text-ink-3" />
            <input
              ref={input}
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setActive(0);
                list.current?.scrollTo({ top: 0 });
              }}
              onKeyDown={(e) => {
                if (e.key === "ArrowDown" || e.key === "ArrowUp") {
                  e.preventDefault();
                  const next = Math.max(0, Math.min(found.length - 1, active + (e.key === "ArrowDown" ? 1 : -1)));
                  setActive(next);
                  list.current?.children[next]?.scrollIntoView({ block: "nearest" });
                }
                if (e.key === "Enter") {
                  e.preventDefault();
                  pick(found[active]);
                }
              }}
              role="combobox"
              aria-expanded
              aria-controls={`${id}b`}
              aria-labelledby={`${id}l`}
              aria-activedescendant={found[active] ? `${id}-${found[active].id}` : undefined}
              autoComplete="off"
              placeholder={placeholder}
              className="min-h-[50px] w-full bg-transparent ps-11 pe-4 outline-none placeholder:text-ink-3"
            />
          </div>
          <div ref={list} id={`${id}b`} role="listbox" aria-labelledby={`${id}l`} className="max-h-[252px] overflow-y-auto overscroll-contain border-t border-line p-1.5">
            {items === null ? (
              <div className="grid gap-1.5" aria-hidden>
                {[0, 1, 2].map((i) => <div key={i} className="h-[52px] animate-pulse rounded-xl bg-sunken" />)}
              </div>
            ) : found.length ? (
              found.map((x, i) => (
                <div
                  key={x.id}
                  id={`${id}-${x.id}`}
                  role="option"
                  aria-selected={i === active}
                  aria-disabled={Boolean(x.blocked)}
                  onPointerMove={() => setActive(i)}
                  onClick={() => pick(x)}
                  className={`row rounded-xl px-2 py-1.5 ${x.blocked ? "opacity-55" : "cursor-pointer"} ${i === active && !x.blocked ? "bg-surface shadow-card" : ""}`}
                >
                  {face(x, 40)}
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-[590]">{x.title}</span>
                    <span className="block truncate text-[13px] text-ink-2">{x.blocked ?? x.sub}</span>
                  </span>
                  {x.end}
                  {i === active && !x.blocked ? <CheckIcon size={17} weight="bold" className="shrink-0 text-ink-3 max-sm:hidden" /> : null}
                </div>
              ))
            ) : (
              <p className="px-3 py-6 text-center text-ink-2">{t.common.nothingFound}</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
