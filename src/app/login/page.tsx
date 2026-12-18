import { redirect } from "next/navigation";
import { getCurrentUser, login } from "@/lib/auth";
import { getI18n } from "@/lib/i18n";
import { Button, Field, Notice } from "@/components/ui";

async function loginAction(formData: FormData) {
  "use server";
  const ok = await login(String(formData.get("email") ?? ""), String(formData.get("password") ?? ""));
  redirect(ok ? "/" : "/login?error=1");
}

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  if (await getCurrentUser()) redirect("/");
  const { t } = await getI18n();
  const { error } = await searchParams;
  return (
    <main className="flex min-h-screen items-center justify-center p-6">
      <form action={loginAction} className="w-full max-w-sm space-y-4 rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
        <div>
          <h1 className="text-xl font-semibold">{t.appName}</h1>
          <p className="text-sm text-slate-500">{t.login}</p>
        </div>
        {error && <Notice tone="red">{t.loginFailed}</Notice>}
        <Field label={t.email} name="email" type="email" required />
        <Field label={t.password} name="password" type="password" required />
        <Button>{t.login}</Button>
        <a href="/lang" className="block text-center text-xs text-teal-700">{t.language}</a>
      </form>
    </main>
  );
}
