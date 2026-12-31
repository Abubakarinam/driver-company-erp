#!/usr/bin/env node
/**
 * Puts a daily copy back into an EMPTY database that already has the tables.
 *   node scripts/restore-backup.mjs <folder of one day> [--files <folder with the stored files>]
 * It never writes over data: when the database holds rows, it stops. Afterwards every table and every money sum is counted again.
 * On the owner's computer use restore-windows.bat, which makes the empty database first.
 */
import { createHash } from "node:crypto";
import { createReadStream, existsSync } from "node:fs";
import { copyFile, mkdir, readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { createInterface } from "node:readline";
import { createGunzip } from "node:zlib";
import { PrismaClient } from "@prisma/client";

const folder = process.argv[2];
if (!folder || !existsSync(path.join(folder, "summary.json"))) throw new Error("Give the folder of one day, the one with summary.json and data.ndjson.gz inside.");
const at = process.argv.indexOf("--files");
const files = at > 0 ? process.argv[at + 1] : path.join(folder, "..", "files");
const s = JSON.parse(await readFile(path.join(folder, "summary.json"), "utf8"));
const db = new PrismaClient();
const name = (t) => { if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(t)) throw new Error("Unexpected name"); return `"${t}"`; };

try {
  // The copy is checked first. A damaged copy is not used.
  const hash = createHash("sha256");
  const rows = Object.fromEntries(s.order.map((t) => [t, []]));
  for await (const line of createInterface({ input: createReadStream(path.join(folder, "data.ndjson.gz")).pipe(createGunzip()), crlfDelay: Infinity })) {
    hash.update(`${line}\n`);
    const m = /^\{"t":"([A-Za-z0-9_]+)","r":(.*)\}$/s.exec(line);
    rows[m[1]].push(m[2]); // kept as text, so no amount ever passes through a floating number
  }
  if (hash.digest("hex") !== s.sha256) throw new Error("This copy is damaged. Choose another day.");

  await db.$transaction(async (tx) => {
    for (const t of s.order) if (Number((await tx.$queryRawUnsafe(`SELECT count(*)::int AS n FROM ${name(t)}`))[0].n) > 0) throw new Error(`The database is not empty (${t}). Nothing was changed.`);
    for (const t of s.order) {
      if (!rows[t].length) continue;
      const cols = Object.keys(JSON.parse(rows[t][0])).map(name).join(", ");
      // One statement for a table, so rows that point to each other are accepted.
      await tx.$executeRawUnsafe(`INSERT INTO ${name(t)} (${cols}) SELECT ${cols} FROM json_populate_recordset(null::${name(t)}, $1::json)`, `[${rows[t].join(",")}]`);
      console.log(`${t}: ${rows[t].length}`);
    }
    for (const [t, n] of Object.entries(s.tables)) if (Number((await tx.$queryRawUnsafe(`SELECT count(*)::int AS n FROM ${name(t)}`))[0].n) !== n) throw new Error(`Rows are missing: ${t}`);
    for (const [k, v] of Object.entries(s.money)) {
      const [t, c] = k.split(".");
      const now = (await tx.$queryRawUnsafe(`SELECT COALESCE(SUM(${name(c)}), 0)::numeric(20,2)::text AS s FROM ${name(t)}`))[0].s;
      if (now !== v) throw new Error(`A sum is different: ${k} is ${now}, it should be ${v}`);
    }
    await tx.$queryRawUnsafe(`SELECT setval(pg_get_serial_sequence('"Driver"', 'number'), GREATEST(1000, (SELECT COALESCE(MAX("number"), 1000) FROM "Driver")), true)::text`);
  }, { timeout: 1_800_000, maxWait: 30_000 });

  const to = path.resolve(process.env.STORAGE_DIR ?? "./storage");
  let copied = 0;
  const walk = async (dir) => {
    for (const e of await readdir(path.join(files, dir), { withFileTypes: true })) {
      const rel = path.join(dir, e.name);
      if (e.isDirectory()) await walk(rel);
      else if (!existsSync(path.join(to, rel))) { await mkdir(path.dirname(path.join(to, rel)), { recursive: true }); await copyFile(path.join(files, rel), path.join(to, rel)); copied += 1; }
    }
  };
  if (existsSync(files)) await walk("");
  console.log(`\nDone. The data of ${s.at} is back, all counts and money sums are the same. ${copied} files were copied.`);
} finally {
  await db.$disconnect();
}
