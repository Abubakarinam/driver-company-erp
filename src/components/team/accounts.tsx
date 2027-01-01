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
import { Say } from "../riyal";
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
        <button type="button" className="btn btn-plain shrink-0" onClick={() => setV(newPassword())}><ArrowsClockwiseIcon size={16} weight="bold" />{t.team.suggest}</button>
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
        <div className="rounded-lg bg-raised p-5">
          <Check name="customRights" checked={custom} onChange={(v) => { setCustom(v); if (!v) setRights(ROLE_RIGHTS[role]); }} label={w.custom} hint={w.customHint} />
          <div className="mt-3 grid grid-cols-2 gap-x-5 gap-y-1.5 border-t border-line pt-3 max-sm:grid-cols-1">
            {RIGHTS.map((r) => <Check key={r} name="rights" value={r} disabled={!custom} checked={rights.includes(r)} onChange={(v) => setRights((x) => (v ? [...x, r] : x.filter((y) => y !== r)))} label={w.rights[r]} />)}
          </div>
        </div>
      )}
    </SheetForm>
  );
}

type Open = { kind: "edit" | "password" | "block"; a?: Account; on: boolean; n: number };

/** The button at the top of the page, with its own form. */
export function NewAccount({ isOwner }: { isOwner: boolean }) {
  const { t } = useI18n();
  const [open, setOpen] = useState({ on: false, n: 0 });
  return (
    <>
      <button type="button" onClick={() => setOpen((x) => ({ on: true, n: x.n + 1 }))} className="btn btn-primary"><UserPlusIcon size={18} />{t.team.new}</button>
      {open.n ? <AccountSheet key={open.n} open={open.on} onClose={() => setOpen((x) => ({ ...x, on: false }))} isOwner={isOwner} /> : null}
    </>
  );
}

/** Everybody who can sign in, with what each person may do written out. */
export function Accounts({ list, isOwner }: { list: Account[]; isOwner: boolean }) {
  const { t, locale } = useI18n();
  const [open, setOpen] = useState<Open | null>(null);
  const w = t.team;
  const show = (kind: Open["kind"], a?: Account) => setOpen((x) => ({ kind, a, on: true, n: (x?.n ?? 0) + 1 }));
  const p = { open: Boolean(open?.on), onClose: () => setOpen((x) => (x ? { ...x, on: false } : x)) };
  return (
    <>
      <section className="card">
        <div aria-hidden className="grid gap-x-6 rounded-t-lg border-b border-line bg-canvas px-5 py-2 text-sm text-ink-2 max-lg:hidden lg:grid-cols-[minmax(0,1.1fr)_190px_minmax(0,1.5fr)_120px_36px]"><span>{w.who}</span><span>{w.role}</span><span>{w.canDo}</span><span>{w.lastSeen}</span></div>
        <ul className="divide-y divide-line">
          {list.map((a) => {
            const editable = isOwner || a.role !== "OWNER";
            const rights = a.role === "OWNER" || !a.customRights ? w.roleInfo[a.role] : a.rights.some((r) => r !== "money.view")
              ? a.rights.map((r, i) => (locale === "en" && i ? w.rights[r][0].toLowerCase() + w.rights[r].slice(1) : w.rights[r])).join(locale === "ar" ? "، " : ", ") : w.onlyLook;
            return (
              <li key={a.id} className={`grid items-center gap-x-6 gap-y-1.5 px-5 py-3 max-lg:grid-cols-[minmax(0,1fr)_auto] lg:grid-cols-[minmax(0,1.1fr)_190px_minmax(0,1.5fr)_120px_36px] ${a.active ? "" : "opacity-65"}`}>
                <div className="flex min-w-0 items-center gap-3">
                  <Avatar name={a.name} photoId={a.photoId} size={36} />
                  <div className="min-w-0 leading-snug">
                    <h3 className="flex items-center gap-2 font-medium"><span className="truncate">{a.name}</span>{a.me ? <span className="text-sm font-normal text-ink-3">{w.you}</span> : null}{a.active ? null : <Chip tone="bad">{w.blocked}</Chip>}</h3>
                    <span className="num block truncate text-sm text-ink-2">{a.email ?? a.phoneShown}</span>
                  </div>
                </div>
                <p className="max-lg:order-3 max-lg:col-span-2">{t.labels.role[a.role]}{a.holds ? <span className="block text-sm font-normal text-ink-2"><Say>{fill(w.holds, { amount: sar(a.holds, locale) })}</Say></span> : null}</p>
                <p className="text-sm text-ink-2 max-lg:order-4 max-lg:col-span-2">{rights}</p>
                <p className="text-sm text-ink-3 max-lg:order-5 max-lg:col-span-2">{a.seen ? a.seen : w.never}</p>
                {editable ? (
                  <Menu label={`${t.common.more}: ${a.name}`} className="btn btn-quiet btn-icon btn-sm max-lg:order-2" button={<DotsThreeIcon size={18} weight="bold" />}>
                    <MenuItem icon={PencilSimpleIcon} onClick={() => show("edit", a)}>{t.common.edit}</MenuItem>
                    <MenuItem icon={KeyIcon} onClick={() => show("password", a)}>{w.newPassword}</MenuItem>
                    {a.me ? null : <><MenuLine /><MenuItem icon={a.active ? LockIcon : LockOpenIcon} tone={a.active ? "bad" : undefined} onClick={() => show("block", a)}>{a.active ? w.block : w.unblock}</MenuItem></>}
                  </Menu>
                ) : <span className="max-lg:order-2" />}
              </li>
            );
          })}
        </ul>
      </section>
      {open ? (
        <div key={open.n} className="contents">
          {open.kind === "edit" ? <AccountSheet {...p} a={open.a} isOwner={isOwner} />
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
    <section className="card mt-8 p-5">
      <h2 className="head text-lg">{w.rolesTitle}</h2>
      <p className="mt-1 mb-4 text-sm text-ink-2">{w.rolesText}</p>
      <div className="-mx-5 -mb-5 overflow-x-auto">
        <table className="table min-w-[820px]">
          <thead>
            <tr><th><span className="sr-only">{w.canDo}</span></th>{roles.map((r) => <th key={r} className="!text-center !text-ink">{t.labels.role[r]}</th>)}</tr>
          </thead>
          <tbody>
            {RIGHTS.map((r) => (
              <tr key={r}>
                <th scope="row" className="border-t border-line !bg-transparent !py-2.5 !font-normal !text-ink">{w.rights[r]}</th>
                {roles.map((x) => <td key={x} className="!py-2.5 text-center">{ROLE_RIGHTS[x].includes(r) ? <CheckIcon size={18} weight="bold" aria-label={t.common.yes} className="mx-auto text-ink" /> : <span className="text-line-strong" aria-label={t.common.no}>–</span>}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
