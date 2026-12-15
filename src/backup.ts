import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { type DB } from "./db.ts";
import { now } from "./clock.ts";

/**
 * A consistent copy of a live database, taken with VACUUM INTO. It is safe
 * while the server runs (SQLite reads a snapshot) and the copy is compacted.
 * Uploaded files are not in the database: back up the uploads folder too.
 */
export function backupDatabase(db: DB, dir: string): string {
  mkdirSync(dir, { recursive: true });
  const stamp = now().toISOString().replace(/[:.]/g, "-");
  const file = join(dir, `pawfolio-${stamp}.db`);
  db.prepare("VACUUM INTO ?").run(file);
  return file;
}
