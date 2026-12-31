import { PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

/** On Netlify the address of the database comes under another name, and the database may sleep and need a moment to wake up. */
function connect() {
  const online = process.env.DATABASE_URL ? undefined : process.env.NETLIFY_DB_URL;
  if (!online) return new PrismaClient();
  const url = new URL(online);
  url.searchParams.set("connect_timeout", "20");
  if (url.hostname.includes("-pooler")) url.searchParams.set("pgbouncer", "true");
  return new PrismaClient({ datasourceUrl: url.toString(), transactionOptions: { maxWait: 15_000, timeout: 25_000 } });
}

export const db = globalForPrisma.prisma ?? connect();

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = db;
