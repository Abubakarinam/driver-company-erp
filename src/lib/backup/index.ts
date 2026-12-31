import "server-only";
import { createHash } from "node:crypto";
import { once } from "node:events";
import { createReadStream, createWriteStream, existsSync } from "node:fs";
import { copyFile, cp, mkdir, readdir, readFile, rename, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { createInterface } from "node:readline";
import { createGunzip, createGzip } from "node:zlib";
import { Prisma } from "@prisma/client";
import { isoDay, todayUTC } from "../dates";
import { db } from "../db";

/**
 * A full copy of the database and of all stored files, made every day without anyone thinking of it.
 *
 *   <folder>/2026-12-31/data.ndjson.gz   one line for each row, exactly as the database holds it
 *   <folder>/2026-12-31/summary.json     how many rows each table has, the money sums and a checksum
 *   <folder>/files/...                   every photo and paper, copied once and never deleted
 *
 * After writing, the copy is read back and compared. Only then it counts as good.
 */
export const backupDir = () => process.env.BACKUP_DIR || null;
const STORAGE = () => path.resolve(process.env.STORAGE_DIR ?? "./storage");
const KEEP_DAYS = 60;

interface Summary { version: 1; at: string; migration: string | null; order: string[]; tables: Record<string, number>; money: Record<string, string>; sha256: string }

/** Money columns whose sum must be the same in the copy. */
const MONEY: [table: string, column: string][] = [["DriverTransaction", "amount"], ["CashEntry", "amount"], ["CashHandover", "amount"], ["VehicleExpense", "amount"], ["DriverCost", "total"], ["DriverCost", "driverPart"], ["SalaryLine", "net"], ["SalaryLine", "pay"], ["SalaryRow", "net"]];

const cents = (s: string) => { const m = /^(-?)(\d+)(?:\.(\d{1,2})\d*)?$/.exec(s); if (!m) throw new Error(`Not an amount: ${s}`); const v = BigInt(m[2]) * 100n + BigInt((m[3] ?? "").padEnd(2, "0")); return m[1] ? -v : v; };
const asText = (v: bigint) => `${v < 0n ? "-" : ""}${(v < 0n ? -v : v) / 100n}.${String((v < 0n ? -v : v) % 100n).padStart(2, "0")}`;

type Q = Prisma.TransactionClient;
const ident = (s: string) => { if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(s)) throw new Error("Unexpected table name"); return Prisma.raw(`"${s}"`); };

/** Tables in an order in which they can be filled again: a table comes after the ones it points to. */
async function tableOrder(tx: Q) {
  const names = (await tx.$queryRaw<{ t: string }[]>`SELECT table_name AS t FROM information_schema.tables WHERE table_schema = current_schema() AND table_type = 'BASE TABLE' ORDER BY 1`).map((x) => x.t).filter((t) => t !== "_prisma_migrations");
  const links = await tx.$queryRaw<{ child: string; parent: string }[]>`
    SELECT DISTINCT c.relname AS child, p.relname AS parent FROM pg_constraint k JOIN pg_class c ON c.oid = k.conrelid JOIN pg_class p ON p.oid = k.confrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace WHERE k.contype = 'f' AND n.nspname = current_schema() AND c.oid <> p.oid`;
  const out: string[] = [];
  while (out.length < names.length) {
    const next = names.filter((t) => !out.includes(t) && links.every((l) => l.child !== t || out.includes(l.parent)));
    if (!next.length) { out.push(...names.filter((t) => !out.includes(t))); break; }
    out.push(...next);
  }
  return out;
}

