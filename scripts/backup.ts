import { openDb } from "../src/db.ts";
import { backupDatabase } from "../src/backup.ts";

const db = openDb(process.env.PAWFOLIO_DB ?? "data/pawfolio.db");
console.log(`backup written: ${backupDatabase(db, process.env.PAWFOLIO_BACKUPS ?? "backups")}`);
