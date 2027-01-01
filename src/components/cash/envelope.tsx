"use client";

import { useState, useTransition } from "react";
import { answerRequestAction, cancelHandoverAction, confirmCashAction, rejectCashAction } from "@/actions/cash";
import type { HandoverView } from "@/lib/cash/view";
import { fill, fmtMoment, fmtPeriod, sar } from "@/lib/format";
import { Avatar } from "../avatar";
import { NoteField, SheetForm } from "../form";
import { useI18n } from "../i18n";
import { CheckIcon } from "../icons";
import { BigMoney, Money, Say } from "../riyal";
import { QuickButton } from "../quick/provider";
import { useToast } from "../toast";
import { Chip } from "../ui";

export function RejectSheet({ h, open, onClose, onDone }: { h: HandoverView; open: boolean; onClose: () => void; onDone?: () => void }) {
  const { t } = useI18n();
  return (
    <SheetForm box open={open} onClose={onClose} title={t.cash.rejectTitle} sub={fill(t.cash.rejectText, { name: h.from ?? t.labels.role.MANAGER })} action={rejectCashAction} submit={t.cash.rejectSubmit} submitClass="btn-bad btn-lg" onDone={onDone}>
      <input type="hidden" name="handoverId" value={h.id} />
      <input type="hidden" name="from" value={h.from ?? t.labels.role.MANAGER} />
      <NoteField label={t.common.note} optional={false} name="reason" placeholder={t.cash.rejectPlaceholder} autoFocus />
    </SheetForm>
  );
}

/** Money that somebody gave me. It counts only after I say that I have it. */
function EnvelopeCard({ h, stamped, onStamped }: { h: HandoverView; stamped: boolean; onStamped: () => void }) {
  const { t, locale } = useI18n();
  const toast = useToast();
  const [pending, start] = useTransition();
  const [reject, setReject] = useState(false);
  return (
    <section className="flex flex-wrap items-center gap-x-8 gap-y-4 rounded-lg bg-brand-soft px-5 py-4 shadow-[0_0_0_1px_color-mix(in_oklab,var(--brand)_22%,transparent)]">
      <BigMoney value={h.amount} className="text-3xl max-sm:text-2xl" />
      <div className="min-w-[220px] flex-1">
        <h2 className="font-medium">{fill(t.cash.envelopeTitle, { name: h.from ?? "", period: fmtPeriod(h.period, locale) })}</h2>
        <p className="text-sm text-ink-2">{h.note ? <span dir="auto">{h.note}</span> : t.cash.envelopeText}</p>
      </div>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          disabled={pending}
          aria-disabled={stamped || undefined}
          className={`btn ${stamped ? "!bg-good !text-white !opacity-100" : "btn-primary"}`}
          onClick={() => start(async () => {
            const r = await confirmCashAction(h.id);
            if (!r.ok) return toast(r.error, true);
            onStamped();
            if (r.message) toast(r.message);
          })}
        >
          <CheckIcon weight="bold" />
          {stamped ? t.cash.stamp : t.cash.confirm}
        </button>
        {stamped ? null : <button type="button" className="btn btn-plain" onClick={() => setReject(true)}>{t.cash.wrong}</button>}
      </div>
      <RejectSheet h={h} open={reject} onClose={() => setReject(false)} />
    </section>
  );
}

/** Keeps the confirmed money on screen for a moment after the server has already counted it. */
export function Envelopes({ items }: { items: HandoverView[] }) {
  const [stamped, setStamped] = useState<HandoverView[]>([]);
  const list = [...stamped.map((h) => ({ h, done: true })), ...items.filter((h) => !stamped.some((s) => s.id === h.id)).map((h) => ({ h, done: false }))];
  if (!list.length) return null;
  return (
    <div className="mb-4 grid gap-3">
      {list.map(({ h, done }) => (
        <EnvelopeCard
          key={h.id}
          h={h}
          stamped={done}
          onStamped={() => {
            setStamped((l) => [...l, h]);
            setTimeout(() => setStamped((l) => l.filter((x) => x.id !== h.id)), 2600);
          }}
        />
      ))}
    </div>
  );
}

