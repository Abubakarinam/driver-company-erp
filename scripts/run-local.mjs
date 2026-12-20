#!/usr/bin/env node
/**
 * One-command local run, for owners who just want to open the system on their own computer.
 *
 *   Windows: double-click start-windows.bat
 *   Any OS:  npm run local
 *
 * First run: creates .env, starts a private PostgreSQL database inside ./local-data (no install, no admin
 * rights), creates the tables and the owner login, asks for the rider documents folder to import, builds the
 * app, then opens http://localhost:3000. Later runs just start the database and the app.
 */
import { spawn, spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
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

const marker = (name) => path.join(DATA, `.${name}-done`);
const done = (name) => existsSync(marker(name));
const markDone = (name) => writeFileSync(marker(name), new Date().toISOString());

async function startDatabase() {
  const { default: EmbeddedPostgres } = await import("embedded-postgres");
  const dir = path.join(DATA, "postgres");
  const pg = new EmbeddedPostgres({ databaseDir: dir, user: "erp", password: "erp", port: DB_PORT, persistent: true, onLog: () => {} });
  if (!existsSync(path.join(dir, "PG_VERSION"))) {
    step("Creating the private database (first run only)");
    await pg.initialise();
  }
  await pg.start();
  try {
    await pg.createDatabase("erp");
  } catch {
    // already exists
  }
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
  let pg = null;
  if (env.LOCAL_DB === "embedded") {
    step("Starting the database");
    pg = await startDatabase();
  }
  const stop = async () => {
    if (pg) await pg.stop().catch(() => {});
    process.exit(0);
  };
  process.on("SIGINT", stop);
  process.on("SIGTERM", stop);

  step("Preparing the tables");
  run("npx", ["prisma", "migrate", "deploy"], env);

  if (!done("seed")) {
    step("Creating your companies, apps and owner login");
    run("npx", ["tsx", "prisma/seed.ts"], env);
    markDone("seed");
  }

  if (!done("import")) {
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

  if (!existsSync(path.join(ROOT, ".next", "BUILD_ID")) || process.argv.includes("--rebuild")) {
    step("Building the app (first run only, takes a minute or two)");
    run("npx", ["next", "build"], env);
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
  console.error(`\nSomething went wrong: ${e.message ?? e}`);
  process.exit(1);
});
