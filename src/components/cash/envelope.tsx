"use client";

import { useState, useTransition } from "react";
import { answerRequestAction, cancelHandoverAction, confirmCashAction, rejectCashAction } from "@/actions/cash";
import type { HandoverView } from "@/lib/cash/view";
import { fill, fmtMoment, fmtPeriod, fmtShortMoney, sar } from "@/lib/format";
import { Avatar } from "../avatar";
import { NoteField, SheetForm } from "../form";
import { useI18n } from "../i18n";
import { ChatCircleTextIcon, CheckIcon, StampIcon } from "../icons";
import { BigMoney, Money } from "../riyal";
import { QuickButton } from "../quick/provider";
import { useToast } from "../toast";
import { Stamp } from "./stamp";

/** The envelope the money comes in: notes looking out at the top, a label on the front, room for the stamp. */
function EnvelopeArt({ children, thud }: { children: React.ReactNode; thud: boolean }) {
  const note = (x: number, y: number, r: number, c: [string, string, string], n: string) => (
    <g transform={`translate(${x} ${y}) rotate(${r})`}>
      <rect width="262" height="124" rx="9" fill={c[0]} />
      <rect x="8" y="8" width="246" height="108" rx="6" fill="none" stroke={c[1]} strokeWidth="2.4" />
      <circle cx="131" cy="60" r="31" fill={c[1]} opacity=".32" />
      <path d="M22 96C70 74 190 74 240 96" stroke={c[1]} strokeWidth="2" fill="none" opacity=".7" />
      <text x="24" y="45" fontSize="30" fontWeight="720" fill={c[2]}>{n}</text>
      <text x="238" y="45" fontSize="30" fontWeight="720" fill={c[2]} textAnchor="end">{n}</text>
    </g>
  );
  return (
    <div className={`relative mx-auto w-full max-w-[430px] ${thud ? "thud" : ""}`} dir="ltr">
      <svg viewBox="0 0 460 330" aria-hidden className="block w-full" style={{ fontFamily: "var(--font-sans)" }}>
        <defs>
          <linearGradient id="kraft" x1="0" y1="0" x2="0" y2="1"><stop stopColor="#efd3a3" /><stop offset="1" stopColor="#dcb67b" /></linearGradient>
          <linearGradient id="flap" x1="0" y1="0" x2="0" y2="1"><stop stopColor="#c99f63" /><stop offset="1" stopColor="#b98d52" /></linearGradient>
        </defs>
        <ellipse cx="230" cy="316" rx="196" ry="11" fill="#000" opacity=".13" />
        <path d="M32 118L214 20C224 14 236 14 246 20L428 118Z" fill="url(#flap)" />
        <path d="M28 118H432V290A18 18 0 0 1 414 308H46A18 18 0 0 1 28 290Z" fill="#a97f46" />
        {note(104, 36, -5, ["#e3ecf7", "#4d74b3", "#294c87"], "500")}
        {note(96, 62, 3.5, ["#f8e2dd", "#c0594d", "#8e3329"], "100")}
        {note(92, 84, -1.5, ["#def0e3", "#4b8f69", "#2a6646"], "50")}
        <path d="M28 122L206 206C221 213 239 213 254 206L432 122V290A18 18 0 0 1 414 308H46A18 18 0 0 1 28 290Z" fill="url(#kraft)" />
        <path d="M28 122L206 206C221 213 239 213 254 206L432 122" fill="none" stroke="#b98f55" strokeWidth="2.4" />
        <path d="M34 300L186 214M426 300L274 214" stroke="#c79f67" strokeWidth="2" />
      </svg>
      <div className="absolute inset-x-[11%] top-[66%] bottom-[9%] flex items-center justify-between gap-3">{children}</div>
    </div>
  );
}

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

