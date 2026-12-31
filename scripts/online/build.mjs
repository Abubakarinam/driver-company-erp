#!/usr/bin/env node
/**
 * The build of the online sample on Netlify: tables, the made-up company (only into an empty database), the password, then the app.
 * Safe to run again on every deploy. A company that is already there is never written over.
 */
import { spawnSync } from "node:child_process";
import bcrypt from "bcryptjs";

const given = process.env.DATABASE_URL || process.env.NETLIFY_DB_URL;
if (!given) throw new Error("NETLIFY_DB_URL is missing. Netlify makes the database when @netlify/database is in package.json.");
for (const k of ["SESSION_SECRET", "DEMO_PASSWORD"]) if (!process.env[k]) throw new Error(`${k} is missing in the settings of the Netlify project.`);
const url = new URL(given);
url.hostname = url.hostname.replace("-pooler", ""); // changing tables needs a direct line
url.searchParams.set("connect_timeout", "30");
const env = { ...process.env, DATABASE_URL: url.toString(), NEXT_PUBLIC_LIGHT_PHOTOS: "1", NEXT_TELEMETRY_DISABLED: "1" };
const run = (cmd, ...args) => {
  const r = spawnSync(cmd, args, { stdio: "inherit", env });
  if (r.status !== 0) process.exit(r.status ?? 1);
};

run("npx", "prisma", "generate");
run("npx", "prisma", "migrate", "deploy");

const { PrismaClient } = await import("@prisma/client");
const db = new PrismaClient({ datasourceUrl: url.toString() });
if ((await db.organization.count()) === 0) run("node", "scripts/restore-backup.mjs", "sample");
const passwordHash = await bcrypt.hash(process.env.DEMO_PASSWORD, 10);
const { count } = await db.user.updateMany({ where: { email: { endsWith: "@rimal.example" } }, data: { passwordHash, failedLogins: 0, lockedUntil: null } });
console.log(`The password from the settings is set for ${count} sample accounts.`);
await db.$disconnect();

run("npx", "next", "build");