async function writeData(file: string): Promise<Summary> {
  const gz = createGzip({ level: 6 });
  const sink = createWriteStream(file);
  gz.pipe(sink);
  const hash = createHash("sha256");
  const put = async (line: string) => { hash.update(line); if (!gz.write(line)) await once(gz, "drain"); };
  const summary = await db.$transaction(async (tx) => {
    const order = await tableOrder(tx);
    const tables: Record<string, number> = {};
    const money: Record<string, string> = {};
    for (const t of order) {
      let n = 0;
      // Read in parts, so the memory stays small also after years. The order by ctid is fixed inside one snapshot.
      for (let at = 0; ; at += 500) {
        const rows = await tx.$queryRaw<{ j: string }[]>(Prisma.sql`SELECT row_to_json(x)::text AS j FROM ${ident(t)} x ORDER BY x.ctid LIMIT 500 OFFSET ${at}`);
        for (const r of rows) await put(`{"t":${JSON.stringify(t)},"r":${r.j}}\n`);
        n += rows.length;
        if (rows.length < 500) break;
      }
      tables[t] = n;
    }
    for (const [t, c] of MONEY) if (order.includes(t)) money[`${t}.${c}`] = asText(cents((await tx.$queryRaw<{ s: string }[]>(Prisma.sql`SELECT COALESCE(SUM(${ident(c)}), 0)::numeric(20,2)::text AS s FROM ${ident(t)}`))[0].s));
    const last = await tx.$queryRaw<{ m: string }[]>`SELECT migration_name AS m FROM "_prisma_migrations" WHERE finished_at IS NOT NULL ORDER BY finished_at DESC, migration_name DESC LIMIT 1`.catch(() => []);
    return { version: 1 as const, at: new Date().toISOString(), migration: last[0]?.m ?? null, order, tables, money };
  }, { isolationLevel: "RepeatableRead", timeout: 600_000, maxWait: 30_000 });
  gz.end();
  await once(sink, "finish");
  return { ...summary, sha256: hash.digest("hex") };
}

/** Reads the copy back from the disk and counts again. */
async function verify(file: string, s: Summary) {
  const hash = createHash("sha256");
  const tables: Record<string, number> = Object.fromEntries(s.order.map((t) => [t, 0]));
  const money: Record<string, bigint> = Object.fromEntries(Object.keys(s.money).map((k) => [k, 0n]));
  const stream = createReadStream(file).pipe(createGunzip());
  for await (const line of createInterface({ input: stream, crlfDelay: Infinity })) {
    hash.update(`${line}\n`);
    const { t, r } = JSON.parse(line) as { t: string; r: Record<string, unknown> };
    tables[t] += 1;
    for (const [mt, c] of MONEY) if (mt === t && r[c] !== null && `${t}.${c}` in money) {
      // The amount is taken from the text, never from a floating number.
      const m = new RegExp(`"${c}":(-?\\d+(?:\\.\\d+)?)`).exec(line);
      if (m) money[`${t}.${c}`] += cents(m[1]);
    }
  }
  if (hash.digest("hex") !== s.sha256) throw new Error("The copy could not be read back correctly");
  for (const [t, n] of Object.entries(s.tables)) if (tables[t] !== n) throw new Error(`Rows are missing in the copy: ${t}`);
  for (const [k, v] of Object.entries(s.money)) if (asText(money[k]) !== v) throw new Error(`A sum is different in the copy: ${k}`);
}

/** Copies files that are not there yet. Nothing is ever deleted from the copy. */
async function copyFiles(to: string): Promise<{ count: number; size: number }> {
  let count = 0, size = 0;
  const inDb = process.env.STORAGE_DRIVER === "database"; // then the files are rows and already in the data file
  const from = STORAGE();
  if (inDb || !existsSync(from)) return { count, size };
  const walk = async (dir: string) => {
    for (const e of await readdir(path.join(from, dir), { withFileTypes: true })) {
      const rel = path.join(dir, e.name);
      if (e.isDirectory()) { await walk(rel); continue; }
      const s = await stat(path.join(from, rel));
      count += 1; size += s.size;
      const target = path.join(to, rel);
      if (existsSync(target) && (await stat(target)).size === s.size) continue;
      await mkdir(path.dirname(target), { recursive: true });
      await copyFile(path.join(from, rel), `${target}.part`);
      await rename(`${target}.part`, target);
    }
  };
  await walk("");
  return { count, size };
}

/** A second place is only accepted when something can really be written there. */
export async function tryFolder(folder: string) {
  await mkdir(folder, { recursive: true });
  const probe = path.join(folder, ".copy-test");
  await writeFile(probe, "ok");
  await rm(probe, { force: true });
}

/** Keeps the last days and the first copy of every month, for ever. */
async function tidy(root: string) {
  const days = (await readdir(root)).filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)).sort();
  const firsts = new Set(days.filter((d, i) => i === 0 || days[i - 1].slice(0, 7) !== d.slice(0, 7)));
  const limit = isoDay(new Date(todayUTC().getTime() - KEEP_DAYS * 86_400_000));
  for (const d of days) if (d < limit && !firsts.has(d)) await rm(path.join(root, d), { recursive: true, force: true });
}

