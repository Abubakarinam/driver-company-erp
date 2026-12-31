/** Runs once when the server starts. The condition has this shape because the import must be left out of the edge build. */
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { startBackupClock } = await import("./lib/backup");
    startBackupClock();
  }
}
