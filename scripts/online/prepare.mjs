#!/usr/bin/env node
/**
 * Makes a folder that can be put on Netlify: the last commit, plus a made-up company in sample/.
 *   DATABASE_URL=<an EMPTY scratch database> node scripts/online/prepare.mjs <new folder>
 * Nothing is taken from storage/, local-data/ or a real database: the sample is drawn fresh by prisma/demo.
 *
 * The Netlify project needs these variables: SESSION_SECRET and DEMO_PASSWORD (both secret), STORAGE_DRIVER=database, ONLINE_SAMPLE=1.
 * NETLIFY_DB_URL is set by Netlify itself, because @netlify/database is in the package list of the folder.
 */
import { execSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

const to = process.argv[2] && path.resolve(process.argv[2]);
if (!to || existsSync(to)) throw new Error("Give the path of a folder that does not exist yet.");
if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL must point to an empty scratch database.");
const sh = (cmd, cwd = process.cwd(), env = {}) => execSync(cmd, { cwd, stdio: "inherit", env: { ...process.env, ...env } });

mkdirSync(to, { recursive: true });
sh(`git archive HEAD | tar -x -C "${to}"`);
for (const f of ["tests", "docs", "vitest.config.ts", ...readdirSync(to).filter((f) => f.endsWith(".bat"))]) rmSync(path.join(to, f), { recursive: true, force: true });
copyFileSync("scripts/online/netlify.toml", path.join(to, "netlify.toml"));

// Netlify builds on one kind of Linux and runs on another, so the database client is needed for both.
const schema = path.join(to, "prisma", "schema.prisma");
const plain = readFileSync(schema, "utf8");
const both = plain.replace(/(provider = "prisma-client-js")/, `$1\n  binaryTargets = ["native", "rhel-openssl-3.0.x"]`);
if (both === plain) throw new Error("The generator block was not found in schema.prisma");
writeFileSync(schema, both);

const file = path.join(to, "package.json");
const pkg = JSON.parse(readFileSync(file, "utf8"));
for (const d of ["embedded-postgres", "vitest"]) delete pkg.devDependencies[d];
pkg.dependencies["@netlify/database"] = "^2.0.6";
writeFileSync(file, `${JSON.stringify(pkg, null, 2)}\n`);
sh("npm install --package-lock-only --ignore-scripts --no-audit --no-fund", to);

// The files are kept in the database, because an online server has no permanent disk.
const out = mkdtempSync(path.join(tmpdir(), "sample-"));
const env = { STORAGE_DRIVER: "database", BACKUP_DIR: out };
sh("npx prisma migrate deploy", process.cwd(), env);
sh("npx tsx prisma/demo/index.ts", process.cwd(), env);
sh("npx tsx scripts/online/pack.ts", process.cwd(), { ...env, NODE_OPTIONS: "--conditions=react-server" });
const day = readdirSync(out).find((d) => /^\d{4}-\d{2}-\d{2}$/.test(d));
mkdirSync(path.join(to, "sample"));
for (const f of ["data.ndjson.gz", "summary.json"]) copyFileSync(path.join(out, day, f), path.join(to, "sample", f));
rmSync(out, { recursive: true, force: true });
console.log(`\nReady: ${to}`);
