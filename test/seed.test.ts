import { test } from "node:test";
import assert from "node:assert/strict";
import { openDb } from "../src/db.ts";
import { seed } from "../src/seed.ts";
import { petFriendsOf } from "../src/services/friends.ts";

test("seed tells the founding story", () => {
  const db = openDb();
  const w = seed(db);
  assert.deepEqual(petFriendsOf(db, w.buck.id).map((f) => f.pet.handle), ["cornelius"]);
});
