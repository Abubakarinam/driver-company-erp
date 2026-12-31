/** All wording. Each file holds one part of the system with English and Arabic side by side. Safe in the browser. */
import type { Locale } from "@/lib/format";
import { cars } from "./cars";
import { cash } from "./cash";
import { common } from "./common";
import { costs } from "./costs";
import { docs } from "./docs";
import { drivers } from "./drivers";
import { driverImport } from "./driver-import";
import { errors } from "./errors";
import { carMore } from "./car-more";
import { hand } from "./handover";
import { home } from "./home";
import { labels } from "./labels";
import { money } from "./money";
import { payroll } from "./payroll";
import { print } from "./print";
import { salary } from "./salary";
import { login, shell } from "./shell";
import { activity, me, settings, team } from "./team";

const SECTIONS = { common, errors, labels, shell, login, home, drivers, driverImport, docs, money, cash, cars, payroll, salary, costs, hand, carMore, team, settings, activity, me, print };

type Sections = typeof SECTIONS;
export type Dict = { [K in keyof Sections]: Sections[K]["en"] };
export type ErrorKey = keyof Dict["errors"];

const pick = (locale: Locale) => Object.fromEntries(Object.entries(SECTIONS).map(([name, s]) => [name, s[locale]])) as unknown as Dict;

export const DICTS: Record<Locale, Dict> = { en: pick("en"), ar: pick("ar") };
