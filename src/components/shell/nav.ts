import type { Dict } from "@/i18n";
import type { Right } from "@/lib/rights";
import {
  CarProfileIcon, FilesIcon, GearSixIcon, HandArrowUpIcon, HandCoinsIcon, HouseIcon, IdentificationCardIcon, KeyIcon, MoneyWavyIcon, ReceiptIcon, StampIcon, StorefrontIcon, UserPlusIcon,
  UsersThreeIcon, VaultIcon, WrenchIcon, HandArrowDownIcon, ShieldCheckIcon, CarSimpleIcon, type Icon,
} from "../icons";
import type { Quick } from "../quick/provider";

export interface NavItem {
  key: keyof Dict["shell"]["nav"];
  href: string;
  icon: Icon;
  /** Any one of these opens the page. None: everybody. */
  needs?: Right[];
}

export const NAV: NavItem[] = [
  { key: "home", href: "/", icon: HouseIcon },
  { key: "cash", href: "/cash", icon: VaultIcon, needs: ["cash.hold", "cash.give", "money.view"] },
  { key: "drivers", href: "/drivers", icon: UsersThreeIcon },
  { key: "cars", href: "/cars", icon: CarProfileIcon },
  { key: "costs", href: "/costs", icon: StampIcon, needs: ["money.view"] },
  { key: "documents", href: "/documents", icon: IdentificationCardIcon },
  { key: "payroll", href: "/payroll", icon: MoneyWavyIcon, needs: ["payroll.edit", "money.view"] },
  { key: "team", href: "/team", icon: ShieldCheckIcon, needs: ["team.manage", "activity.view"] },
  { key: "settings", href: "/settings", icon: GearSixIcon, needs: ["settings.manage"] },
];

export const navFor = (rights: Right[]) => NAV.filter((n) => !n.needs || n.needs.some((r) => rights.includes(r)));

export const ACTIONS: { key: keyof Dict["shell"]["actions"]; icon: Icon; q: Quick }[] = [
  { key: "borrow", icon: HandCoinsIcon, q: { kind: "borrow" } },
  { key: "office", icon: StorefrontIcon, q: { kind: "office" } },
  { key: "carCost", icon: WrenchIcon, q: { kind: "carCost" } },
  { key: "salary", icon: ReceiptIcon, q: { kind: "salary" } },
  { key: "repaid", icon: HandArrowDownIcon, q: { kind: "repaid" } },
  { key: "cost", icon: StampIcon, q: { kind: "cost" } },
  { key: "giveCash", icon: HandArrowUpIcon, q: { kind: "giveCash" } },
  { key: "giveCar", icon: KeyIcon, q: { kind: "giveCar" } },
  { key: "addDocument", icon: FilesIcon, q: { kind: "addDocument" } },
  { key: "newDriver", icon: UserPlusIcon, q: { kind: "newDriver" } },
  { key: "newCar", icon: CarSimpleIcon, q: { kind: "newCar" } },
];
