/**
 * Creates the first organization, its companies, the apps and an owner login.
 * Contains no real personal data. Company details are filled in later from the app or the importers.
 *
 *   SEED_OWNER_EMAIL=owner@example.com SEED_OWNER_PASSWORD=... npm run db:seed
 */
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import { randomBytes } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";

const db = new PrismaClient();

async function main() {
  const email = (process.env.SEED_OWNER_EMAIL ?? "owner@example.com").toLowerCase();
  const password = process.env.SEED_OWNER_PASSWORD ?? randomBytes(9).toString("base64url");

  let org = await db.organization.findFirst();
  if (!org) org = await db.organization.create({ data: { name: process.env.SEED_ORG_NAME ?? "My driver companies" } });

  // Real company names live in private-data/companies.json (not in source control).
  const companiesFile = process.env.SEED_COMPANIES_FILE ?? "private-data/companies.json";
  const companies: { code: string; nameEn: string; nameAr?: string }[] = existsSync(companiesFile)
    ? JSON.parse(readFileSync(companiesFile, "utf8"))
    : [{ code: "DEMO", nameEn: "Demo Delivery Company", nameAr: "شركة توصيل تجريبية" }];
  for (const c of companies) {
    await db.company.upsert({
      where: { organizationId_code: { organizationId: org.id, code: c.code } },
      update: {},
      create: { organizationId: org.id, ...c },
    });
  }

  const platforms = [
    ["HUNGERSTATION", "HungerStation"], ["KEETA", "Keeta"], ["JAHEZ", "Jahez"], ["TOYOU", "ToYou"],
    ["THECHEFZ", "The Chefz"], ["MRSOOL", "Mrsool"], ["NINJA", "Ninja"], ["NOON", "Noon"],
  ];
  for (const [code, name] of platforms) {
    await db.platform.upsert({
      where: { organizationId_code: { organizationId: org.id, code } },
      update: {},
      create: { organizationId: org.id, code, name },
    });
  }

  // Default HungerStation pay rule for every company (rates seen in 2026 reports; editable later).
  const hs = await db.platform.findFirstOrThrow({ where: { organizationId: org.id, code: "HUNGERSTATION" } });
  for (const c of await db.company.findMany({ where: { organizationId: org.id } })) {
  if (!(await db.payRule.findFirst({ where: { companyId: c.id, platformId: hs.id } }))) {
    await db.payRule.create({
      data: {
        companyId: c.id,
        platformId: hs.id,
        name: "HungerStation standard 2026",
        effectiveFrom: new Date(Date.UTC(2026, 0, 1)),
        config: { activeOrderRate: 8, inactiveOrderRate: 6, activeKmRate: 1.15, inactiveKmRate: 0.9, carRentPerDay: 26.67, includeBonusWallet: true },
      },
    });
  }
  }

  const existing = await db.user.findUnique({ where: { email } });
  if (!existing) {
    await db.user.create({
      data: { organizationId: org.id, email, name: "Owner", role: "OWNER", passwordHash: await bcrypt.hash(password, 12) },
    });
    console.log(`Owner login created: ${email} / ${password}`);
  } else {
    console.log(`Owner login already exists: ${email}`);
  }
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
