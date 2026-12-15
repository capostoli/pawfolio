import { test } from "node:test";
import assert from "node:assert/strict";
import { openDb } from "../src/db.ts";
import { seed } from "../src/seed.ts";
import { signUp } from "../src/services/profiles.ts";
import { follow, followCounts, followersOf, followingOf, unfollow } from "../src/services/follows.ts";
import { block } from "../src/services/blocks.ts";
import { petFriendsOf } from "../src/services/friends.ts";

test("anyone follows a pet; following does not make pet friends", () => {
  const db = openDb();
  const w = seed(db);
  const fan = signUp(db, { email: "fan@x.io", handle: "fan", displayName: "Fan" });
  follow(db, fan.id, w.buck.id);
  follow(db, fan.id, w.buck.id);
  assert.deepEqual(followersOf(db, w.buck.id).map((p) => p.handle), ["fan"]);
  assert.deepEqual(followingOf(db, fan.id).map((p) => p.handle), ["buck"]);
  assert.deepEqual(followCounts(db, w.buck.id), { followers: 1, following: 0 });
  assert.deepEqual(petFriendsOf(db, w.buck.id).map((f) => f.pet.handle), ["cornelius"]);
  unfollow(db, fan.id, w.buck.id);
  assert.deepEqual(followCounts(db, w.buck.id).followers, 0);
});

test("pets do not follow; blocks remove follows and stop new ones", () => {
  const db = openDb();
  const w = seed(db);
  const troll = signUp(db, { email: "t@x.io", handle: "troll", displayName: "Troll" });
  assert.throws(() => follow(db, w.buck.id, w.cornelius.id), /only humans/);
  follow(db, troll.id, w.buck.id);
  follow(db, troll.id, w.dave.id);
  block(db, w.dave.id, troll.id);
  assert.deepEqual(followingOf(db, troll.id), []);
  assert.throws(() => follow(db, troll.id, w.buck.id), /cannot follow/);
});
