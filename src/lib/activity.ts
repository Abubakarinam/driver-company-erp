import "server-only";
import type { Prisma } from "@prisma/client";
import type { Dict } from "@/i18n";
import type { CurrentUser } from "./auth";
import { db } from "./db";
import { fill, fmtPeriod, sar, type Locale } from "./format";

export interface ActivityItem {
  id: string;
  at: string;
  who: { name: string; photoId: string | null } | null;
  text: string;
  href: string | null;
  entity: string;
}

/** Entries that name an amount. Accounts that see no money do not see them. */
const MONEY: Prisma.AuditLogWhereInput = {
  OR: [
    { entity: "Cash" }, { entity: "PayrollRun" }, { entity: "SalarySheet" }, { entity: "Vehicle", action: "cost" }, { entity: "Driver", action: { in: ["lend", "salary", "charge", "undo", "repay", "cost", "costUndo"] } },
  ],
};

/** Turns one stored event into the second half of a sentence: "lent SAR 50 to Imran Yousaf". */
export function activityText(key: string, data: Prisma.JsonValue, t: Dict, locale: Locale): string {
  const does = t.activity.does as Record<string, string>;
  const l = t.labels;
  const raw = data && typeof data === "object" && !Array.isArray(data) ? (data as Record<string, unknown>) : {};
  const vars: Record<string, string> = {};
  for (const [k, v] of Object.entries(raw)) {
    const s = String(v ?? "");
    if (k === "amount") vars[k] = sar(Math.abs(Number(s.replace(/,/g, ""))) || 0, locale);
    else if (k === "period") vars[k] = /^\d{4}-\d{2}$/.test(s) ? fmtPeriod(s, locale) : s;
    else if (k === "doc") vars[k] = l.doc[s as keyof typeof l.doc] ?? s;
    else if (k === "type") vars[k] = l.tx[s as keyof typeof l.tx] ?? l.loan[s as keyof typeof l.loan] ?? s;
    else if (k === "status") vars[k] = (key.startsWith("Vehicle") ? l.carStatus[s as keyof typeof l.carStatus] : l.status[s as keyof typeof l.status]) ?? s;
    else vars[k] = s;
  }
  // A reason or a name that was never given leaves no loose colon behind.
  return fill(does[key] ?? does.other, vars).replace(/\{\w+\}/g, "").replace(/[\s:]+$/, "");
}

const HREF: Record<string, (id: string) => string> = {
  Driver: (id) => `/drivers/${id}`, Document: (id) => `/drivers/${id}`, AppAccount: (id) => `/drivers/${id}`, Vehicle: (id) => `/cars?car=${id}`, PayrollRun: (id) => `/payroll/${id}`, SalarySheet: (id) => `/payroll/sheet/${id}`,
};

export async function loadActivity(user: CurrentUser, t: Dict, locale: Locale, o: { where?: Prisma.AuditLogWhereInput; take?: number; before?: string } = {}): Promise<ActivityItem[]> {
  const rows = await db.auditLog.findMany({
    where: {
      organizationId: user.organizationId, AND: [o.where ?? {}, user.can("money.view") ? {} : { NOT: MONEY }],
      ...(o.before ? { createdAt: { lt: new Date(o.before) } } : {}),
    },
    orderBy: { createdAt: "desc" }, take: o.take ?? 20, include: { user: { select: { name: true, photoFileId: true } } },
  });
  return rows.map((r) => ({
    id: r.id, at: r.createdAt.toISOString(), who: r.user ? { name: r.user.name, photoId: r.user.photoFileId } : null,
    text: activityText(`${r.entity}.${r.action}`, r.data, t, locale), entity: r.entity,
    href: r.entityId ? (HREF[r.entity]?.(r.entityId) ?? (r.entity === "Cash" ? `/cash` : null)) : null,
  }));
}