const Strip = ({ children }: { children: React.ReactNode }) => <div className="card flex flex-wrap items-center gap-x-3.5 gap-y-3 px-4 py-3">{children}</div>;

/** Somebody asked for cash. One press gives it. */
export function RequestCard({ h }: { h: HandoverView }) {
  const { t, locale } = useI18n();
  const toast = useToast();
  const [pending, start] = useTransition();
  const answer = (yes: boolean) => start(async () => {
    const fd = new FormData();
    fd.set("handoverId", h.id);
    fd.set("answer", yes ? "yes" : "no");
    fd.set("amount", String(h.amount));
    fd.set("name", h.to.name);
    const r = await answerRequestAction(fd);
    toast(r.ok ? (r.message ?? t.common.saved) : r.error, !r.ok);
  });
  return (
    <Strip>
      <Avatar name={h.to.name} photoId={h.to.photoId} size={32} />
      <div className="min-w-[180px] flex-1">
        <p className="font-medium"><Say>{fill(t.cash.requestTitle, { name: h.to.name, amount: sar(h.amount, locale) })}</Say></p>
        <p className="text-sm text-ink-2">{[h.note, fmtMoment(h.at, locale)].filter(Boolean).join(" · ")}</p>
      </div>
      <div className="flex gap-2 max-sm:w-full max-sm:[&>*]:flex-1">
        <button type="button" disabled={pending} className="btn btn-primary btn-sm" onClick={() => answer(true)}>{t.cash.requestApprove}</button>
        <button type="button" disabled={pending} className="btn btn-plain btn-sm" onClick={() => answer(false)}>{t.cash.requestDecline}</button>
      </div>
    </Strip>
  );
}

/** My own request that nobody answered yet, or money I gave that is not confirmed yet. */
export function WaitingCard({ h, mine }: { h: HandoverView; mine: boolean }) {
  const { t, locale } = useI18n();
  const toast = useToast();
  const [pending, start] = useTransition();
  return (
    <Strip>
      <Avatar name={h.to.name} photoId={h.to.photoId} size={32} />
      <div className="min-w-[180px] flex-1">
        <p className="font-medium"><Say>{mine ? fill(t.cash.requestMine, { amount: sar(h.amount, locale) }) : fill(t.cash.waitingFor, { name: h.to.name })}</Say></p>
        <p className="text-sm text-ink-2">{mine ? fmtMoment(h.at, locale) : <><Money value={h.amount} /> · {fmtMoment(h.at, locale)}</>}</p>
      </div>
      <button type="button" disabled={pending} className="btn btn-plain btn-sm" onClick={() => start(async () => {
        const r = await cancelHandoverAction(h.id);
        toast(r.ok ? (r.message ?? t.common.saved) : r.error, !r.ok);
      })}>{mine ? t.cash.requestWithdraw : t.cash.takeBack}</button>
    </Strip>
  );
}

/** The receiver sent the money back, so it has to be counted and given again. */
export function RejectedCard({ h }: { h: HandoverView }) {
  const { t, locale } = useI18n();
  return (
    <Strip>
      <Chip tone="bad">{t.cash.stampRejected}</Chip>
      <p className="min-w-[180px] flex-1 font-medium">{fill(t.cash.rejectedNote, { name: h.to.name, note: h.answerNote ?? "" })}<span className="block text-sm font-normal text-ink-2"><Money value={h.amount} /> · {fmtMoment(h.answeredAt ?? h.at, locale)}</span></p>
      <QuickButton q={{ kind: "giveCash", toUserId: h.to.id }} className="btn btn-plain btn-sm">{t.cash.give}</QuickButton>
    </Strip>
  );
}
