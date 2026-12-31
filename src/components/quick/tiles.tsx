"use client";

import type { Right } from "@/lib/rights";
import { BAR_COLOR } from "../cash/colors";
import { useI18n } from "../i18n";
import { CarSimpleIcon, FilesIcon, HandArrowDownIcon, HandArrowUpIcon, HandCoinsIcon, KeyIcon, ReceiptIcon, StampIcon, StorefrontIcon, UserPlusIcon, WrenchIcon, type Icon } from "../icons";
import { allowed, useQuick, type Quick } from "./provider";

const mix = (c: string, part = 20) => `color-mix(in oklab, ${c} ${part}%, transparent)`;
const TILE = {
  borrow: [HandCoinsIcon, mix(BAR_COLOR.drivers)], office: [StorefrontIcon, mix(BAR_COLOR.office)], carCost: [WrenchIcon, mix(BAR_COLOR.cars)], salary: [ReceiptIcon, mix(BAR_COLOR.salaries)],
  cost: [StampIcon, mix(BAR_COLOR.salaries)], repaid: [HandArrowDownIcon, mix(BAR_COLOR.left, 60)], askCash: [HandArrowDownIcon, mix(BAR_COLOR.office)], giveCash: [HandArrowUpIcon, mix(BAR_COLOR.drivers)], giveCar: [KeyIcon, mix(BAR_COLOR.cars)],
  newDriver: [UserPlusIcon, mix(BAR_COLOR.office)], newCar: [CarSimpleIcon, mix(BAR_COLOR.left, 60)], addDocument: [FilesIcon, mix(BAR_COLOR.salaries)],
} satisfies Record<string, [Icon, string]>;
export type TileKey = keyof typeof TILE;

/** The things a person does every day, one press away. Only what the account may do is shown. */
export function Tiles({ keys, className = "" }: { keys: TileKey[]; className?: string }) {
  const { t } = useI18n();
  const { open, can } = useQuick();
  const list = keys.filter((k) => allowed(k, can as (r: Right) => boolean)).slice(0, 5);
  if (!list.length) return null;
  return (
    <section aria-label={t.cash.quick} className={`grid auto-cols-[minmax(0,300px)] grid-flow-col gap-3 max-lg:grid-flow-row max-lg:grid-cols-3 max-sm:grid-cols-2 ${className}`}>
      {list.map((k) => {
        const [I, background] = TILE[k];
        return (
          <button key={k} type="button" onClick={() => open({ kind: k } as Quick)} className="card group grid min-h-[116px] content-between justify-items-start p-4 text-start transition-transform hover:-translate-y-0.5 active:translate-y-0">
            <span className="grid size-11 place-items-center rounded-2xl" style={{ background }}><I size={25} weight="duotone" /></span>
            <span className="mt-3 leading-tight font-[620]">{t.shell.actions[k]}</span>
          </button>
        );
      })}
    </section>
  );
}
