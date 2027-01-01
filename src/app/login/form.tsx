"use client";

import { useState, useTransition } from "react";
import { demoLoginAction, loginAction } from "@/actions/session";
import { ActionForm, Submit, TextField } from "@/components/form";
import { useI18n } from "@/components/i18n";
import { EyeIcon, EyeSlashIcon } from "@/components/icons";
import { useToast } from "@/components/toast";

/** A full page load after signing in, so the language, colours and menu of the account apply at once. */
const enter = () => window.location.assign("/");

export function LoginForm() {
  const { t } = useI18n();
  const [show, setShow] = useState(false);
  return (
    <ActionForm action={loginAction} onDone={enter} className="grid gap-4" footer={<Submit className="btn-primary btn-lg mt-1 w-full">{t.login.submit}</Submit>}>
      <TextField ltr label={t.login.identifier} name="identifier" autoComplete="username" autoCapitalize="none" spellCheck={false} required autoFocus />
      <div className="relative">
        <TextField ltr label={t.login.password} name="password" type={show ? "text" : "password"} autoComplete="current-password" required />
        <button type="button" onClick={() => setShow((v) => !v)} aria-label={show ? t.login.hide : t.login.show} className="btn btn-quiet btn-icon btn-sm absolute end-1 bottom-1 rtl:start-1 rtl:end-auto">
          {show ? <EyeSlashIcon size={18} /> : <EyeIcon size={18} />}
        </button>
      </div>
    </ActionForm>
  );
}

export function DemoButtons({ users }: { users: { id: string; name: string; role: string }[] }) {
  const [pending, start] = useTransition();
  const toast = useToast();
  return (
    <div className="grid divide-y divide-line rounded-md shadow-[inset_0_0_0_1px_var(--line)]">
      {users.map((u) => (
        <button
          key={u.id}
          type="button"
          disabled={pending}
          onClick={() => start(async () => {
            const r = await demoLoginAction(u.id);
            if (r.ok) enter();
            else toast(r.error, true);
          })}
          className="flex min-h-10 items-center justify-between gap-4 px-3 text-start transition-colors hover:bg-raised disabled:opacity-60"
        >
          <span className="font-medium">{u.role}</span>
          <span className="truncate text-sm text-ink-2">{u.name}</span>
        </button>
      ))}
    </div>
  );
}
