"use client";

import { useState } from "react";
import { saveAccountAction, setAccountActiveAction, setPasswordAction } from "@/actions/team";
import { fill, sar } from "@/lib/format";
import { RIGHTS, ROLE_RIGHTS, type Right, type Role } from "@/lib/rights";
import { Avatar } from "../avatar";
import { Check, Choice, Field, SheetForm, TextField } from "../form";
import { useI18n } from "../i18n";
import {
  ArrowsClockwiseIcon, BriefcaseIcon, CheckIcon, DotsThreeIcon, EyeIcon, IdentificationCardIcon, KeyIcon, LockIcon, LockOpenIcon, PencilSimpleIcon, ShieldCheckIcon, SteeringWheelIcon, UserPlusIcon, VaultIcon, type Icon,
} from "../icons";
import { Menu, MenuItem, MenuLine } from "../menu";
import { FileField } from "../photos";
import { Chip } from "../ui";

export interface Account {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  phoneShown: string | null;
  role: Role;
  customRights: boolean;
  rights: Right[];
  locale: string;
  active: boolean;
  photoId: string | null;
  seen: string | null;
  holds: number;
  me: boolean;
}

export const ROLE_ICON: Record<Role, Icon> = {
  OWNER: ShieldCheckIcon, ADMIN: BriefcaseIcon, MANAGER: BriefcaseIcon, ACCOUNTANT: VaultIcon, SUPERVISOR: SteeringWheelIcon, DOCUMENTS: IdentificationCardIcon, VIEWER: EyeIcon,
};

const WORDS = ["amber", "apple", "atlas", "breeze", "bridge", "camel", "candle", "cedar", "cloud", "coral", "desert", "dune", "eagle", "falcon", "forest", "garden", "ginger", "harbor", "honey", "island", "jasmine", "kettle", "lemon", "lantern", "maple", "marble", "meadow", "mango", "olive", "orange", "palm", "pearl", "pepper", "planet", "rain", "river", "rocket", "saffron", "sail", "silver", "spring", "stone", "summer", "sunset", "tiger", "valley", "velvet", "winter"];

/** Easy to read out on the phone, hard to guess: three words and three digits. */
function newPassword() {
  const n = crypto.getRandomValues(new Uint32Array(4));
  return `${WORDS[n[0] % WORDS.length]}-${WORDS[n[1] % WORDS.length]}-${WORDS[n[2] % WORDS.length]}-${100 + (n[3] % 900)}`;
}

function PasswordField({ label, hint }: { label: string; hint: string }) {
  const { t } = useI18n();
  const [v, setV] = useState("");
  return (
    <Field label={label} hint={hint}>
      <span className="flex gap-2">
        <input name="password" value={v} onChange={(e) => setV(e.target.value)} className="input num" autoComplete="new-password" dir="ltr" spellCheck={false} />
        <button type="button" className="btn btn-plain shrink-0" onClick={() => setV(newPassword())}><ArrowsClockwiseIcon size={17} weight="bold" />{t.team.suggest}</button>
      </span>
    </Field>
  );
}

