"use client";

import { unstable_rethrow } from "next/navigation";
import { createContext, useContext, useEffect, useRef, useState, useTransition } from "react";
import type { Result } from "@/lib/actions";
import { fmtNumber, parseAmount } from "@/lib/format";
import { useI18n } from "./i18n";
import { CheckIcon, WarningCircleIcon, type Icon } from "./icons";
import { Riyal } from "./riyal";
import { Sheet } from "./sheet";
import { useToast } from "./toast";

export type Action = (fd: FormData) => Promise<Result<unknown>>;

const FormCtx = createContext<{ pending: boolean }>({ pending: false });
export const useFormState = () => useContext(FormCtx);

interface FormProps {
  action: Action;
  onDone?: (r: { message?: string; data?: unknown }) => void;
  children: React.ReactNode;
  className?: string;
  footer?: React.ReactNode;
}

/** An online server refuses a form above about 4.5 MB without any answer, so it is checked before sending. */
const MAX_SEND = process.env.NEXT_PUBLIC_LIGHT_PHOTOS === "1" ? 4 * 1024 * 1024 : Infinity;

/** Sends a form to the server. What was typed stays in place when something was not accepted. */
export function ActionForm({ action, onDone, children, className = "", footer }: FormProps) {
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const toast = useToast();
  const { t } = useI18n();
  const box = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (error) box.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [error]);

  return (
    <FormCtx.Provider value={{ pending }}>
      <form
        noValidate
        className={className}
        onSubmit={(e) => {
          e.preventDefault();
          e.stopPropagation();
          if (pending) return;
          const fd = new FormData(e.currentTarget, (e.nativeEvent as SubmitEvent).submitter as HTMLElement | null);
          if ([...fd.values()].reduce((n, v) => n + (v instanceof File ? v.size : 0), 0) > MAX_SEND) return setError(t.errors.tooHeavy);
          setError(null);
          start(async () => {
            let r: Awaited<ReturnType<Action>>;
            try {
              r = await action(fd);
            } catch (e) {
              unstable_rethrow(e); // a page change after saving comes through here too
              return setError(t.errors.noAnswer);
            }
            if (!r.ok) return setError(r.error);
            if (r.message) toast(r.message);
            onDone?.(r);
          });
        }}
      >
        {children}
        {error ? (
          <p ref={box} role="alert" className="flex items-start gap-2.5 rounded-2xl bg-bad-soft px-4 py-3 font-medium text-bad max-sm:mx-0">
            <WarningCircleIcon size={21} weight="fill" className="mt-0.5 shrink-0" />
            <span>{error}</span>
          </p>
        ) : null}
        {footer}
      </form>
    </FormCtx.Provider>
  );
}

export function Submit({ children, className = "btn-primary btn-lg", icon: I, name, value, disabled }: { children: React.ReactNode; className?: string; icon?: Icon; name?: string; value?: string; disabled?: boolean }) {
  const { pending } = useFormState();
  const { t } = useI18n();
  return (
    <button type="submit" name={name} value={value} disabled={pending || disabled} aria-busy={pending} className={`btn ${className}`}>
      {I ? <I size={20} weight="bold" /> : null}
      {pending ? t.common.saving : children}
    </button>
  );
}

/** A panel with a form in it. The button at the bottom says exactly what will happen. */
export function SheetForm({
  open, onClose, title, sub, wide, box, action, onDone, submit, submitClass = "btn-primary btn-lg", extra, children,
}: {
  open: boolean; onClose: () => void; title: React.ReactNode; sub?: React.ReactNode; wide?: boolean; box?: boolean; action: Action;
  onDone?: FormProps["onDone"]; submit: React.ReactNode; submitClass?: string; extra?: React.ReactNode; children?: React.ReactNode;
}) {
  return (
    <Sheet open={open} onClose={onClose} title={title} sub={sub} wide={wide} box={box}>
      <ActionForm
        action={action}
        onDone={(r) => {
          onClose();
          onDone?.(r);
        }}
        className="flex min-h-0 flex-1 flex-col"
        footer={
          <div className={`flex shrink-0 items-center gap-3 px-7 pt-4 pb-6 max-sm:px-5 max-sm:pb-[max(20px,env(safe-area-inset-bottom))] ${box ? "" : "border-t border-line"}`}>
            {extra}
            <Submit className={`${submitClass} min-w-0 flex-1 whitespace-normal`}>{submit}</Submit>
          </div>
        }
      >
        {children ? <div className="grid min-h-0 flex-1 content-start gap-5 overflow-y-auto overscroll-contain px-7 pt-1 pb-6 max-sm:px-5">{children}</div> : null}
      </ActionForm>
    </Sheet>
  );
}

