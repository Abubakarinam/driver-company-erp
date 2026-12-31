#!/usr/bin/env node
/**
 * One-command local run, for owners who just want to open the system on their own computer.
 *
 *   Windows: double-click start-windows.bat
 *   Any OS:  npm run local
 *   Sample company with made-up data: start-demo-windows.bat, or npm run local -- --demo
 *   The same with new sample data (the old is kept under another name): npm run local -- --demo --fresh
 *   Put a daily copy back: restore-windows.bat, or npm run local -- --restore <folder of one day>
 *
 * Every day a full copy goes to local-data/backups. A second folder can be chosen in Settings.
 *
 * First run: creates .env, starts a private PostgreSQL database inside ./local-data (no install, no admin
 * rights), creates the tables and the owner login, asks for the rider documents folder to import, builds the
 * app, then opens http://localhost:3000. Later runs just start the database and the app.
 */
import { spawn, spawnSync } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { stdin, stdout } from "node:process";
import readline from "node:readline/promises";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DATA = path.join(ROOT, "local-data");
const ENV_FILE = path.join(ROOT, ".env");
const DB_PORT = 5433; // not 5432, so it never clashes with a PostgreSQL the computer may already have
const APP_PORT = Number(process.env.PORT ?? 3000);
const isWin = process.platform === "win32";
const DEMO = process.argv.includes("--demo");

const say = (msg = "") => console.log(msg);
const step = (msg) => say(`\n=== ${msg}`);

function parseEnv(text) {
  const out = {};
  for (const line of text.split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*"?(.*?)"?\s*$/);
    if (m) out[m[1]] = m[2];
  }
  return out;
}

function ensureEnv() {
  if (existsSync(ENV_FILE)) return parseEnv(readFileSync(ENV_FILE, "utf8"));
  const password = `Erp-${randomBytes(6).toString("base64url")}`;
  const env = {
    LOCAL_DB: "embedded",
    DATABASE_URL: `postgresql://erp:erp@localhost:${DB_PORT}/erp?schema=public`,
    SESSION_SECRET: randomBytes(32).toString("hex"),
    STORAGE_DIR: "./storage",
    SEED_OWNER_EMAIL: "owner@company.local",
    SEED_OWNER_PASSWORD: password,
  };
  writeFileSync(ENV_FILE, Object.entries(env).map(([k, v]) => `${k}="${v}"`).join("\n") + "\n");
  say("Created .env with a new private database and owner login.");
  return env;
}

function run(cmd, args, env) {
  const r = spawnSync(cmd, args, { cwd: ROOT, stdio: "inherit", env: { ...process.env, ...env }, shell: isWin });
  if (r.status !== 0) throw new Error(`"${cmd} ${args.join(" ")}" failed. Scroll up for the error.`);
}

/** Changes when any file of the app changes, so an update is built again and an unchanged app starts at once. */
function sourceHash() {
  const h = createHash("sha1");
  const walk = (p) => {
    if (statSync(p).isDirectory()) for (const f of readdirSync(p).sort()) walk(path.join(p, f));
    else h.update(path.relative(ROOT, p)).update(readFileSync(p));
  };
  for (const f of ["src", "prisma/schema.prisma", "next.config.ts", "package-lock.json"]) if (existsSync(path.join(ROOT, f))) walk(path.join(ROOT, f));
  return h.digest("hex");
}

const marker = (name) => path.join(DATA, `.${name}-done`);
const done = (name) => existsSync(marker(name));
const markDone = (name) => writeFileSync(marker(name), new Date().toISOString());

let database = null;

/**
 * Windows makes databases in the encoding of the computer, which has no Arabic letters, so UTF-8 is asked for by name.
 * A database of the wrong kind is replaced only when it is empty or holds the made-up sample company.
 */
