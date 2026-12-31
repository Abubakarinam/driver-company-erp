"use client";

import { useState } from "react";
import { saveCostSettingsAction } from "@/actions/costs";
import { saveListAction } from "@/actions/settings";
import { COST_KINDS } from "@/lib/costs/kinds";
import { fill } from "@/lib/format";
import { LISTS, wordOf, type Entry, type ListName, type Lists } from "@/lib/lists";
import { ActionForm, Check, SheetForm, Submit, TextField } from "../form";
import { useI18n } from "../i18n";
import { CameraIcon, CarProfileIcon, CaretRightIcon, DoorOpenIcon, GaugeIcon, IdentificationCardIcon, MapPinIcon, PackageIcon, PlusIcon, ReceiptIcon, SuitcaseRollingIcon, TShirtIcon, KeyIcon, type Icon } from "../icons";
import { Section } from "../ui";

const ICON: Record<ListName, Icon> = {
  PHOTO: CameraIcon, ITEM: KeyIcon, PART: GaugeIcon, PLACE: MapPinIcon, GEAR: TShirtIcon, COST: ReceiptIcon, JOIN: DoorOpenIcon, LEAVE: SuitcaseRollingIcon, OFFICE: PackageIcon, DRIVER_FIELD: IdentificationCardIcon, CAR_FIELD: CarProfileIcon,
};
const MUST: ListName[] = ["PHOTO", "JOIN", "LEAVE"];

/** Everything a company can shape itself, one button for each list. */
export function OwnLists({ lists }: { lists: Lists }) {
  const { t } = useI18n();
  const s = t.settings;
  const [open, setOpen] = useState<{ list: ListName; on: boolean; n: number } | null>(null);
  return (
    <Section title={s.options}>
      <p className="-mt-2 mb-4 max-w-[70ch] text-ink-2">{s.optionsText}</p>
      <ul className="grid gap-x-6 sm:grid-cols-2 lg:grid-cols-3">
        {LISTS.map((l) => {
          const I = ICON[l];
          const [on, own] = [lists[l].filter((x) => x.on).length, lists[l].filter((x) => x.own).length];
          return (
            <li key={l} className="border-b border-line">
              <button type="button" onClick={() => setOpen((x) => ({ list: l, on: true, n: (x?.n ?? 0) + 1 }))} className="flex w-full items-center gap-3.5 rounded-xl py-3.5 text-start hover:bg-raised">
                <I size={27} weight="duotone" className="shrink-0 text-brand-text" />
                <span className="min-w-0 flex-1 leading-snug"><span className="block font-[610]">{s.lists[l]}</span><span className="block text-[14px] text-ink-2">{lists[l].length ? fill(s.listCount, { on, own }) : s.listNone}</span></span>
                <CaretRightIcon size={17} weight="bold" className="shrink-0 text-ink-3 rtl:rotate-180" />
              </button>
            </li>
          );
        })}
      </ul>
      {open ? <ListSheet key={open.n} list={open.list} items={lists[open.list]} open={open.on} onClose={() => setOpen({ ...open, on: false })} /> : null}
    </Section>
  );
}

function ListSheet({ list, items, open, onClose }: { list: ListName; items: Entry[]; open: boolean; onClose: () => void }) {
  const { t, locale } = useI18n();
  const s = t.settings;
  const must = MUST.includes(list);
  const [fresh, setFresh] = useState(items.length ? 1 : 3);
  return (
    <SheetForm wide open={open} onClose={onClose} title={s.lists[list]} sub={must ? s.listMustHint : undefined} action={saveListAction} submit={t.common.save}>
      <input type="hidden" name="list" value={list} />
      {items.length ? (
        <ul className="divide-y divide-line">
          {items.map((x) => (
            <li key={x.key} className="flex flex-wrap items-center gap-x-5 gap-y-2 py-2.5">
              <input type="hidden" name="key" value={x.key} />
              {x.own ? (
                <span className="grid min-w-[240px] flex-1 grid-cols-2 gap-2">
                  <input aria-label={s.listEn} name={`en:${x.key}`} defaultValue={x.en} className="input" />
                  <input aria-label={s.listAr} name={`ar:${x.key}`} defaultValue={x.ar === x.en ? "" : x.ar} dir="rtl" className="input" />
                </span>
              ) : <span className="min-w-[180px] flex-1 font-[580]">{wordOf(x, locale)}</span>}
              <Check name="on" value={x.key} label={s.listUse} defaultChecked={x.on} />
              {must ? <Check name="must" value={x.key} label={s.listMust} defaultChecked={x.must} /> : null}
            </li>
          ))}
        </ul>
      ) : null}
      <fieldset className="grid gap-2.5 rounded-[20px] bg-raised p-5">
        <legend className="sr-only">{s.listNew}</legend>
        <p className="head text-[17px]">{s.listNew}</p>
        {Array.from({ length: fresh }, (_, i) => (
          <div key={i} className="grid grid-cols-2 gap-2.5">
            <input aria-label={s.listEn} placeholder={s.listEn} name="newEn" className="input !bg-surface" />
            <input aria-label={s.listAr} placeholder={s.listAr} name="newAr" dir="rtl" className="input !bg-surface" />
          </div>
        ))}
        <button type="button" className="btn btn-quiet btn-sm justify-self-start" onClick={() => setFresh((n) => n + 1)}><PlusIcon size={16} weight="bold" />{s.listMore}</button>
      </fieldset>
    </SheetForm>
  );
}

/** Usual prices of driver costs, so they are filled in later, and how much iqama a new driver needs. */
export function Prices({ prices, months, own }: { prices: Record<string, number>; months: number; own: Entry[] }) {
  const { t, locale } = useI18n();
  const w = t.costs;
  const rows: { key: string; label: string; price: number | null }[] = [
    ...[1, 2, 3].map((n) => ({ key: `TRANSFER_${n}`, label: `${wordOf(COST_KINDS[0], locale).split(" ")[0]} ${n}${n === 3 ? "+" : ""}`, price: [2000, 4000, 6000][n - 1] })),
    ...COST_KINDS.filter((k) => !k.key.startsWith("TRANSFER") && k.key !== "OTHER").map((k) => ({ key: k.key, label: wordOf(k, locale), price: k.price })), ...own.filter((x) => x.own && x.on).map((x) => ({ key: x.key, label: wordOf(x, locale), price: null })),
  ];
  return (
    <Section title={w.settings}>
      <p className="-mt-2 mb-4 text-ink-2">{w.settingsSub}</p>
      <ActionForm action={saveCostSettingsAction} className="grid gap-5">
        <div className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3">
          {rows.map((r) => <TextField key={r.key} name={`p:${r.key}`} label={r.label} inputMode="decimal" ltr defaultValue={prices[r.key] ?? ""} placeholder={r.price === null ? "" : String(r.price)} />)}
        </div>
        <TextField name="iqamaMonths" label={w.settingsIqama} inputMode="numeric" ltr defaultValue={months} className="max-w-[380px]" />
        <Submit className="btn-primary w-fit">{w.settingsSave}</Submit>
      </ActionForm>
    </Section>
  );
}
