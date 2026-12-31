"use client";

import { useState } from "react";
import { fill } from "@/lib/format";
import { useI18n } from "./i18n";
import { CheckIcon, CopyIcon } from "./icons";

/** Copies a number with one press: an iqama for a government site, an IBAN for the bank. */
export function Copy({ value, label, size = 17, className = "" }: { value: string; label: string; size?: number; className?: string }) {
  const { t } = useI18n();
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      aria-label={`${t.common.copy}: ${fill(label)}`}
      title={done ? t.common.copied : t.common.copy}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(value);
          setDone(true);
          setTimeout(() => setDone(false), 1600);
        } catch { /* The browser refused. The number can still be selected by hand. */ }
      }}
      className={`relative z-[1] -my-1 inline-grid size-8 shrink-0 place-items-center rounded-lg align-middle text-ink-3 hover:bg-raised hover:text-ink ${className}`}
    >
      {done ? <CheckIcon size={size} weight="bold" className="text-good" /> : <CopyIcon size={size} />}
      <span className="sr-only" role="status">{done ? t.common.copied : ""}</span>
    </button>
  );
}
