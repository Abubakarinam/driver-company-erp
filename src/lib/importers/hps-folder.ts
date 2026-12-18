/**
 * Imports a company's rider document folder, e.g. "Hps Documents":
 *   Hps Documents/<Full Name>-<last 4 of iqama>/<Iqama.jpeg | Licence.png | Driver Card.jpg | Photo.jpeg | *.pdf ...>
 *
 * Optionally links riders to HungerStation using the "Supervisor Data" sheet of a HungerStation report
 * (HungerStation ID ↔ iqama). Safe to run more than once: files are de-duplicated by content.
 */
import { readdir, readFile, stat } from "node:fs/promises";
import path from "node:path";
import type { DocumentType, NafathStatus } from "@prisma/client";
import { db } from "../db";
import { audit } from "../audit";
import { storeFile } from "../storage";
import { toDateOnly } from "../dates";
import { classifyDocumentFile, parseDriverCardText, parseDriverFolderName } from "./classify";
import { pdfText } from "./pdf-text";
import { parseHungerStationReport, type HsRosterEntry } from "../payroll/hungerstation";

const FILE_EXT = new Set([".jpg", ".jpeg", ".jfif", ".png", ".webp", ".pdf"]);

export interface FolderImportResult {
  drivers: number;
  created: number;
  documents: number;
  linkedToHungerStation: number;
  needsReview: { driver: string; reasons: string[] }[];
}

function nafath(v: string | null | undefined): NafathStatus {
  const s = (v ?? "").toLowerCase();
  if (s === "done") return "DONE";
  if (s === "cancel" || s === "cancelled") return "CANCELLED";
  if (!s) return "NOT_STARTED";
  return "PENDING";
}

