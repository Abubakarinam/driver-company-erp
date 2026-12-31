"use server";

import type { DocumentType, DriverKind, Prisma } from "@prisma/client";
import { audit } from "@/lib/audit";
import { oneOf, run, str, type Context, type Result } from "@/lib/actions";
import { dayInRiyadh, todayUTC, toDateOnly } from "@/lib/dates";
import { db } from "@/lib/db";
import { driverNumber } from "@/lib/driver-number";
import { checkDriverRows, firstOwner, readDriverSheet, type CheckedRow, type ImportSheet } from "@/lib/drivers/import";
import { UserError } from "@/lib/errors";
import { plural } from "@/lib/format";
import { loadLists } from "@/lib/lists-db";
import { SheetError } from "@/lib/salary/read";
import { storeFile } from "@/lib/storage";

export interface ImportView { rows: CheckedRow[]; found: ImportSheet["found"] }
export interface ImportDone { drivers: { id: string; name: string; number: string }[]; left: number }

/** Reads and checks the whole file. Used for the list on screen and once more, with the newest data, when it is saved. */
async function look(c: Context, fd: FormData) {
  const organizationId = c.actor.organizationId;
  const file = fd.get("file");
  if (!(file instanceof File) || !file.size) throw new UserError("sheetFile");
  const bytes = Buffer.from(await file.arrayBuffer());
  const own = (await loadLists(organizationId)).DRIVER_FIELD.filter((x) => x.on).map((x) => ({ key: x.key, names: [x.en, x.ar].filter(Boolean) }));
  const [sheet, drivers, companies, platforms, accounts] = await Promise.all([
    readDriverSheet(bytes, own).catch((e: unknown) => {
      if (e instanceof SheetError) throw new UserError(({ file: "sheetFile", heading: "driversHeading", empty: "sheetEmpty", salary: "driversSalary" } as const)[e.why]);
      throw e;
    }),
    db.driver.findMany({ where: { company: { organizationId } }, select: { fullNameEn: true, fullNameAr: true, sheetNames: true, iqamaNumber: true, phone: true } }),
    db.company.findMany({ where: { organizationId }, orderBy: { code: "asc" }, select: { id: true, code: true, nameEn: true, nameAr: true } }),
    db.platform.findMany({ where: { organizationId }, orderBy: { name: "asc" }, select: { id: true, name: true } }),
    db.platformAccount.findMany({ where: { company: { organizationId } }, select: { id: true, externalId: true, platform: { select: { name: true } }, driver: { select: { fullNameEn: true } } } }),
  ]);
  if (sheet.rows.length > 1000) throw new UserError("driversMany");
  const rows = checkDriverRows(sheet, {
    drivers: drivers.map((d) => ({ name: d.fullNameEn, nameAr: d.fullNameAr, names: d.sheetNames, iqama: d.iqamaNumber, phone: d.phone })),
    companies: companies.map((x) => ({ id: x.id, names: [x.code, x.nameEn, x.nameAr].filter((n): n is string => Boolean(n)) })),
    apps: platforms.map((p) => p.name), accounts: accounts.map((a) => ({ app: a.platform.name, id: a.externalId, name: a.driver.fullNameEn })), today: dayInRiyadh(),
  });
  return { bytes, fileName: file.name, sheet, rows, companies, platforms };
}

export async function checkDriversAction(fd: FormData): Promise<Result<ImportView>> {
  return run("drivers.edit", async (c) => {
    const { rows, sheet } = await look(c, fd);
    return { data: { rows, found: sheet.found } };
  });
}

