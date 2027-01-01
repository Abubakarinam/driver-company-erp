"use client";

import Link from "next/link";
import type { InboxItem } from "@/lib/inbox";
import { fill, fmtPeriod, plural, sar } from "@/lib/format";
import { useI18n } from "../i18n";
import { BellIcon, CalculatorIcon, ClockCounterClockwiseIcon, EnvelopeSimpleIcon, HandArrowDownIcon, IdentificationCardIcon, MoneyWavyIcon, UserCircleIcon, WarningIcon, type Icon } from "../icons";

/** One line for each thing that waits, and the page where it is answered. */
export function useInboxLine() {
  const { t, locale } = useI18n();
  return (x: InboxItem): { text: string; href: string; icon: Icon } => {
    const p = (v: string) => fmtPeriod(v, locale);
    switch (x.kind) {
      case "confirm": return { text: fill(t.cash.envelopeTitle, { name: x.from, period: p(x.period) }), href: "/cash", icon: EnvelopeSimpleIcon };
      case "request": return { text: fill(t.cash.requestTitle, { name: x.who, amount: sar(x.amount, locale) }), href: "/cash", icon: HandArrowDownIcon };
      case "rejected": return { text: fill(t.cash.rejectedNote, { name: x.who, note: x.note ?? "" }), href: "/cash", icon: WarningIcon };
      case "counted": return { text: fill(t.cash.countedBy, { name: x.who, amount: sar(x.counted, locale), period: p(x.period) }), href: `/cash?box=${x.boxId}`, icon: CalculatorIcon };
      case "late": return { text: fill(t.cash.lateMonth, { period: p(x.period) }), href: `/cash?box=${x.boxId}`, icon: ClockCounterClockwiseIcon };
      case "payroll": return { text: fill(t.home.payrollTitle, { period: p(x.period) }), href: `/payroll/${x.runId}`, icon: MoneyWavyIcon };
      case "papers": return { text: plural(t.home.papersTitle, x.count, locale), href: "/documents?show=expired", icon: IdentificationCardIcon };
      case "review": return { text: plural(t.home.reviewTitle, x.count, locale), href: "/drivers?show=review", icon: UserCircleIcon };
    }
  };
}

export function BellList({ items, onPick }: { items: InboxItem[]; onPick?: () => void }) {
  const { t } = useI18n();
  const line = useInboxLine();
  return (
    <div className="grid">
      <p className="head px-4 pt-3 pb-2 text-lg">{t.shell.bell}</p>
      {items.length ? items.map((x, i) => {
        const l = line(x);
        return (
          <Link key={i} role="menuitem" href={l.href} onClick={onPick} className="flex items-start gap-3 rounded-lg px-3 py-2.5 hover:bg-raised">
            <l.icon size={20} className="mt-0.5 shrink-0 text-ink-3" />
            <span className="leading-snug">{l.text}</span>
          </Link>
        );
      }) : <p className="px-4 pt-1 pb-5 text-ink-2">{t.shell.bellEmpty}</p>}
    </div>
  );
}

export const BellFace = ({ count }: { count: number }) => (
  <>
    <BellIcon size={18} />
    {count ? <span className="num tnum absolute end-0 top-0 grid min-w-4 place-items-center rounded-full bg-[#d3202f] px-1 text-[11px] leading-4 font-medium text-white">{count}</span> : null}
  </>
);