function AccountSheet({ a, open, onClose, isOwner }: { a?: Account; open: boolean; onClose: () => void; isOwner: boolean }) {
  const { t, locale } = useI18n();
  const w = t.team;
  const [role, setRole] = useState<Role>(a?.role ?? "ACCOUNTANT");
  const [custom, setCustom] = useState(a?.customRights ?? false);
  const [rights, setRights] = useState<Right[]>(a?.rights ?? ROLE_RIGHTS[a?.role ?? "ACCOUNTANT"]);
  const [lang, setLang] = useState<"en" | "ar">(a ? (a.locale === "ar" ? "ar" : "en") : locale);
  const roles: Role[] = [...(isOwner ? (["OWNER"] as Role[]) : []), a?.role === "ADMIN" ? "ADMIN" : "MANAGER", "ACCOUNTANT", "SUPERVISOR", "DOCUMENTS", "VIEWER"];
  const pickRole = (r: Role) => {
    setRole(r);
    if (!custom) setRights(ROLE_RIGHTS[r]);
  };
  return (
    <SheetForm open={open} onClose={onClose} wide title={a ? fill(w.editTitle, { name: a.name }) : w.createTitle} sub={w.createSub} action={saveAccountAction} submit={a ? t.common.save : w.createSubmit}>
      {a ? <input type="hidden" name="id" value={a.id} /> : null}
      <Choice
        name="role" label={w.which} columns={2} value={role} onChange={pickRole}
        options={roles.map((r) => ({ value: r, icon: ROLE_ICON[r], label: t.labels.role[r], hint: w.roleInfo[r] }))}
      />
      <div className="grid grid-cols-[minmax(0,1fr)_132px] gap-x-4 max-sm:grid-cols-1 max-sm:gap-y-4">
        <div className="grid content-start gap-4">
          <TextField label={w.fullName} name="name" defaultValue={a?.name} autoComplete="off" autoFocus={!a} />
          <TextField label={t.common.phone} name="phone" type="tel" inputMode="tel" defaultValue={a?.phoneShown ?? ""} placeholder="05X XXX XXXX" ltr hint={w.phoneHint} autoComplete="off" />
          <TextField label={t.common.email} name="email" type="email" defaultValue={a?.email ?? ""} ltr hint={w.emailHint} optional autoComplete="off" />
        </div>
        <FileField name="photo" label={t.drivers.photo} text={t.common.addPhoto} pdf={false} currentId={a?.photoId} className="aspect-[4/5] max-sm:w-32" />
      </div>
      {a ? null : <PasswordField label={w.firstPassword} hint={w.passwordHint} />}
      <Choice name="locale" label={w.language} value={lang} onChange={setLang} options={[{ value: "en", label: "English" }, { value: "ar", label: "العربية" }]} />
      {role === "OWNER" ? null : (
        <div className="rounded-[20px] bg-raised p-5">
          <Check name="customRights" checked={custom} onChange={(v) => { setCustom(v); if (!v) setRights(ROLE_RIGHTS[role]); }} label={w.custom} hint={w.customHint} />
          <div className="mt-3 grid grid-cols-2 gap-x-5 gap-y-1.5 border-t border-line pt-3 max-sm:grid-cols-1">
            {RIGHTS.map((r) => <Check key={r} name="rights" value={r} disabled={!custom} checked={rights.includes(r)} onChange={(v) => setRights((x) => (v ? [...x, r] : x.filter((y) => y !== r)))} label={w.rights[r]} />)}
          </div>
        </div>
      )}
    </SheetForm>
  );
}

type Open = { kind: "new" | "edit" | "password" | "block"; a?: Account; on: boolean; n: number };