/** Adds every ticked row, or nobody at all. Rows that must be corrected first are refused here again. */
export async function addDriversAction(fd: FormData): Promise<Result<ImportDone>> {
  return run("drivers.edit", async (c) => {
    const { bytes, fileName, rows, companies, platforms } = await look(c, fd);
    const ticked = new Set(str(fd, "rows").split(",").filter(Boolean).map(Number));
    if (!ticked.size) throw new UserError("driversNone");
    const chosen = rows.filter((r) => ticked.has(r.rowNo));
    if (chosen.length !== ticked.size || chosen.some((r) => r.state === "stop" || r.state === "here")) throw new UserError("driversChanged");
    const rest = str(fd, "kind") ? oneOf(fd, "kind", ["KAFALA", "FREELANCER"] as const) : null;
    if (!rest && chosen.some((r) => !r.v.kind)) throw new UserError("driversKind");
    const company = companies.find((x) => x.id === str(fd, "companyId")) ?? (companies.length === 1 ? companies[0] : null);
    if (!company && chosen.some((r) => !r.companyId)) throw new UserError("companyRequired");
    const file = await storeFile(c.actor.organizationId, fileName, bytes);

    const made = await db.$transaction(async (tx) => {
      const out: (ImportDone["drivers"][number] & { row: CheckedRow; companyId: string })[] = [];
      for (const r of chosen) {
        const v = r.v;
        const companyId = r.companyId ?? company!.id;
        const d = await tx.driver.create({
          data: {
            companyId, fullNameEn: v.name!, fullNameAr: v.nameAr ?? null, kind: (v.kind as DriverKind | undefined) ?? rest!, status: "ACTIVE", phone: v.phone ?? null, iqamaNumber: v.iqama ?? null, iqamaLast4: v.iqama?.slice(-4) ?? null,
            nationality: v.nationality ?? null, dateOfBirth: v.born ? toDateOnly(v.born) : null, passportNumber: v.passport ?? null, city: v.city ?? null, joinDate: v.joined ? toDateOnly(v.joined) : null, bankName: v.bank ?? null, iban: v.iban ?? null,
            notes: v.note ?? null, extra: r.extra as Prisma.InputJsonValue,
          },
        });
        await tx.driverStatusChange.create({ data: { driverId: d.id, toStatus: "ACTIVE", changedBy: c.actor.userId } });
        for (const [type, ends, number] of [["IQAMA", v.iqamaEnds, v.iqama], ["LICENSE_UNCLASSIFIED", v.licenceEnds, undefined]] as [DocumentType, string | undefined, string | undefined][]) {
          if (ends) await tx.driverDocument.create({ data: { driverId: d.id, type, number: number ?? null, expiryDate: toDateOnly(ends) } });
        }
        await audit(tx, { ...c.actor, action: "create", entity: "Driver", entityId: d.id, data: { name: d.fullNameEn, file: fileName, row: r.rowNo } });
        out.push({ id: d.id, name: d.fullNameEn, number: driverNumber(d.number), row: r, companyId });
      }
      // Courier IDs come last, so an ID that several people use is written on its owner first.
      const withId = out.filter((o) => o.row.v.courier && o.row.app).map((o) => ({ ...o, v: o.row.v }));
      const owners = new Set(withId.map((o) => firstOwner(withId.filter((x) => x.v.courier === o.v.courier && x.row.app === o.row.app))));
      for (const o of [...withId].sort((a, b) => Number(owners.has(b)) - Number(owners.has(a)))) {
        const platform = platforms.find((p) => p.name === o.row.app)!;
        const at = { platformId: platform.id, externalId: o.v.courier! };
        const a = await tx.platformAccount.findUnique({ where: { platformId_externalId: at } });
        if (a) await tx.accountUse.create({ data: { accountId: a.id, driverId: o.id, startDate: todayUTC(), createdBy: c.user.name } });
        else await tx.platformAccount.create({ data: { ...at, companyId: o.companyId, driverId: o.id, city: o.v.city ?? null, startDate: o.v.joined ? toDateOnly(o.v.joined) : null } });
      }
      await tx.importBatch.create({ data: { companyId: company?.id ?? out[0].companyId, kind: "DRIVERS", fileId: file.id, status: "APPLIED", createdBy: c.actor.userId, summary: { added: out.length, rows: rows.length } } });
      return out;
    }, { timeout: 120_000, maxWait: 10_000 });
    return {
      message: plural(c.t.driverImport.done, made.length, c.locale),
      data: { drivers: made.map(({ id, name, number }) => ({ id, name, number })), left: rows.filter((r) => r.state !== "here" && !ticked.has(r.rowNo)).length },
    };
  });
}
