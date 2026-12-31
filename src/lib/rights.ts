/** What each account may do. The role gives a starting set; an owner can tick a different set for one person. */
export const RIGHTS = [
  "drivers.edit",
  "documents.edit",
  "cars.edit",
  "money.view",
  "money.edit",
  "cash.hold",
  "cash.give",
  "payroll.edit",
  "salary.decide",
  "salary.approve",
  "team.manage",
  "settings.manage",
  "activity.view",
] as const;

export type Right = (typeof RIGHTS)[number];
export type Role = "OWNER" | "ADMIN" | "MANAGER" | "ACCOUNTANT" | "SUPERVISOR" | "DOCUMENTS" | "VIEWER";

/** Roles offered when an account is made. ADMIN only exists on older accounts. */
export const ROLES: Role[] = ["OWNER", "MANAGER", "ACCOUNTANT", "SUPERVISOR", "DOCUMENTS", "VIEWER"];

const MANAGER_RIGHTS: Right[] = [
  "drivers.edit", "documents.edit", "cars.edit", "money.view", "money.edit", "cash.give", "payroll.edit", "salary.decide", "salary.approve", "team.manage", "activity.view",
];

export const ROLE_RIGHTS: Record<Role, Right[]> = {
  OWNER: [...RIGHTS],
  ADMIN: MANAGER_RIGHTS,
  MANAGER: MANAGER_RIGHTS,
  ACCOUNTANT: ["documents.edit", "money.view", "money.edit", "cash.hold", "payroll.edit", "salary.decide"],
  SUPERVISOR: ["drivers.edit", "documents.edit", "cars.edit"],
  DOCUMENTS: ["drivers.edit", "documents.edit"],
  VIEWER: ["money.view"],
};

interface HasRights {
  role: Role;
  rights: string[];
  customRights: boolean;
}

/** An owner always keeps every right, so a company can never lock itself out. */
export function rightsOf(u: HasRights): Right[] {
  if (u.role === "OWNER") return [...RIGHTS];
  return u.customRights ? RIGHTS.filter((r) => u.rights.includes(r)) : ROLE_RIGHTS[u.role];
}

export const can = (u: HasRights, right: Right) => rightsOf(u).includes(right);
