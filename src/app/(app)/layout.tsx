import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { getI18n } from "@/lib/i18n";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const { t, label } = await getI18n();
  const nav = [
    { href: "/", label: t.dashboard },
    { href: "/drivers", label: t.drivers },
    { href: "/documents", label: t.documents },
    { href: "/vehicles", label: t.vehicles },
    { href: "/payroll", label: t.payroll },
  ];
  return (
    <div className="flex min-h-screen">
      <aside className="hidden w-60 shrink-0 flex-col border-e border-slate-200 bg-white md:flex">
        <div className="px-5 py-5">
          <div className="text-base font-semibold text-teal-800">{t.appName}</div>
        </div>
        <nav className="flex-1 space-y-1 px-3">
          {nav.map((n) => (
            <Link key={n.href} href={n.href} className="block rounded-lg px-3 py-2 text-sm font-medium text-slate-700 hover:bg-teal-50 hover:text-teal-800">
              {n.label}
            </Link>
          ))}
        </nav>
        <div className="space-y-2 border-t border-slate-100 p-4 text-xs text-slate-500">
          <div className="font-medium text-slate-700">{user.name}</div>
          <div>{label(user.role)}</div>
          <div className="flex items-center justify-between">
            <a href="/lang" className="text-teal-700">{t.language}</a>
            <form action="/logout" method="post"><button className="text-slate-600 hover:text-red-700">{t.logout}</button></form>
          </div>
        </div>
      </aside>
      <div className="flex-1">
        <div className="flex items-center justify-between border-b border-slate-200 bg-white px-4 py-3 md:hidden">
          <span className="font-semibold text-teal-800">{t.appName}</span>
          <div className="flex gap-3 text-sm">{nav.map((n) => <Link key={n.href} href={n.href}>{n.label}</Link>)}</div>
        </div>
        <main className="mx-auto max-w-7xl p-4 md:p-8">{children}</main>
      </div>
    </div>
  );
}
