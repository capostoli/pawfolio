import { test } from "node:test";
import assert from "node:assert/strict";
import { openDb } from "../src/db.ts";
import { seed } from "../src/seed.ts";
import { signUp } from "../src/services/profiles.ts";
import { addCoGuardian } from "../src/services/guardians.ts";
import { block, unblock } from "../src/services/blocks.ts";
import { acceptFriendship, friendsOf, petFriendsOf, requestFriendship } from "../src/services/friends.ts";

test("blocking ends the friendship, the pets' friendship and future requests", () => {
  const db = openDb();
  const w = seed(db);
  block(db, w.chris.id, w.dave.id);
  assert.deepEqual(friendsOf(db, w.dave.id), []);
  assert.deepEqual(petFriendsOf(db, w.buck.id), []);
  assert.throws(() => requestFriendship(db, w.dave.id, w.chris.id), /cannot send/);
  unblock(db, w.chris.id, w.dave.id);
  assert.equal(requestFriendship(db, w.dave.id, w.chris.id), "pending");
});

test("a block wins over a friendship through another guardian", () => {
  const db = openDb();
  const w = seed(db);
  const sara = signUp(db, { email: "s@x.io", handle: "sara", displayName: "Sara" });
  addCoGuardian(db, w.dave.id, w.buck.id, sara.id);
  // Sara is Buck's co-guardian and blocks Chris. Dave and Chris are still friends.
  block(db, sara.id, w.chris.id);
  assert.deepEqual(friendsOf(db, w.dave.id).map((p) => p.handle), ["chris"]);
  assert.deepEqual(petFriendsOf(db, w.buck.id), []);
  unblock(db, sara.id, w.chris.id);
  assert.deepEqual(petFriendsOf(db, w.buck.id).map((f) => f.pet.handle), ["cornelius"]);
  requestFriendship(db, sara.id, w.chris.id);
  acceptFriendship(db, w.chris.id, sara.id);
});
