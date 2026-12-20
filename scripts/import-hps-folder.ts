/**
 * Usage:
 *   npm run import:hps-folder -- "<path to Hps Documents>" [--company HPS] [--hs-report "<HungerStation report.xlsx>"]
 */
import { db } from "../src/lib/db";
import { importDriverFolder } from "../src/lib/importers/hps-folder";

async function main() {
  const args = process.argv.slice(2);
  const folder = args.find((a) => !a.startsWith("--") && args[args.indexOf(a) - 1]?.startsWith("--") !== true);
  const flag = (n: string) => {
    const i = args.indexOf(`--${n}`);
    return i >= 0 ? args[i + 1] : undefined;
  };
  if (!folder) throw new Error('Give the folder path, e.g. npm run import:hps-folder -- "C:\\\\data\\\\Hps Documents"');
  const org = await db.organization.findFirstOrThrow();
  const code = flag("company");
  const company =
    (await db.company.findFirst({ where: { organizationId: org.id, code: code ?? "HPS" } })) ??
    (code ? null : await db.company.findFirst({ where: { organizationId: org.id }, orderBy: { createdAt: "asc" } }));
  if (!company) throw new Error(`Company ${code} not found`);
  const result = await importDriverFolder({
    organizationId: org.id,
    companyId: company.id,
    folderPath: folder,
    hungerStationReportPath: flag("hs-report"),
  });
  console.log(`Drivers: ${result.drivers} (${result.created} new), documents added: ${result.documents}, linked to HungerStation: ${result.linkedToHungerStation}`);
  console.log(`Needs review: ${result.needsReview.length}`);
  for (const r of result.needsReview) console.log(` - ${r.driver}: ${r.reasons.join("; ")}`);
}

main()
  .catch((e) => {
    console.error(e.message ?? e);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
