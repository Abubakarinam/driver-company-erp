"use server";

import type { DocumentType } from "@prisma/client";
import { audit } from "@/lib/audit";
import { flag, oneOf, opt, optDay, run, str, type Context, type Result } from "@/lib/actions";
import { db } from "@/lib/db";
import { DOC_TYPES, FILE_SLOTS } from "@/lib/documents";
import { UserError } from "@/lib/errors";
import { fill, plural } from "@/lib/format";
import { paperName } from "@/lib/paper-words";
import { saveUpload } from "@/lib/storage";

/** Types that share one place in the driver's file. A new iqama replaces the old one; "other" papers pile up. */
const samePlace = (type: DocumentType): DocumentType[] => (type === "OTHER" ? [] : (FILE_SLOTS.find((s) => s.types.includes(type))?.types ?? [type]));

const latin = (s: string | null) => s?.replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d))) ?? null;

async function driverOf(c: Context, id: string) {
  const d = await db.driver.findFirst({ where: { id, company: { organizationId: c.actor.organizationId } } });
  if (!d) throw new UserError("driverRequired");
  return d;
}

function fields(fd: FormData, type: DocumentType) {
  const number = latin(opt(fd, "number"));
  const issueDate = optDay(fd, "issueDate");
  const expiryDate = optDay(fd, "expiryDate");
  if (type === "IQAMA" && number && !/^[12]\d{9}$/.test(number.replace(/\s/g, ""))) throw new UserError("iqamaFormat");
  if (issueDate && expiryDate && expiryDate < issueDate) throw new UserError("expiryBeforeIssue");
  return { number: type === "IQAMA" ? (number?.replace(/\s/g, "") ?? null) : number, issueDate, expiryDate, notes: opt(fd, "notes") };
}

/** The iqama number on the card is also the driver's own number, so both stay the same. */
async function numberToDriver(c: Context, driverId: string, type: DocumentType, number: string | null) {
  if (!number || (type !== "IQAMA" && type !== "PASSPORT")) return;
  if (type === "PASSPORT") {
    await db.driver.update({ where: { id: driverId }, data: { passportNumber: number.toUpperCase() } });
    return;
  }
  const taken = await db.driver.findFirst({ where: { iqamaNumber: number, company: { organizationId: c.actor.organizationId }, NOT: { id: driverId } } });
  if (taken) throw new UserError("iqamaTaken", { name: taken.fullNameEn });
  await db.driver.update({ where: { id: driverId }, data: { iqamaNumber: number, iqamaLast4: number.slice(-4) } });
}

export async function addDocumentAction(fd: FormData): Promise<Result> {
  return run("documents.edit", async (c) => {
    const d = await driverOf(c, str(fd, "driverId"));
    const type = oneOf(fd, "type", DOC_TYPES);
    const f = fields(fd, type);
    const front = await saveUpload(c.actor.organizationId, fd.get("front"));
    const back = await saveUpload(c.actor.organizationId, fd.get("back"));
    if (!front && !f.number && !f.expiryDate) throw new UserError("fileRequired");
    await numberToDriver(c, d.id, type, f.number);
    const old = await db.driverDocument.findMany({ where: { driverId: d.id, type: { in: samePlace(type) }, replacedAt: null } });
    await db.$transaction(async (tx) => {
      if (old.length) await tx.driverDocument.updateMany({ where: { id: { in: old.map((x) => x.id) } }, data: { replacedAt: new Date() } });
      await tx.driverDocument.create({ data: { ...f, driverId: d.id, type, fileId: front?.id ?? null, backFileId: back?.id ?? null, verified: flag(fd, "verified") } });
      if (type === "PHOTO" && front) await tx.driver.update({ where: { id: d.id }, data: { photoFileId: front.id } });
      await audit(tx, { ...c.actor, action: old.length ? "renew" : "add", entity: "Document", entityId: d.id, data: { doc: type, name: d.fullNameEn } });
    });
    const m = c.t.docs.done;
    return { message: fill(old.length ? m.renewed : m.added, { name: c.t.labels.doc[type] }) };
  });
}

async function docOf(c: Context, id: string) {
  const doc = await db.driverDocument.findFirst({ where: { id, driver: { company: { organizationId: c.actor.organizationId } } }, include: { driver: { select: { id: true, fullNameEn: true } } } });
  if (!doc) throw new UserError("documentNotFound");
  return doc;
}

