"use client";

import type { Right } from "@/lib/rights";
import { useI18n } from "../i18n";
import { CarSimpleIcon, FilesIcon, HandArrowDownIcon, HandArrowUpIcon, HandCoinsIcon, KeyIcon, ReceiptIcon, StampIcon, StorefrontIcon, UserPlusIcon, WrenchIcon, type Icon } from "../icons";
import { allowed, useQuick, type Quick } from "./provider";

const ICON = {
  borrow: HandCoinsIcon, office: StorefrontIcon, carCost: WrenchIcon, salary: ReceiptIcon, cost: StampIcon, repaid: HandArrowDownIcon, askCash: HandArrowDownIcon, giveCash: HandArrowUpIcon, giveCar: KeyIcon,
  newDriver: UserPlusIcon, newCar: CarSimpleIcon, addDocument: FilesIcon,
} satisfies Record<string, Icon>;
export type TileKey = keyof typeof ICON;

/** The things a person does every day, one press away. Only what the account may do is shown. The first one is the usual one. */
export function Tiles({ keys, className = "" }: { keys: TileKey[]; className?: string }) {
  const { t } = useI18n();
  const { open, can } = useQuick();
  const list = keys.filter((k) => allowed(k, can as (r: Right) => boolean)).slice(0, 5);
  if (!list.length) return null;
  return (
    <section aria-label={t.cash.quick} className={`flex flex-wrap gap-2 max-sm:grid max-sm:grid-cols-2 ${className}`}>
      {list.map((k, i) => {
        const I = ICON[k];
        return <button key={k} type="button" onClick={() => open({ kind: k } as Quick)} className={`btn max-sm:min-h-12 max-sm:justify-start max-sm:px-3 max-sm:text-start max-sm:whitespace-normal ${i ? "btn-plain" : "btn-primary max-sm:odd:last:col-span-2"}`}><I />{t.shell.actions[k]}</button>;
      })}
    </section>
  );
}
