import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openDb } from "../src/db.ts";
import { seed } from "../src/seed.ts";
import { backupDatabase } from "../src/backup.ts";
import { petFriendsOf } from "../src/services/friends.ts";

test("a backup opens as a full database with the same data", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "pawfolio-bk-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const db = openDb(join(dir, "live.db"));
  const w = seed(db);
  const file = backupDatabase(db, join(dir, "backups"));
  const copy = openDb(file);
  assert.deepEqual(petFriendsOf(copy, w.buck.id).map((f) => f.pet.handle), ["cornelius"]);
  copy.close();
  db.close();
});