/** Everybody who can sign in, with what each person may do written out. */
export function Accounts({ list, isOwner }: { list: Account[]; isOwner: boolean }) {
  const { t, locale } = useI18n();
  const [open, setOpen] = useState<Open | null>(null);
  const w = t.team;
  const show = (kind: Open["kind"], a?: Account) => setOpen((x) => ({ kind, a, on: true, n: (x?.n ?? 0) + 1 }));
  const p = { open: Boolean(open?.on), onClose: () => setOpen((x) => (x ? { ...x, on: false } : x)) };
  return (
    <>
      <div className="grid grid-cols-[repeat(auto-fill,minmax(316px,1fr))] gap-5 max-sm:grid-cols-1">
        {list.map((a) => {
          const I = ROLE_ICON[a.role];
          const editable = isOwner || a.role !== "OWNER";
          return (
            <article key={a.id} className={`card flex flex-col p-5 ${a.active ? "" : "opacity-70"}`}>
              <div className="flex items-start gap-4">
                <Avatar name={a.name} photoId={a.photoId} size={66} square />
                <div className="min-w-0 flex-1">
                  <h2 className="head truncate text-[18px]">{a.name}</h2>
                  <p className="mt-1 flex flex-wrap gap-1.5"><Chip tone="brand" icon={I}>{t.labels.role[a.role]}</Chip>{a.me ? <Chip>{w.you}</Chip> : null}{a.active ? null : <Chip tone="bad">{w.blocked}</Chip>}</p>
                </div>
                {editable ? (
                  <Menu label={`${t.common.more}: ${a.name}`} className="btn btn-quiet btn-icon btn-sm -me-1.5 -mt-1" button={<DotsThreeIcon size={22} weight="bold" />}>
                    <MenuItem icon={PencilSimpleIcon} onClick={() => show("edit", a)}>{t.common.edit}</MenuItem>
                    <MenuItem icon={KeyIcon} onClick={() => show("password", a)}>{w.newPassword}</MenuItem>
                    {a.me ? null : <><MenuLine /><MenuItem icon={a.active ? LockIcon : LockOpenIcon} tone={a.active ? "bad" : undefined} onClick={() => show("block", a)}>{a.active ? w.block : w.unblock}</MenuItem></>}
                  </Menu>
                ) : null}
              </div>
              <p className="mt-3.5 text-[14px] text-ink-2">{[a.email, a.phoneShown].filter(Boolean).map((x) => <span key={x} className="num block truncate">{x}</span>)}</p>
              <div className="mt-4 flex-1 border-t border-line pt-3.5">
                {a.role === "OWNER" ? <p className="flex items-center gap-2 font-[560]"><CheckIcon size={16} weight="bold" className="text-good-mark" />{w.everything}</p>
                : a.rights.some((r) => r !== "money.view") ? (
                  <ul className="grid gap-1 text-[14.5px]">{a.rights.map((r) => <li key={r} className="flex items-start gap-2"><CheckIcon size={16} weight="bold" className="mt-1 shrink-0 text-good-mark" />{w.rights[r]}</li>)}</ul>
                ) : <p className="flex items-center gap-2 text-ink-2"><EyeIcon size={18} />{w.onlyLook}</p>}
              </div>
              {a.holds ? <p className="mt-4 flex items-center gap-2.5 rounded-2xl bg-brand-soft px-4 py-2.5 font-[580] text-brand-text"><VaultIcon size={21} weight="fill" />{fill(w.holds, { amount: sar(a.holds, locale) })}</p> : null}
              <p className="mt-3.5 text-[13.5px] text-ink-3">{a.seen ? fill(w.seen, { when: a.seen }) : w.never}</p>
            </article>
          );
        })}
        <button type="button" onClick={() => show("new")} className="grid min-h-[220px] place-items-center content-center gap-2 rounded-card border-2 border-dashed border-line-strong text-center hover:border-brand-text hover:bg-surface">
          <span className="grid size-14 place-items-center rounded-[20px] bg-brand-soft text-brand-text"><UserPlusIcon size={29} weight="duotone" /></span>
          <span className="head text-[16.5px]">{w.new}</span>
        </button>
      </div>
      {open ? (
        <div key={open.n} className="contents">
          {open.kind === "new" || open.kind === "edit" ? <AccountSheet {...p} a={open.a} isOwner={isOwner} />
          : open.kind === "password" ? (
            <SheetForm {...p} box title={w.newPassword} sub={fill(w.newPasswordSub, { name: open.a!.name })} action={setPasswordAction} submit={w.newPasswordSubmit}>
              <input type="hidden" name="id" value={open.a!.id} />
              <PasswordField label={t.me.next} hint={w.passwordHint} />
            </SheetForm>
          ) : (
            <SheetForm {...p} box title={open.a!.active ? fill(w.blockAsk, { name: open.a!.name }) : w.unblock} sub={open.a!.active ? fill(w.blockText, { name: open.a!.name }) : open.a!.name} action={setAccountActiveAction} submit={open.a!.active ? w.block : w.unblock} submitClass={`${open.a!.active ? "btn-bad" : "btn-primary"} btn-lg`}>
              <input type="hidden" name="id" value={open.a!.id} />
              {open.a!.active ? null : <input type="hidden" name="active" value="1" />}
            </SheetForm>
          )}
        </div>
      ) : null}
    </>
  );
}

/** Every role next to every right, so an owner can choose the right role at one look. */
export function RoleTable() {
  const { t } = useI18n();
  const w = t.team;
  const roles: Role[] = ["OWNER", "MANAGER", "ACCOUNTANT", "SUPERVISOR", "DOCUMENTS", "VIEWER"];
  return (
    <section className="card mt-6 p-6 max-md:p-5">
      <h2 className="head text-[19px]">{w.rolesTitle}</h2>
      <p className="mt-1 mb-4 text-ink-2">{w.rolesText}</p>
      <div className="-mx-2 overflow-x-auto px-2">
        <table className="table min-w-[820px]">
          <thead>
            <tr><th><span className="sr-only">{w.canDo}</span></th>{roles.map((r) => { const I = ROLE_ICON[r]; return <th key={r} className="!text-center !text-ink"><I size={24} weight="duotone" className="mx-auto mb-1 text-brand-text" />{t.labels.role[r]}</th>; })}</tr>
          </thead>
          <tbody>
            {RIGHTS.map((r) => (
              <tr key={r}>
                <th scope="row" className="border-t border-line !py-2.5 !text-[14.5px] !font-[520] !text-ink">{w.rights[r]}</th>
                {roles.map((x) => <td key={x} className="!py-2.5 text-center">{ROLE_RIGHTS[x].includes(r) ? <CheckIcon size={18} weight="bold" aria-label={t.common.yes} className="mx-auto text-good-mark" /> : <span className="text-line-strong" aria-label={t.common.no}>–</span>}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
