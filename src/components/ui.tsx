import Link from "next/link";
import type { ReactNode } from "react";

export function Card({ title, actions, children, className = "" }: { title?: ReactNode; actions?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`rounded-xl border border-slate-200 bg-white shadow-sm ${className}`}>
      {(title || actions) && (
        <header className="flex items-center justify-between gap-3 border-b border-slate-100 px-5 py-3">
          <h2 className="text-sm font-semibold text-slate-800">{title}</h2>
          <div className="flex gap-2">{actions}</div>
        </header>
      )}
      <div className="p-5">{children}</div>
    </section>
  );
}

export function Stat({ label, value, tone = "slate", href }: { label: string; value: ReactNode; tone?: "slate" | "red" | "amber" | "emerald"; href?: string }) {
  const tones = { slate: "text-slate-900", red: "text-red-700", amber: "text-amber-700", emerald: "text-emerald-700" };
  const inner = (
    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm transition hover:border-teal-300">
      <div className="text-xs font-medium text-slate-500">{label}</div>
      <div className={`mt-1 text-2xl font-semibold num ${tones[tone]}`}>{value}</div>
    </div>
  );
  return href ? <Link href={href}>{inner}</Link> : inner;
}

export function Badge({ children, className = "bg-slate-100 text-slate-700" }: { children: ReactNode; className?: string }) {
  return <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${className}`}>{children}</span>;
}

export const statusTone: Record<string, string> = {
  ACTIVE: "bg-emerald-100 text-emerald-800",
  ONBOARDING: "bg-sky-100 text-sky-800",
  ON_LEAVE: "bg-amber-100 text-amber-800",
  SUSPENDED: "bg-red-100 text-red-800",
  ABROAD: "bg-violet-100 text-violet-800",
  EXITED: "bg-slate-200 text-slate-700",
  DRAFT: "bg-slate-100 text-slate-700",
  POSTED: "bg-emerald-100 text-emerald-800",
  CANCELLED: "bg-slate-200 text-slate-600",
  APPROVED: "bg-sky-100 text-sky-800",
};

export function Button({ children, variant = "primary", type = "submit", name, value }: { children: ReactNode; variant?: "primary" | "secondary" | "danger"; type?: "submit" | "button"; name?: string; value?: string }) {
  const v = {
    primary: "bg-teal-700 text-white hover:bg-teal-800",
    secondary: "border border-slate-300 bg-white text-slate-800 hover:bg-slate-50",
    danger: "bg-red-600 text-white hover:bg-red-700",
  }[variant];
  return (
    <button type={type} name={name} value={value} className={`inline-flex items-center justify-center rounded-lg px-3.5 py-2 text-sm font-medium shadow-sm ${v}`}>
      {children}
    </button>
  );
}

export function LinkButton({ href, children, variant = "secondary" }: { href: string; children: ReactNode; variant?: "primary" | "secondary" }) {
  const v = variant === "primary" ? "bg-teal-700 text-white hover:bg-teal-800" : "border border-slate-300 bg-white text-slate-800 hover:bg-slate-50";
  return (
    <Link href={href} className={`inline-flex items-center rounded-lg px-3.5 py-2 text-sm font-medium shadow-sm ${v}`}>
      {children}
    </Link>
  );
}

const inputCls = "w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-100";

export function Field({ label, name, type = "text", defaultValue, required, placeholder, step, hint }: { label: string; name: string; type?: string; defaultValue?: string | number | null; required?: boolean; placeholder?: string; step?: string; hint?: string }) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-medium text-slate-600">{label}{required && <span className="text-red-600"> *</span>}</span>
      <input name={name} type={type} defaultValue={defaultValue ?? undefined} required={required} placeholder={placeholder} step={step} className={inputCls} />
      {hint && <span className="mt-1 block text-xs text-slate-500">{hint}</span>}
    </label>
  );
}

export function Select({ label, name, options, defaultValue, required }: { label: string; name: string; options: { value: string; label: string }[]; defaultValue?: string | null; required?: boolean }) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-medium text-slate-600">{label}{required && <span className="text-red-600"> *</span>}</span>
      <select name={name} defaultValue={defaultValue ?? undefined} required={required} className={inputCls}>
        {options.map((o) => (
          <option key={o.value} value={o.value}>{o.label}</option>
        ))}
      </select>
    </label>
  );
}

export function TextArea({ label, name, defaultValue }: { label: string; name: string; defaultValue?: string | null }) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-medium text-slate-600">{label}</span>
      <textarea name={name} defaultValue={defaultValue ?? undefined} rows={3} className={inputCls} />
    </label>
  );
}

export function Table({ head, children, empty }: { head: ReactNode[]; children: ReactNode; empty?: string }) {
  const hasRows = Array.isArray(children) ? children.length > 0 : Boolean(children);
  return (
    <div className="overflow-x-auto">
      <table className="min-w-full text-sm">
        <thead>
          <tr className="border-b border-slate-200 text-start text-xs font-medium uppercase tracking-wide text-slate-500">
            {head.map((h, i) => (
              <th key={i} className="px-3 py-2 text-start font-medium">{h}</th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">{children}</tbody>
      </table>
      {!hasRows && <p className="px-3 py-6 text-center text-sm text-slate-500">{empty ?? "—"}</p>}
    </div>
  );
}

export function Notice({ tone = "amber", children }: { tone?: "amber" | "red" | "emerald" | "sky"; children: ReactNode }) {
  const t = { amber: "border-amber-200 bg-amber-50 text-amber-900", red: "border-red-200 bg-red-50 text-red-900", emerald: "border-emerald-200 bg-emerald-50 text-emerald-900", sky: "border-sky-200 bg-sky-50 text-sky-900" }[tone];
  return <div className={`rounded-lg border px-4 py-3 text-sm ${t}`}>{children}</div>;
}