export async function importDriverFolder(opts: {
  organizationId: string;
  companyId: string;
  folderPath: string;
  hungerStationReportPath?: string;
  userId?: string;
}): Promise<FolderImportResult> {
  const roster: HsRosterEntry[] = [];
  if (opts.hungerStationReportPath) {
    const report = await parseHungerStationReport(await readFile(opts.hungerStationReportPath));
    roster.push(...report.roster);
  }
  const platform = await db.platform.findFirst({ where: { organizationId: opts.organizationId, code: "HUNGERSTATION" } });

  const result: FolderImportResult = { drivers: 0, created: 0, documents: 0, linkedToHungerStation: 0, needsReview: [] };
  const entries = (await readdir(opts.folderPath, { withFileTypes: true })).filter((e) => e.isDirectory()).sort((a, b) => a.name.localeCompare(b.name));

  for (const dir of entries) {
    const { name, iqamaLast4 } = parseDriverFolderName(dir.name);
    const reasons: string[] = [];
    const rosterHit = iqamaLast4 ? roster.find((r) => r.iqamaNumber?.endsWith(iqamaLast4)) : undefined;
    const iqamaNumber = rosterHit?.iqamaNumber ?? null;

    let driver =
      (iqamaNumber && (await db.driver.findFirst({ where: { companyId: opts.companyId, iqamaNumber } }))) ||
      (iqamaLast4 && (await db.driver.findFirst({ where: { companyId: opts.companyId, iqamaLast4, fullNameEn: name } }))) ||
      null;
    if (!driver) {
      driver = await db.driver.create({
        data: {
          companyId: opts.companyId,
          fullNameEn: name,
          iqamaNumber,
          iqamaLast4,
          nafathStatus: nafath(rosterHit?.nafathStatus),
          status: rosterHit ? "ACTIVE" : "ONBOARDING",
        },
      });
      result.created++;
    } else if (iqamaNumber && !driver.iqamaNumber) {
      driver = await db.driver.update({ where: { id: driver.id }, data: { iqamaNumber } });
    }
    result.drivers++;
    if (!iqamaNumber) reasons.push("Full iqama number unknown (only the last 4 digits from the folder name)");
    if (rosterHit?.nafathStatus && rosterHit.nafathStatus.toLowerCase() !== "done") reasons.push(`HungerStation Nafath status: ${rosterHit.nafathStatus}`);

    if (rosterHit && platform) {
      await db.platformAccount.upsert({
        where: { platformId_externalId: { platformId: platform.id, externalId: rosterHit.externalId } },
        update: {},
        create: { companyId: opts.companyId, platformId: platform.id, driverId: driver.id, externalId: rosterHit.externalId },
      });
      result.linkedToHungerStation++;
    }

    const files = (await readdir(path.join(opts.folderPath, dir.name), { withFileTypes: true })).filter(
      (f) => f.isFile() && FILE_EXT.has(path.extname(f.name).toLowerCase()),
    );
    let hasDriverCard = false;
    for (const f of files) {
      const full = path.join(opts.folderPath, dir.name, f.name);
      if ((await stat(full)).size === 0) continue;
      const bytes = await readFile(full);
      const asset = await storeFile(opts.organizationId, `${dir.name}/${f.name}`, bytes);
      let type: DocumentType = classifyDocumentFile(f.name);
      let number: string | null = null;
      let issueDate: Date | null = null;
      let expiryDate: Date | null = null;
      let notes: string | null = null;

      if (path.extname(f.name).toLowerCase() === ".pdf") {
        const card = parseDriverCardText(await pdfText(bytes).catch(() => ""));
        if (card) {
          type = "TGA_DRIVER_CARD";
          number = card.cardNumber;
          issueDate = card.issueDate ? toDateOnly(card.issueDate) : null;
          expiryDate = card.expiryDate ? toDateOnly(card.expiryDate) : null;
          if (card.driverId && iqamaLast4 && !card.driverId.endsWith(iqamaLast4)) {
            type = "OTHER";
            notes = `Misfiled: this driver card belongs to iqama ending ${card.driverId.slice(-4)}, not this driver.`;
            reasons.push(`A driver card for a different person (iqama ending ${card.driverId.slice(-4)}) is in this folder`);
          } else if (card.driverId && !driver.iqamaNumber) {
            driver = await db.driver.update({ where: { id: driver.id }, data: { iqamaNumber: card.driverId } });
            const i = reasons.findIndex((r) => r.startsWith("Full iqama"));
            if (i >= 0) reasons.splice(i, 1);
          }
          if (card.licenseNumber) {
            const company = await db.company.findUnique({ where: { id: opts.companyId } });
            if (company && !company.tgaLicenseNumber) {
              await db.company.update({
                where: { id: company.id },
                data: {
                  tgaLicenseNumber: card.licenseNumber,
                  tgaLicenseCity: card.licenseCity,
                  tgaLicenseExpiry: card.licenseExpiry ? toDateOnly(card.licenseExpiry) : null,
                  unifiedNumber: company.unifiedNumber ?? card.moiNumber,
                },
              });
            }
          }
        }
      }
      if (type === "TGA_DRIVER_CARD") hasDriverCard = true;
      if (/screenshot/i.test(f.name)) notes = "Screenshot: check what it shows and set the document type.";

      const exists = await db.driverDocument.findFirst({ where: { driverId: driver.id, fileId: asset.id } });
      if (!exists) {
        await db.driverDocument.create({ data: { driverId: driver.id, type, number, issueDate, expiryDate, fileId: asset.id, notes } });
        result.documents++;
      }
      if (type === "PHOTO" && !driver.photoFileId) {
        driver = await db.driver.update({ where: { id: driver.id }, data: { photoFileId: asset.id } });
      }
    }
    if (!hasDriverCard) reasons.push("No TGA driver card in the folder");
    if (!files.some((f) => classifyDocumentFile(f.name) === "IQAMA")) reasons.push("No iqama copy in the folder");

    await db.driver.update({
      where: { id: driver.id },
      data: { needsReview: reasons.length > 0, reviewReason: reasons.length ? reasons.join("; ") : null },
    });
    if (reasons.length) result.needsReview.push({ driver: dir.name, reasons });
  }

  const org = opts.organizationId;
  await audit(db, { organizationId: org, userId: opts.userId, action: "import", entity: "DriverFolder", data: { folder: path.basename(opts.folderPath), drivers: result.drivers, documents: result.documents } });
  return result;
}
