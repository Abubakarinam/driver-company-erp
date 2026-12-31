/** Writes the made-up company of DATABASE_URL into BACKUP_DIR, in the same checked format as the daily copy. */
import { db } from "../../src/lib/db";
import { backupNow } from "../../src/lib/backup";

async function main() {
  const r = await backupNow(true);
  await db.$disconnect();
  if (!r.ok) throw new Error(r.message ?? "The sample could not be packed");
}
main().catch((e) => { console.error(e); process.exit(1); });
