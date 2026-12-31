"use client";

import { changePasswordAction, saveMeAction } from "@/actions/me";
import { ActionForm, Submit, TextField } from "../form";
import { useI18n } from "../i18n";
import { TranslateIcon } from "../icons";
import { FileField } from "../photos";
import { ThemeChoice } from "../shell/theme";
import { Section } from "../ui";

export function MeForms({ name, email, phone, photoId }: { name: string; email: string | null; phone: string | null; photoId: string | null }) {
  const { t } = useI18n();
  const w = t.me;
  return (
    <>
      <Section title={w.details}>
        <ActionForm action={saveMeAction} className="grid gap-5">
          <div className="grid grid-cols-[148px_minmax(0,1fr)] gap-6 max-sm:grid-cols-1">
            <FileField name="photo" label={w.photo} text={t.common.addPhoto} pdf={false} currentId={photoId} className="aspect-[4/5] max-sm:w-36" />
            <div className="grid content-start gap-4">
              <TextField label={t.common.name} name="name" defaultValue={name} autoComplete="name" />
              <TextField label={t.common.phone} name="phone" type="tel" inputMode="tel" ltr defaultValue={phone ?? ""} hint={t.team.phoneHint} autoComplete="tel" />
              {email ? <p className="text-[14px] text-ink-2">{t.common.email}: <span className="num text-ink">{email}</span></p> : null}
            </div>
          </div>
          <Submit className="btn-primary w-fit">{t.common.save}</Submit>
        </ActionForm>
      </Section>
      <Section title={w.password}>
        <p className="-mt-2 mb-4 text-ink-2">{w.passwordText}</p>
        <ActionForm action={changePasswordAction} className="grid gap-4" onDone={() => document.querySelectorAll<HTMLInputElement>("input[type=password]").forEach((i) => { i.value = ""; })}>
          <TextField label={w.present} name="present" type="password" autoComplete="current-password" ltr />
          <TextField label={w.next} name="password" type="password" autoComplete="new-password" ltr />
          <Submit className="btn-plain w-fit">{w.passwordSubmit}</Submit>
        </ActionForm>
      </Section>
      <Section title={w.view}>
        <div className="grid max-w-[340px] gap-3">
          <a href="/lang" className="btn btn-plain justify-start"><TranslateIcon size={20} weight="duotone" />{t.shell.language}</a>
          <ThemeChoice />
        </div>
      </Section>
    </>
  );
}