// ─── Fields ─────────────────────────────────────────────────────────────────

export function Field({ label, hint, optional, children, className = "" }: { label: React.ReactNode; hint?: React.ReactNode; optional?: boolean; children: React.ReactNode; className?: string }) {
  const { t } = useI18n();
  return (
    <label className={`field ${className}`}>
      <span>
        {label}
        {optional ? <span className="font-normal text-ink-3"> ({t.common.optional})</span> : null}
      </span>
      {children}
      {hint ? <span className="text-[13px] text-ink-3">{hint}</span> : null}
    </label>
  );
}

type InputProps = React.InputHTMLAttributes<HTMLInputElement>;

export function TextField({ label, hint, optional, className, ltr, ...input }: InputProps & { label: React.ReactNode; hint?: React.ReactNode; optional?: boolean; ltr?: boolean }) {
  return (
    <Field label={label} hint={hint} optional={optional} className={className}>
      <input {...input} dir={ltr ? "ltr" : input.dir} className={`input ${ltr ? "tnum rtl:text-end" : ""}`} />
    </Field>
  );
}

export function SelectField({ label, hint, optional, options, className, empty, ...select }: React.SelectHTMLAttributes<HTMLSelectElement> & {
  label: React.ReactNode; hint?: React.ReactNode; optional?: boolean; options: { value: string; label: string }[]; empty?: string;
}) {
  return (
    <Field label={label} hint={hint} optional={optional} className={className}>
      <select {...select} className="input">
        {empty !== undefined ? <option value="">{empty}</option> : null}
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </Field>
  );
}

export function NoteField({ label, optional = true, ...area }: React.TextareaHTMLAttributes<HTMLTextAreaElement> & { label: React.ReactNode; optional?: boolean }) {
  return (
    <Field label={label} optional={optional}>
      <textarea rows={2} {...area} className="input" />
    </Field>
  );
}

const QUICK_AMOUNTS = [50, 100, 200, 500];