export async function updateDocumentAction(fd: FormData): Promise<Result> {
  return run("documents.edit", async (c) => {
    const doc = await docOf(c, str(fd, "id"));
    const type = oneOf(fd, "type", DOC_TYPES, doc.type);
    const f = fields(fd, type);
    const front = await saveUpload(c.actor.organizationId, fd.get("front"));
    const back = await saveUpload(c.actor.organizationId, fd.get("back"));
    await numberToDriver(c, doc.driver.id, type, f.number);
    await db.$transaction(async (tx) => {
      await tx.driverDocument.update({
        where: { id: doc.id },
        data: { ...f, type, ...(front ? { fileId: front.id } : {}), ...(back ? { backFileId: back.id } : {}), verified: flag(fd, "verified") },
      });
      if (type === "PHOTO" && front) await tx.driver.update({ where: { id: doc.driver.id }, data: { photoFileId: front.id } });
      await audit(tx, { ...c.actor, action: "update", entity: "Document", entityId: doc.driver.id, data: { doc: type, name: doc.driver.fullNameEn } });
    });
    return { message: c.t.docs.done.saved };
  });
}

export async function verifyDocumentAction(id: string): Promise<Result> {
  return run("documents.edit", async (c) => {
    const doc = await docOf(c, String(id));
    await db.driverDocument.update({ where: { id: doc.id }, data: { verified: true } });
    await audit(db, { ...c.actor, action: "verify", entity: "Document", entityId: doc.driver.id, data: { doc: doc.type, name: doc.driver.fullNameEn } });
    return { message: c.t.docs.done.verified };
  });
}

/** Leaves the file but is never deleted: it moves to the older papers. */
export async function removeDocumentAction(id: string): Promise<Result> {
  return run("documents.edit", async (c) => {
    const doc = await docOf(c, String(id));
    await db.driverDocument.update({ where: { id: doc.id }, data: { replacedAt: new Date() } });
    await audit(db, { ...c.actor, action: "remove", entity: "Document", entityId: doc.driver.id, data: { doc: doc.type, name: doc.driver.fullNameEn } });
    return { message: c.t.docs.done.removed };
  });
}

export async function addManyDocumentsAction(fd: FormData): Promise<Result> {
  return run("documents.edit", async (c) => {
    const d = await driverOf(c, str(fd, "driverId"));
    const files = fd.getAll("files");
    const types = fd.getAll("types").map(String);
    if (!files.length) throw new UserError("fileRequired");
    let n = 0;
    for (const [i, file] of files.slice(0, 20).entries()) {
      const type = DOC_TYPES.includes(types[i] as DocumentType) ? (types[i] as DocumentType) : "OTHER";
      const saved = await saveUpload(c.actor.organizationId, file);
      if (!saved) continue;
      const present = type === "OTHER" ? null : await db.driverDocument.findFirst({ where: { driverId: d.id, type: { in: samePlace(type) }, replacedAt: null } });
      // A second photo of the same card is its back side.
      if (present && present.fileId && !present.backFileId && type !== "PHOTO") {
        await db.driverDocument.update({ where: { id: present.id }, data: { backFileId: saved.id } });
      } else if (present && !present.fileId) {
        await db.driverDocument.update({ where: { id: present.id }, data: { fileId: saved.id } });
      } else {
        if (present) await db.driverDocument.update({ where: { id: present.id }, data: { replacedAt: new Date() } });
        await db.driverDocument.create({ data: { driverId: d.id, type, fileId: saved.id } });
      }
      if (type === "PHOTO") await db.driver.update({ where: { id: d.id }, data: { photoFileId: saved.id } });
      await audit(db, { ...c.actor, action: "add", entity: "Document", entityId: d.id, data: { doc: type, name: d.fullNameEn } });
      n += 1;
    }
    return { message: plural(c.t.docs.done.many, n, c.locale) };
  });
}

/** Renewing a car's registration or insurance from the documents page. */
export async function renewCarPaperAction(fd: FormData): Promise<Result> {
  return run("cars.edit", async (c) => {
    const v = await db.vehicle.findFirst({ where: { id: str(fd, "vehicleId"), company: { organizationId: c.actor.organizationId } } });
    if (!v) throw new UserError("carRequired");
    const paper = oneOf(fd, "paper", ["registration", "insurance", "inspection", "permit"] as const);
    const until = optDay(fd, "expiryDate");
    if (!until) throw new UserError("dateRequired");
    const number = opt(fd, "number");
    await db.vehicle.update({
      where: { id: v.id },
      data: paper === "inspection" ? { inspectionExpiry: until } : paper === "permit" ? { permitExpiry: until } : paper === "registration" ? { registrationExpiry: until, ...(number ? { registrationSerial: number } : {}) } : { insuranceExpiry: until, ...(number ? { insurancePolicy: number } : {}) },
    });
    await audit(db, { ...c.actor, action: "update", entity: "Vehicle", entityId: v.id, data: { plate: v.plateNumber } });
    return { message: fill(c.t.docs.done.renewed, { name: paperName(paper, c.t) }) };
  });
}
