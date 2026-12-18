import type { DocumentType } from "@prisma/client";

/** Guesses the document type from a file name used in the company's folders. */
export function classifyDocumentFile(fileName: string): DocumentType {
  const n = fileName.toLowerCase();
  if (/iqama|iqamah|residen/.test(n)) return "IQAMA";
  if (/driver\s*card/.test(n)) return "TGA_DRIVER_CARD";
  if (/light\s*transport/.test(n)) return "LIGHT_TRANSPORT_LICENSE";
  if (/licen[cs]e/.test(n)) return "LICENSE_UNCLASSIFIED";
  if (/passport/.test(n)) return "PASSPORT";
  if (/photo|selfie|picture/.test(n)) return "PHOTO";
  if (/contract/.test(n)) return "WORK_CONTRACT";
  if (/medical/.test(n)) return "MEDICAL";
  return "OTHER";
}

/** Folder names look like "Full Name-1234" where 1234 is the last 4 digits of the iqama. */
export function parseDriverFolderName(folder: string): { name: string; iqamaLast4: string | null } {
  const m = folder.trim().match(/^(.*?)[\s-]+(\d{4})$/);
  if (!m) return { name: folder.trim().replace(/\s+/g, " "), iqamaLast4: null };
  return { name: m[1].trim().replace(/\s+/g, " "), iqamaLast4: m[2] };
}

export interface DriverCardInfo {
  cardNumber: string | null;
  driverId: string | null;
  issueDate: string | null;
  expiryDate: string | null;
  licenseNumber: string | null;
  licenseCity: string | null;
  licenseExpiry: string | null;
  moiNumber: string | null;
  companyName: string | null;
}

/** Reads the English labels of a TGA (Naql) driver card PDF's text. */
export function parseDriverCardText(text: string): DriverCardInfo | null {
  if (!/Driver Card/i.test(text)) return null;
  const pick = (re: RegExp) => text.match(re)?.[1]?.trim() ?? null;
  const dates = [...text.matchAll(/(?:Issue|Expiration|Expiry) Date:\s*(\d{4}-\d{2}-\d{2})/g)].map((m) => m[1]);
  return {
    cardNumber: pick(/Driver Card Number:\s*([\d.]+)/),
    driverId: pick(/Driver Id:\s*(\d{10})/),
    issueDate: dates[0] ?? null,
    expiryDate: pick(/Expiration Date:\s*(\d{4}-\d{2}-\d{2})/),
    licenseNumber: pick(/License Number:\s*([\d/]+)/),
    licenseCity: pick(/License City:\s*([A-Za-z ]+?)\s{2,}/),
    licenseExpiry: pick(/Expiry Date:\s*(\d{4}-\d{2}-\d{2})/),
    moiNumber: pick(/MOI Number:\s*(\d+)/),
    companyName: pick(/Name:\s{2,}([A-Za-z ]+?)\s{2,}/),
  };
}