/** "I received it": the stamp lands on the envelope, and only then the money counts. */
function EnvelopeCard({ h, stamped, onStamped }: { h: HandoverView; stamped: boolean; onStamped: () => void }) {
  const { t, locale } = useI18n();
  const toast = useToast();
  const [pending, start] = useTransition();
  const [reject, setReject] = useState(false);
  return (
    <section className={`card grid items-center gap-x-10 gap-y-5 overflow-hidden p-8 transition-opacity duration-500 max-md:p-5 md:grid-cols-[minmax(300px,430px)_1fr] ${stamped ? "" : "rise"}`} style={{ background: "linear-gradient(115deg, var(--brand-soft), var(--surface) 62%)" }}>
      <EnvelopeArt thud={stamped}>
        <span dir="auto" className="-rotate-2 rounded-[7px] bg-[#fffdf7] px-3.5 py-2 leading-tight text-[#23262c] shadow-[0_2px_5px_rgb(80_50_10/0.28)]">
          <span className="block text-[13px] font-[560] text-[#5c616b]">{fmtPeriod(h.period, locale)}</span>
          <span className="num tnum block text-[19px] font-[720]">{fmtShortMoney(h.amount)}</span>
        </span>
        {stamped ? <span dir="auto"><Stamp land size="lg" text={t.cash.stamp} sub={new Date().toLocaleDateString("en-CA")} className="!text-[#0a6b42]" /></span> : null}
      </EnvelopeArt>
      <div className="min-w-0">
        <h2 className="display text-[26px] max-md:text-[23px]">{fill(t.cash.envelopeTitle, { name: h.from ?? "", period: fmtPeriod(h.period, locale) })}</h2>
        <BigMoney value={h.amount} className="mt-3 text-[56px] max-md:text-[44px]" />
        {h.note ? <p className="mt-3 flex items-start gap-2 text-ink-2"><ChatCircleTextIcon size={20} weight="duotone" className="mt-0.5 shrink-0" /><span dir="auto">{h.note}</span></p> : null}
        <p className="mt-3 max-w-[52ch] text-ink-2">{t.cash.envelopeText}</p>
        <div className="mt-6 flex flex-wrap gap-2.5">
          <button
            type="button"
            disabled={pending || stamped}
            className="btn btn-primary btn-lg"
            onClick={() => start(async () => {
              const r = await confirmCashAction(h.id);
              if (!r.ok) return toast(r.error, true);
              onStamped();
              if (r.message) setTimeout(() => toast(r.message!), 700);
            })}
          >
            {stamped ? <CheckIcon size={21} weight="bold" /> : <StampIcon size={22} weight="fill" />}
            {t.cash.confirm}
          </button>
          {stamped ? null : <button type="button" className="btn btn-lg btn-quiet" onClick={() => setReject(true)}>{t.cash.wrong}</button>}
        </div>
      </div>
      <RejectSheet h={h} open={reject} onClose={() => setReject(false)} />
    </section>
  );
}

/** Keeps a stamped envelope on screen for a moment after the server has already counted the money. */
export function Envelopes({ items }: { items: HandoverView[] }) {
  const [stamped, setStamped] = useState<HandoverView[]>([]);
  const list = [...stamped.map((h) => ({ h, done: true })), ...items.filter((h) => !stamped.some((s) => s.id === h.id)).map((h) => ({ h, done: false }))];
  if (!list.length) return null;
  return (
    <div className="mb-5 grid gap-5">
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

const Strip = ({ children }: { children: React.ReactNode }) => <div className="card flex flex-wrap items-center gap-x-4 gap-y-3 px-5 py-4">{children}</div>;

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
      <Avatar name={h.to.name} photoId={h.to.photoId} size={52} />
      <div className="min-w-[180px] flex-1">
        <p className="head text-[17px]">{fill(t.cash.requestTitle, { name: h.to.name, amount: sar(h.amount, locale) })}</p>
        <p className="text-ink-2">{[h.note, fmtMoment(h.at, locale)].filter(Boolean).join(" · ")}</p>
      </div>
      <div className="flex gap-2 max-sm:w-full max-sm:[&>*]:flex-1">
        <button type="button" disabled={pending} className="btn btn-primary" onClick={() => answer(true)}>{t.cash.requestApprove}</button>
        <button type="button" disabled={pending} className="btn btn-plain" onClick={() => answer(false)}>{t.cash.requestDecline}</button>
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
      <Stamp text={t.cash.stampWaiting} tone="wait" size="md" className="mx-1" />
      <div className="min-w-[180px] flex-1">
        <p className="head text-[16px]">{mine ? fill(t.cash.requestMine, { amount: sar(h.amount, locale) }) : fill(t.cash.waitingFor, { name: h.to.name })}</p>
        <p className="text-ink-2">{mine ? fmtMoment(h.at, locale) : <><Money value={h.amount} /> · {fmtMoment(h.at, locale)}</>}</p>
      </div>
      <button type="button" disabled={pending} className="btn btn-plain" onClick={() => start(async () => {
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
      <Stamp text={t.cash.stampRejected} tone="bad" className="mx-1" />
      <p className="min-w-[180px] flex-1 font-[590]">{fill(t.cash.rejectedNote, { name: h.to.name, note: h.answerNote ?? "" })}<span className="block text-[14px] font-normal text-ink-2"><Money value={h.amount} /> · {fmtMoment(h.answeredAt ?? h.at, locale)}</span></p>
      <QuickButton q={{ kind: "giveCash", toUserId: h.to.id }} className="btn btn-plain">{t.cash.give}</QuickButton>
    </Strip>
  );
}
