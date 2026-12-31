"use server";

import { audit } from "@/lib/audit";
import { flag, oneOf, opt, optDay, run, str, type Result } from "@/lib/actions";
import { BRANDS, type Brand } from "@/lib/brand";
import { isValidPeriod, toDateOnly } from "@/lib/dates";
import { db } from "@/lib/db";
import { UserError } from "@/lib/errors";
import { cleanIban } from "@/lib/iban";
import { DEFAULT_HS_CONFIG, type HsPayConfig } from "@/lib/payroll/hungerstation";
import { saveUpload } from "@/lib/storage";

export async function saveLookAction(fd: FormData): Promise<Result> {
  return run("settings.manage", async (c) => {
    const name = str(fd, "name");
    if (!name) throw new UserError("nameRequired");
    const logo = await saveUpload(c.actor.organizationId, fd.get("logo"));
    await db.organization.update({
      where: { id: c.actor.organizationId },
      data: { name, brand: oneOf(fd, "brand", Object.keys(BRANDS) as Brand[]), ...(logo ? { logoFileId: logo.id } : flag(fd, "removeLogo") ? { logoFileId: null } : {}) },
    });
    await audit(db, { ...c.actor, action: "update", entity: "Organization", entityId: c.actor.organizationId, data: { name } });
    return { message: c.t.settings.done.saved };
  });
}

export async function saveCompanyAction(fd: FormData): Promise<Result> {
  return run("settings.manage", async (c) => {
    const id = opt(fd, "id");
    const [code, nameEn] = [str(fd, "code").toUpperCase(), str(fd, "nameEn")];
    if (!code || !nameEn) throw new UserError("nameRequired");
    const iban = str(fd, "iban") ? cleanIban(str(fd, "iban")) : null;
    if (str(fd, "iban") && !iban) throw new UserError("ibanFormat");
    const data = {
      code, nameEn, iban, nameAr: opt(fd, "nameAr"), crNumber: opt(fd, "crNumber"), unifiedNumber: opt(fd, "unifiedNumber"), vatNumber: opt(fd, "vatNumber"), tgaLicenseNumber: opt(fd, "tgaLicenseNumber"),
      tgaLicenseCity: opt(fd, "tgaLicenseCity"), tgaLicenseExpiry: optDay(fd, "tgaLicenseExpiry"), bankName: opt(fd, "bankName"), address: opt(fd, "address"),
    };
    if (id && !(await db.company.findFirst({ where: { id, organizationId: c.actor.organizationId } }))) throw new UserError("companyRequired");
    const saved = id ? await db.company.update({ where: { id }, data }) : await db.company.create({ data: { ...data, organizationId: c.actor.organizationId } });
    await audit(db, { ...c.actor, action: id ? "update" : "create", entity: "Company", entityId: saved.id, data: { name: nameEn } });
    return { message: c.t.settings.done.company };
  });
}

/** A new pay rule starts in the chosen month. The rule before it keeps counting for the months before. */
export async function saveRuleAction(fd: FormData): Promise<Result> {
  return run("settings.manage", async (c) => {
    const company = await db.company.findFirst({ where: { id: str(fd, "companyId"), organizationId: c.actor.organizationId } });
    if (!company) throw new UserError("companyRequired");
    const platform = await db.platform.findFirst({ where: { organizationId: c.actor.organizationId, code: "HUNGERSTATION" } });
    if (!platform) throw new UserError("payrollNoApp");
    const from = str(fd, "from");
    if (!isValidPeriod(from)) throw new UserError("dateRequired");
    const read = (k: keyof HsPayConfig) => {
      const v = Number(str(fd, k));
      if (str(fd, k) === "" || !Number.isFinite(v) || v < 0) throw new UserError("amount");
      return v;
    };
    const config = {
      ...DEFAULT_HS_CONFIG, activeOrderRate: read("activeOrderRate"), inactiveOrderRate: read("inactiveOrderRate"), activeKmRate: read("activeKmRate"), inactiveKmRate: read("inactiveKmRate"),
      carRentPerDay: read("carRentPerDay"), includeBonusWallet: flag(fd, "includeBonusWallet"),
    };
    const start = toDateOnly(`${from}-01`);
    const same = await db.payRule.findFirst({ where: { companyId: company.id, platformId: platform.id, effectiveFrom: start } });
    if (same) await db.payRule.update({ where: { id: same.id }, data: { config } });
    else await db.payRule.create({ data: { companyId: company.id, platformId: platform.id, name: `HungerStation ${from}`, effectiveFrom: start, config } });
    await audit(db, { ...c.actor, action: "update", entity: "Company", entityId: company.id, data: { name: company.nameEn } });
    return { message: c.t.settings.done.rule };
  });
}

export async function addAppAction(fd: FormData): Promise<Result> {
  return run("settings.manage", async (c) => {
    const name = str(fd, "name");
    if (!name) throw new UserError("nameRequired");
    const code = name.toUpperCase().replace(/[^\p{L}\p{N}]+/gu, "");
    await db.platform.create({ data: { organizationId: c.actor.organizationId, code, name } });
    await audit(db, { ...c.actor, action: "update", entity: "Organization", entityId: c.actor.organizationId, data: { name } });
    return { message: c.t.settings.done.app };
  });
}
