import { test } from "node:test";
import assert from "node:assert/strict";
import { openDb, type DB } from "../src/db.ts";
import { signUp } from "../src/services/profiles.ts";
import { block } from "../src/services/blocks.ts";
import {
  acceptFriendship,
  friendSuggestions,
  mutualFriends,
  requestFriendship,
} from "../src/services/friends.ts";

function befriend(db: DB, a: string, b: string) {
  requestFriendship(db, a, b);
  acceptFriendship(db, b, a);
}

function people(db: DB, ...handles: string[]) {
  return Object.fromEntries(
    handles.map((h) => [h, signUp(db, { email: `${h}@x.io`, handle: h, displayName: h }).id]),
  ) as Record<string, string>;
}

test("mutual friends and friend-of-friend suggestions", () => {
  const db = openDb();
  const p = people(db, "dave", "chris", "emma", "finn", "gail");
  befriend(db, p.dave, p.chris);
  befriend(db, p.dave, p.emma);
  befriend(db, p.chris, p.finn);
  befriend(db, p.emma, p.finn);
  befriend(db, p.chris, p.gail);
  assert.deepEqual(mutualFriends(db, p.dave, p.finn).map((x) => x.handle), ["chris", "emma"]);
  const s = friendSuggestions(db, p.dave);
  assert.deepEqual(s.map((x) => [x.profile.handle, x.mutualCount]), [["finn", 2], ["gail", 1]]);
});

test("suggestions skip pending and blocked people", () => {
  const db = openDb();
  const p = people(db, "dave", "chris", "finn", "gail");
  befriend(db, p.dave, p.chris);
  befriend(db, p.chris, p.finn);
  befriend(db, p.chris, p.gail);
  requestFriendship(db, p.dave, p.finn);
  block(db, p.gail, p.dave);
  assert.deepEqual(friendSuggestions(db, p.dave), []);
});