async function ensureDatabase(pg, name) {
  const admin = pg.getPgClient();
  await admin.connect();
  try {
    const { rows } = await admin.query("SELECT pg_encoding_to_char(encoding) AS encoding FROM pg_database WHERE datname = $1", [name]);
    if (rows[0]?.encoding === "UTF8") return;
    if (rows[0]) {
      const inside = pg.getPgClient(name);
      await inside.connect();
      const tables = await inside.query("SELECT count(*)::int AS n FROM information_schema.tables WHERE table_schema = 'public'").finally(() => inside.end());
      if (name !== "erp_demo" && tables.rows[0].n > 0) return;
      await admin.query(`DROP DATABASE ${name}`);
      rmSync(marker(name === "erp_demo" ? "demo" : "seed"), { force: true });
    }
    await admin.query(`CREATE DATABASE ${name} ENCODING 'UTF8' LC_COLLATE 'C' LC_CTYPE 'C' TEMPLATE template0`);
  } finally {
    await admin.end();
  }
}

/** Before a copy is put back, today's data is only renamed. Nothing is deleted. */
async function setAside(pg, name = "erp") {
  const admin = pg.getPgClient();
  await admin.connect();
  try {
    const old = `${name}_before_${new Date().toISOString().replace(/\D/g, "").slice(0, 14)}`;
    await admin.query("SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = $1", [name]);
    await admin.query(`ALTER DATABASE ${name} RENAME TO ${old}`);
    say(`The data of now is kept in the database ${old}.`);
  } finally {
    await admin.end();
  }
  await ensureDatabase(pg, name);
}

async function startDatabase() {
  const { default: EmbeddedPostgres } = await import("embedded-postgres");
  const dir = path.join(DATA, "postgres");
  const pg = new EmbeddedPostgres({ databaseDir: dir, user: "erp", password: "erp", port: DB_PORT, persistent: true, onLog: () => {}, initdbFlags: ["--encoding=UTF8", "--locale=C"] });
  database = pg;
  if (!existsSync(path.join(dir, "PG_VERSION"))) {
    step("Creating the private database (first run only)");
    await pg.initialise();
  }
  await pg.start();
  for (const name of ["erp", "erp_demo"]) await ensureDatabase(pg, name);
  return pg;
}

