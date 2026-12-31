import { createHash, randomUUID } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { db } from "./db";
import { UserError } from "./errors";

const ROOT = path.resolve(process.env.STORAGE_DIR ?? "./storage");
/** "database" keeps file bytes in PostgreSQL, for servers without a permanent disk. */
const IN_DATABASE = process.env.STORAGE_DRIVER === "database";

export const MAX_FILE_BYTES = 15 * 1024 * 1024;

const MIME_BY_EXT: Record<string, string> = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".jfif": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".pdf": "application/pdf",
  ".xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
};

export function mimeFromName(name: string): string {
  return MIME_BY_EXT[path.extname(name).toLowerCase()] ?? "application/octet-stream";
}

async function write(storageKey: string, bytes: Buffer) {
  if (IN_DATABASE) {
    await db.fileContent.create({ data: { storageKey, bytes: new Uint8Array(bytes) } });
    return;
  }
  const fullPath = path.join(ROOT, storageKey);
  await mkdir(path.dirname(fullPath), { recursive: true });
  await writeFile(fullPath, bytes);
}

export async function readStoredFile(storageKey: string): Promise<Buffer> {
  if (IN_DATABASE) {
    const row = await db.fileContent.findUniqueOrThrow({ where: { storageKey } });
    return Buffer.from(row.bytes);
  }
  const fullPath = path.join(ROOT, storageKey);
  if (!fullPath.startsWith(ROOT + path.sep)) throw new Error("Invalid storage key");
  return readFile(fullPath);
}

/** Stores a file and returns its FileAsset. Identical content is stored once per organization. */
export async function storeFile(organizationId: string, originalName: string, bytes: Buffer) {
  const sha256 = createHash("sha256").update(bytes).digest("hex");
  const existing = await db.fileAsset.findFirst({ where: { organizationId, sha256 } });
  if (existing) return existing;

  const ext = path.extname(originalName).toLowerCase() || ".bin";
  const storageKey = `${organizationId}/${sha256.slice(0, 2)}/${randomUUID()}${ext}`;
  await write(storageKey, bytes);

  return db.fileAsset.create({
    data: { organizationId, storageKey, originalName, mimeType: mimeFromName(originalName), sizeBytes: bytes.length, sha256 },
  });
}

/** Saves a photo or PDF from a form. Returns null when no file was chosen. */
export async function saveUpload(organizationId: string, value: FormDataEntryValue | null) {
  if (!(value instanceof File) || value.size === 0) return null;
  if (value.size > MAX_FILE_BYTES) throw new UserError("fileTooBig");
  const mime = mimeFromName(value.name);
  if (!mime.startsWith("image/") && mime !== "application/pdf") throw new UserError("fileType");
  return storeFile(organizationId, value.name, Buffer.from(await value.arrayBuffer()));
}

/** A small WebP version of a photo, made on first use. Falls back to the original when it cannot be made. */
export async function readThumbnail(storageKey: string, width: number): Promise<{ bytes: Buffer; mime: string } | null> {
  const key = `thumbs/${storageKey.replace(/\.[^.]+$/, "")}-${width}.webp`;
  if (!IN_DATABASE) {
    const cached = await readFile(path.join(ROOT, key)).catch(() => null);
    if (cached) return { bytes: cached, mime: "image/webp" };
  }
  try {
    const { default: sharp } = await import("sharp");
    const bytes = await sharp(await readStoredFile(storageKey)).rotate().resize({ width, withoutEnlargement: true }).webp({ quality: 80 }).toBuffer();
    if (!IN_DATABASE) {
      await mkdir(path.dirname(path.join(ROOT, key)), { recursive: true });
      await writeFile(path.join(ROOT, key), bytes);
    }
    return { bytes, mime: "image/webp" };
  } catch {
    return null;
  }
}