let running: Promise<{ ok: boolean; message: string | null }> | null = null;

export function backupNow(byHand = false) {
  running ??= make(byHand).finally(() => { running = null; });
  return running;
}

async function make(byHand: boolean) {
  const root = backupDir();
  if (!root) return { ok: false, message: "No backup folder is set" };
  const day = isoDay(todayUTC());
  const work = path.join(root, `.${day}.part`);
  const folder = path.join(root, day);
  const second = (await db.organization.findFirst({ where: { backupPath: { not: null } }, select: { backupPath: true } }))?.backupPath ?? null;
  try {
    await rm(work, { recursive: true, force: true });
    await mkdir(work, { recursive: true });
    const summary = await writeData(path.join(work, "data.ndjson.gz"));
    await verify(path.join(work, "data.ndjson.gz"), summary);
    await writeFile(path.join(work, "summary.json"), JSON.stringify(summary, null, 2));
    // The copy of this morning is only replaced when the new one is complete and correct.
    await rm(folder, { recursive: true, force: true });
    await rename(work, folder);
    const files = await copyFiles(path.join(root, "files"));
    await tidy(root);
    let secondOk: boolean | null = null;
    let message: string | null = null;
    if (second) {
      try {
        await mkdir(second, { recursive: true });
        await cp(folder, path.join(second, day), { recursive: true, force: true });
        await copyFiles(path.join(second, "files"));
        if ((await readFile(path.join(second, day, "data.ndjson.gz"))).length !== (await stat(path.join(folder, "data.ndjson.gz"))).size) throw new Error("size");
        await tidy(second);
        secondOk = true;
      } catch (e) {
        secondOk = false;
        message = `Second folder: ${e instanceof Error ? e.message : "failed"}`.slice(0, 300);
      }
    }
    const rows = Object.values(summary.tables).reduce((a, n) => a + n, 0);
    const size = (await stat(path.join(folder, "data.ndjson.gz"))).size + files.size;
    await db.backupRun.create({ data: { folder, second, secondOk, ok: true, rows, files: files.count, sizeBytes: BigInt(size), message, byHand } });
    return { ok: secondOk !== false, message };
  } catch (e) {
    const message = (e instanceof Error ? e.message : "failed").slice(0, 300);
    await rm(work, { recursive: true, force: true }).catch(() => {});
    await db.backupRun.create({ data: { folder, second, ok: false, message, byHand } }).catch(() => {});
    return { ok: false, message };
  }
}

/** Every hour: when today has no good copy yet, make one. So a computer that was off in the morning still gets it. */
export function startBackupClock() {
  const g = globalThis as { backupClock?: NodeJS.Timeout };
  if (g.backupClock || !backupDir()) return;
  const look = async () => {
    try {
      const last = await db.backupRun.findFirst({ where: { ok: true }, orderBy: { at: "desc" }, select: { at: true } });
      if (!last || isoDay(new Date(last.at.getTime() + 3 * 3_600_000)) < isoDay(todayUTC())) await backupNow();
    } catch (e) {
      console.error("backup:", e instanceof Error ? e.message : e);
    }
  };
  setTimeout(look, 60_000).unref();
  g.backupClock = setInterval(look, 3_600_000);
  g.backupClock.unref();
}

export async function lastBackups() {
  const [good, recent] = await Promise.all([db.backupRun.findFirst({ where: { ok: true }, orderBy: { at: "desc" } }), db.backupRun.findMany({ orderBy: { at: "desc" }, take: 5 })]);
  const view = (b: (typeof recent)[number]) => ({ id: b.id, at: b.at.toISOString(), ok: b.ok, rows: b.rows, files: b.files, mb: Math.round(Number(b.sizeBytes) / 104_857.6) / 10, folder: b.folder, second: b.second, secondOk: b.secondOk, message: b.message, byHand: b.byHand });
  return { on: Boolean(backupDir()), folder: backupDir(), good: good ? view(good) : null, recent: recent.map(view) };
}
export type Backups = Awaited<ReturnType<typeof lastBackups>>;
