import { test } from "node:test";
import assert from "node:assert/strict";
import { openDb } from "../src/db.ts";
import { seed } from "../src/seed.ts";
import { rememberPet, unrememberPet } from "../src/services/memorial.ts";
import { petFriendsOf } from "../src/services/friends.ts";

test("owner turns a pet profile into a memorial; friendships stay", () => {
  const db = openDb();
  const w = seed(db);
  assert.throws(() => rememberPet(db, w.chris.id, w.buck.id), /owner/);
  const buck = rememberPet(db, w.dave.id, w.buck.id);
  assert.ok(buck.remembered_at);
  assert.deepEqual(petFriendsOf(db, w.buck.id).map((f) => f.pet.handle), ["cornelius"]);
  assert.throws(() => rememberPet(db, w.dave.id, w.buck.id), /already/);
  assert.equal(unrememberPet(db, w.dave.id, w.buck.id).remembered_at, null);
  assert.throws(() => rememberPet(db, w.dave.id, w.dave.id), /only pet/);
});