/** The amount comes first and is the biggest thing in the form. The usual amounts need one press. */
export function AmountField({ value, onChange, name = "amount", label, quick = QUICK_AMOUNTS, autoFocus = true }: {
  value: string; onChange: (v: string) => void; name?: string; label?: string; quick?: number[]; autoFocus?: boolean;
}) {
  const { t } = useI18n();
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (autoFocus && window.matchMedia("(pointer: fine)").matches) ref.current?.focus();
  }, [autoFocus]);
  return (
    <div className="grid gap-3">
      <label className="group rounded-[20px] bg-raised px-5 pt-3 pb-3.5 shadow-[inset_0_0_0_1px_var(--line)] focus-within:bg-surface focus-within:shadow-[inset_0_0_0_2px_var(--brand-text)]">
        <span className="field-label">{label ?? t.common.amount}</span>
        <span dir="ltr" className="mt-0.5 flex items-center gap-2.5 rtl:justify-end">
          <Riyal className="!size-8 text-ink-3" />
          <input
            ref={ref}
            name={name}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            inputMode="decimal"
            autoComplete="off"
            placeholder="0"
            className="display w-full min-w-0 bg-transparent text-[44px] outline-none placeholder:text-line-strong"
          />
        </span>
      </label>
      {quick.length ? (
        <div className="grid grid-cols-4 gap-2">
          {quick.map((q) => (
            <button key={q} type="button" onClick={() => onChange(String(q))} aria-pressed={parseAmount(value) === q} className="btn btn-plain num px-2 aria-pressed:bg-ink aria-pressed:text-surface aria-pressed:shadow-none">
              {fmtNumber(q)}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}

/** Big buttons for picking one of a few things. */
export function Choice<T extends string>({ name, label, options, value, onChange, columns }: {
  name: string; label?: React.ReactNode; options: { value: T; label: React.ReactNode; hint?: React.ReactNode; icon?: Icon; tone?: "good" | "warn" | "bad" }[]; value: T; onChange: (v: T) => void; columns?: number;
}) {
  const color = { good: "text-good", warn: "text-warn", bad: "text-bad" };
  const cols = columns ?? options.length;
  // On a phone three buttons side by side are narrow, so the drawing goes above the word.
  const tight = cols > 2 ? "max-sm:flex-col max-sm:items-start max-sm:justify-center max-sm:gap-1.5 max-sm:px-2.5 max-sm:text-[14px]" : "";
  return (
    <fieldset className="grid gap-1.5">
      {label ? <legend className="field-label mb-1.5">{label}</legend> : null}
      <div className="grid grid-cols-[repeat(var(--cols),minmax(0,1fr))] gap-2 max-sm:grid-cols-[repeat(var(--cols-s),minmax(0,1fr))]" style={{ "--cols": cols, "--cols-s": Math.min(cols, 3) } as React.CSSProperties}>
        {options.map((o) => {
          const on = value === o.value;
          return (
            <label
              key={o.value}
              className={`relative flex min-h-[52px] items-center gap-2.5 rounded-2xl px-3.5 py-2.5 transition-shadow has-focus-visible:outline-[2.5px] has-focus-visible:outline-offset-2 has-focus-visible:outline-brand-text ${tight} ${on ? "bg-brand-soft shadow-[inset_0_0_0_2px_var(--brand-text)]" : "bg-raised shadow-[inset_0_0_0_1px_var(--line)] hover:shadow-[inset_0_0_0_1px_var(--line-strong)]"}`}
            >
              <input type="radio" name={name} value={o.value} checked={on} onChange={() => onChange(o.value)} className="sr-only" />
              {o.icon ? <o.icon size={24} weight="duotone" className={`shrink-0 ${o.tone ? color[o.tone] : on ? "text-brand-text" : "text-ink-3"}`} /> : null}
              <span className="min-w-0">
                <span className="block leading-tight font-[590]">{o.label}</span>
                {o.hint ? <span className="mt-0.5 block text-[13px] leading-snug text-ink-2">{o.hint}</span> : null}
              </span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

export function Check({ name, label, hint, defaultChecked, checked, onChange, value = "1", disabled }: { name?: string; label: React.ReactNode; hint?: React.ReactNode; defaultChecked?: boolean; checked?: boolean; onChange?: (v: boolean) => void; value?: string; disabled?: boolean }) {
  return (
    <label className={`flex items-start gap-3 rounded-2xl py-1 ${disabled ? "opacity-50" : ""}`}>
      <span className="relative mt-0.5 grid size-6 shrink-0 place-items-center">
        <input
          type="checkbox"
          name={name}
          value={value}
          defaultChecked={defaultChecked}
          checked={checked}
          disabled={disabled}
          onChange={onChange ? (e) => onChange(e.target.checked) : undefined}
          className="peer col-start-1 row-start-1 size-6 appearance-none rounded-lg bg-raised shadow-[inset_0_0_0_1.5px_var(--line-strong)] checked:bg-brand checked:shadow-none"
        />
        <CheckIcon size={15} weight="bold" className="pointer-events-none col-start-1 row-start-1 hidden text-white peer-checked:block" />
      </span>
      <span>
        <span className="block leading-snug font-[560]">{label}</span>
        {hint ? <span className="block text-[13.5px] text-ink-2">{hint}</span> : null}
      </span>
    </label>
  );
}
