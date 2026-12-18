import { createHash, randomUUID } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { db } from "./db";

const ROOT = path.resolve(process.env.STORAGE_DIR ?? "./storage");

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

/** Stores a file and returns its FileAsset. Identical content is stored once per organization. */
export async function storeFile(organizationId: string, originalName: string, bytes: Buffer) {
  const sha256 = createHash("sha256").update(bytes).digest("hex");
  const existing = await db.fileAsset.findFirst({ where: { organizationId, sha256 } });
  if (existing) return existing;

  const ext = path.extname(originalName).toLowerCase() || ".bin";
  const storageKey = `${organizationId}/${sha256.slice(0, 2)}/${randomUUID()}${ext}`;
  const fullPath = path.join(ROOT, storageKey);
  await mkdir(path.dirname(fullPath), { recursive: true });
  await writeFile(fullPath, bytes);

  return db.fileAsset.create({
    data: {
      organizationId,
      storageKey,
      originalName,
      mimeType: mimeFromName(originalName),
      sizeBytes: bytes.length,
      sha256,
    },
  });
}

export async function readStoredFile(storageKey: string): Promise<Buffer> {
  const fullPath = path.join(ROOT, storageKey);
  if (!fullPath.startsWith(ROOT + path.sep)) throw new Error("Invalid storage key");
  return readFile(fullPath);
}
