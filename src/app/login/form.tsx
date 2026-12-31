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
        <button type="button" onClick={() => setShow((v) => !v)} aria-label={show ? t.login.hide : t.login.show} className="btn btn-quiet btn-icon btn-sm absolute end-[5px] bottom-[5px] rtl:start-[5px] rtl:end-auto">
          {show ? <EyeSlashIcon size={20} /> : <EyeIcon size={20} />}
        </button>
      </div>
    </ActionForm>
  );
}

export function DemoButtons({ users }: { users: { id: string; name: string; role: string }[] }) {
  const [pending, start] = useTransition();
  const toast = useToast();
  return (
    <div className="grid grid-cols-2 gap-2">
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
          className="rounded-2xl bg-raised px-4 py-2.5 text-start shadow-[inset_0_0_0_1px_var(--line)] transition-colors hover:bg-brand-soft disabled:opacity-60"
        >
          <span className="block leading-snug font-[620]">{u.role}</span>
          <span className="block truncate text-[13px] text-ink-2">{u.name}</span>
        </button>
      ))}
    </div>
  );
}
