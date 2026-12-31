import Link from "next/link";
import type { ExpiryState, SlotState } from "@/lib/documents";
import type { Icon } from "./icons";

export type Tone = "plain" | "good" | "warn" | "bad" | "brand";
export const toneClass = (tone: Tone) => (tone === "plain" ? "" : `chip-${tone}`);

export function Chip({ tone = "plain", icon: I, children, className = "" }: { tone?: Tone; icon?: Icon; children: React.ReactNode; className?: string }) {
  return (
    <span className={`chip ${toneClass(tone)} ${className}`}>
      {I ? <I size={15} weight="bold" className="-ms-0.5 shrink-0" /> : null}
      {children}
    </span>
  );
}

export function PageHead({ title, sub, children }: { title: React.ReactNode; sub?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <header className="mb-6 flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
      <div className="min-w-0">
        <h1 className="display text-[34px] max-md:text-[28px]">{title}</h1>
        {sub ? <p className="mt-1.5 text-ink-2">{sub}</p> : null}
      </div>
      {children ? <div className="flex flex-wrap items-center gap-2.5">{children}</div> : null}
    </header>
  );
}

export function Section({ title, action, children, className = "", id }: { title?: React.ReactNode; action?: React.ReactNode; children: React.ReactNode; className?: string; id?: string }) {
  return (
    <section id={id} className={`card scroll-mt-24 p-6 max-md:p-5 ${className}`}>
      {title || action ? (
        <div className="mb-4 flex min-h-9 flex-wrap items-center justify-between gap-3">
          <h2 className="head text-[19px]">{title}</h2>
          {action}
        </div>
      ) : null}
      {children}
    </section>
  );
}

export function Empty({ icon: I, title, text, children, className = "" }: { icon: Icon; title: string; text?: string; children?: React.ReactNode; className?: string }) {
  return (
    <div className={`grid justify-items-center gap-1 px-6 py-12 text-center ${className}`}>
      <span className="mb-3 grid size-16 place-items-center rounded-3xl bg-brand-soft text-brand-text">
        <I size={32} weight="duotone" />
      </span>
      <p className="head text-[18px]">{title}</p>
      {text ? <p className="max-w-[46ch] text-ink-2">{text}</p> : null}
      {children ? <div className="mt-4 flex flex-wrap justify-center gap-2.5">{children}</div> : null}
    </div>
  );
}

/** Links that look like tabs or filters. The present one is marked for screen readers too. */
export function LinkTabs({ items, label, className = "" }: { items: { href: string; label: React.ReactNode; on: boolean; count?: number }[]; label: string; className?: string }) {
  return (
    <nav aria-label={label} className={`-mx-1 flex gap-1 overflow-x-auto px-1 py-1 [scrollbar-width:none] ${className}`}>
      {items.map((x) => (
        <Link
          key={x.href}
          href={x.href}
          scroll={false}
          aria-current={x.on ? "page" : undefined}
          className={`flex min-h-10 shrink-0 items-center gap-2 rounded-full px-4 font-[590] transition-colors ${x.on ? "bg-ink text-surface" : "text-ink-2 hover:bg-sunken hover:text-ink"}`}
        >
          {x.label}
          {x.count !== undefined ? <span className={`num tnum text-[13px] ${x.on ? "opacity-70" : "text-ink-3"}`}>{x.count}</span> : null}
        </Link>
      ))}
    </nav>
  );
}

export const STATE_TONE: Record<SlotState, Tone> = { expired: "bad", soon: "warn", valid: "good", missing: "warn", absent: "plain", not_applicable: "plain" };
const STATE_COLOR: Record<SlotState, string> = { expired: "bg-bad-mark", soon: "bg-warn-mark", valid: "bg-good-mark", missing: "bg-warn-mark", absent: "bg-line-strong", not_applicable: "bg-good-mark" };

export const stateColor = (s: SlotState | ExpiryState) => STATE_COLOR[s];
