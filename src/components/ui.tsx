import Link from "next/link";
import type { ExpiryState, SlotState } from "@/lib/documents";
import type { Icon } from "./icons";

export type Tone = "plain" | "good" | "warn" | "bad" | "brand";
export const toneClass = (tone: Tone) => (tone === "plain" ? "" : `chip-${tone}`);

export function Chip({ tone = "plain", icon: I, children, className = "" }: { tone?: Tone; icon?: Icon; children: React.ReactNode; className?: string }) {
  return (
    <span className={`chip ${toneClass(tone)} ${className}`}>
      {I ? <I size={14} weight="bold" className="shrink-0" /> : null}
      {children}
    </span>
  );
}

/** The name of the page on the left, what can be done on the right. The same place on every page. */
export function PageHead({ title, sub, children }: { title: React.ReactNode; sub?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <header className="mb-6 flex items-start justify-between gap-x-8 gap-y-4 max-lg:flex-wrap">
      <div className="min-w-0 max-lg:basis-full xl:min-w-[320px]">
        <h1 className="display text-2xl">{title}</h1>
        {sub ? <p className="mt-1 max-w-[72ch] text-ink-2">{sub}</p> : null}
      </div>
      {children ? <div className="flex shrink-0 flex-wrap items-center gap-2 max-lg:shrink">{children}</div> : null}
    </header>
  );
}

export function Section({ title, action, children, className = "", id }: { title?: React.ReactNode; action?: React.ReactNode; children: React.ReactNode; className?: string; id?: string }) {
  return (
    <section id={id} className={`card scroll-mt-24 p-5 max-md:p-4 ${className}`}>
      {title || action ? (
        <div className="mb-3 flex min-h-8 flex-wrap items-center justify-between gap-3">
          <h2 className="head text-lg">{title}</h2>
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
      <I size={20} className="mb-2 text-ink-3" />
      <p className="head text-lg">{title}</p>
      {text ? <p className="max-w-[46ch] text-ink-2">{text}</p> : null}
      {children ? <div className="mt-4 flex flex-wrap justify-center gap-2.5">{children}</div> : null}
    </div>
  );
}

/** Links that look like tabs or filters. The present one is marked for screen readers too. */
export function LinkTabs({ items, label, className = "" }: { items: { href: string; label: React.ReactNode; on: boolean; count?: number }[]; label: string; className?: string }) {
  return (
    <nav aria-label={label} className={`tabs ${className}`}>
      {items.map((x) => (
        <Link key={x.href} href={x.href} scroll={false} aria-current={x.on ? "page" : undefined} className="tab">
          {x.label}
          {x.count !== undefined ? <span className="num tnum">{x.count}</span> : null}
        </Link>
      ))}
    </nav>
  );
}

export const STATE_TONE: Record<SlotState, Tone> = { expired: "bad", soon: "warn", valid: "good", missing: "warn", absent: "plain", not_applicable: "plain" };
const STATE_COLOR: Record<SlotState, string> = { expired: "bg-bad-mark", soon: "bg-warn-mark", valid: "bg-good-mark", missing: "bg-warn-mark", absent: "bg-line-strong", not_applicable: "bg-good-mark" };

export const stateColor = (s: SlotState | ExpiryState) => STATE_COLOR[s];