const unquote = (s) => s.trim().replace(/^["']|["']$/g, "").trim();

function argValue(name) {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

function openBrowser(url) {
  const [cmd, args] = isWin ? ["cmd", ["/c", "start", "", url]] : process.platform === "darwin" ? ["open", [url]] : ["xdg-open", [url]];
  try {
    const child = spawn(cmd, args, { stdio: "ignore", detached: true });
    child.on("error", () => {}); // no browser available; the URL is printed anyway
    child.unref();
  } catch {
    // same as above
  }
}

async function main() {
  mkdirSync(DATA, { recursive: true });
  const env = ensureEnv();
  if (DEMO) {
    if (env.LOCAL_DB !== "embedded") throw new Error("The sample company needs the private database. Remove .env and start again.");
    Object.assign(env, { DATABASE_URL: `postgresql://erp:erp@localhost:${DB_PORT}/erp_demo?schema=public`, STORAGE_DIR: "./storage-demo", DEMO_MODE: "1", SEED_OWNER_EMAIL: "manager@rimal.example", SEED_OWNER_PASSWORD: "demo1234" });
  }
  env.BACKUP_DIR ??= path.join(DATA, DEMO ? "backups-demo" : "backups");
  const restore = DEMO ? undefined : argValue("restore");
  if (process.argv.includes("--restore") && !(restore && existsSync(path.join(unquote(restore), "summary.json")))) throw new Error("This is not the folder of one day. It has summary.json and data.ndjson.gz inside.");
  let pg = null;
  if (env.LOCAL_DB === "embedded") {
    step("Starting the database");
    pg = await startDatabase();
    if (restore) await setAside(pg);
    if (DEMO && process.argv.includes("--fresh")) {
      const files = path.join(ROOT, "storage-demo");
      if (existsSync(files)) renameSync(files, `${files}-before-${Date.now()}`);
      await setAside(pg, "erp_demo");
      rmSync(marker("demo"), { force: true });
    }
  }
  const stop = async () => {
    if (pg) await pg.stop().catch(() => {});
    process.exit(0);
  };
  process.on("SIGINT", stop);
  process.on("SIGTERM", stop);

  step("Preparing the tables");
  run("npx", ["prisma", "migrate", "deploy"], env);
  // The database client is made again after an update, and when a computer skipped the install scripts of packages.
  const client = path.join(ROOT, "node_modules", ".prisma", "client", "schema.prisma");
  const plain = (f) => readFileSync(f, "utf8").replace(/\s+/g, " ");
  if (!existsSync(client) || plain(client) !== plain(path.join(ROOT, "prisma", "schema.prisma"))) run("npx", ["prisma", "generate"], env);

  if (restore) {
    step("Putting the copy back");
    run("node", ["scripts/restore-backup.mjs", isWin ? `"${unquote(restore)}"` : unquote(restore)], env);
    markDone("seed");
    markDone("import");
  }

  if (DEMO) {
    if (!done("demo")) {
      step("Filling the sample company with made-up drivers, cars and petty cash");
      run("npx", ["tsx", "prisma/demo/index.ts"], env);
      markDone("demo");
    }
  } else if (!done("seed")) {
    step("Creating your companies, apps and owner login");
    run("npx", ["tsx", "prisma/seed.ts"], env);
    markDone("seed");
  }

  if (!DEMO && !done("import")) {
    let folder = argValue("folder");
    let report = argValue("hs-report");
    if (!folder && stdin.isTTY) {
      const rl = readline.createInterface({ input: stdin, output: stdout });
      say("\nTo load your riders, drag the folder with the rider document folders (for example \"Hps Documents\")");
      folder = unquote(await rl.question("into this window and press Enter. Or just press Enter to skip: "));
      if (folder) {
        say("\nOptional: drag a HungerStation monthly salary Excel file here to link riders to their HungerStation IDs.");
        report = unquote(await rl.question("Or just press Enter to skip: "));
      }
      rl.close();
    }
    if (folder) {
      if (!existsSync(folder)) throw new Error(`Folder not found: ${folder}`);
      step("Importing rider documents");
      const args = ["tsx", "scripts/import-hps-folder.ts", folder];
      if (report) args.push("--hs-report", report);
      if (argValue("company")) args.push("--company", argValue("company"));
      run("npx", args, env);
    }
    markDone("import");
  }

  const hash = sourceHash();
  const built = done("build") ? readFileSync(marker("build"), "utf8") : "";
  if (!existsSync(path.join(ROOT, ".next", "BUILD_ID")) || built !== hash || process.argv.includes("--rebuild")) {
    step("Building the app (first run and after an update, takes a minute or two)");
    run("npx", ["prisma", "generate"], env);
    run("npx", ["next", "build"], env);
    writeFileSync(marker("build"), hash);
  }

  step("Starting the app");
  const url = `http://localhost:${APP_PORT}`;
  const app = spawn("npx", ["next", "start", "-p", String(APP_PORT)], { cwd: ROOT, env: { ...process.env, ...env }, shell: isWin, stdio: ["ignore", "pipe", "inherit"] });
  let opened = false;
  app.stdout.on("data", (chunk) => {
    stdout.write(chunk);
    if (!opened && /Ready|started server/i.test(String(chunk))) {
      opened = true;
      say("\n------------------------------------------------------------");
      say(`  Open ${url}`);
      if (env.SEED_OWNER_EMAIL && env.SEED_OWNER_PASSWORD) say(`  Sign in: ${env.SEED_OWNER_EMAIL}  /  ${env.SEED_OWNER_PASSWORD}`);
      say("  Keep this window open while you use the system. Close it to stop.");
      say("------------------------------------------------------------\n");
      openBrowser(url);
    }
  });
  app.on("exit", async (code) => {
    if (pg) await pg.stop().catch(() => {});
    process.exit(code ?? 0);
  });
}

main().catch(async (e) => {
  console.error(`\nSomething went wrong: ${e?.message ?? e ?? "the database did not start. Is the system already open in another black window? Close that one first."}`);
  if (database) await database.stop().catch(() => {});
  process.exit(1);
});
