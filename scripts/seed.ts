import { mkdirSync, existsSync } from "node:fs";
import { dirname } from "node:path";
import { openDb } from "../src/db.ts";
import { DEMO_PASSWORD, seedDemo } from "../src/seed.ts";
import { petFriendsOf } from "../src/services/friends.ts";
import { UploadStore } from "../src/services/uploads.ts";

const path = process.env.PAWFOLIO_DB ?? "data/pawfolio.db";
if (existsSync(path)) {
  console.error(`${path} already exists. Delete it first to reseed.`);
  process.exit(1);
}
mkdirSync(dirname(path), { recursive: true });
const db = openDb(path);
const world = seedDemo(db, new UploadStore(process.env.PAWFOLIO_UPLOADS ?? "uploads"));
for (const f of petFriendsOf(db, world.buck.id)) {
  console.log(`@buck is friends with @${f.pet.handle} (${f.reasons.join(", ")})`);
}
console.log(`seeded ${path}. Sign in as dave@example.com or chris@example.com, password ${DEMO_PASSWORD}`);
