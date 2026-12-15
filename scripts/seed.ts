import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { openDb } from "../src/db.ts";
import { seed } from "../src/seed.ts";
import { petFriendsOf } from "../src/services/friends.ts";

const path = process.env.PAWFOLIO_DB ?? "data/pawfolio.db";
mkdirSync(dirname(path), { recursive: true });
const db = openDb(path);
const world = seed(db);
for (const f of petFriendsOf(db, world.buck.id)) {
  console.log(`@buck is friends with @${f.pet.handle} (${f.reasons.join(", ")})`);
}
console.log(`seeded ${path}`);
