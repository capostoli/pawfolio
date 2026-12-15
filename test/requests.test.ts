import { test } from "node:test";
import assert from "node:assert/strict";
import { openDb } from "../src/db.ts";
import { signUp } from "../src/services/profiles.ts";
import { declineFriendship, friendsOf, pendingRequests, requestFriendship } from "../src/services/friends.ts";

test("pending requests show on both sides and decline removes them", () => {
  const db = openDb();
  const dave = signUp(db, { email: "d@x.io", handle: "dave", displayName: "Dave" });
  const chris = signUp(db, { email: "c@x.io", handle: "chris", displayName: "Chris" });
  requestFriendship(db, dave.id, chris.id);
  assert.deepEqual(pendingRequests(db, dave.id).outgoing.map((p) => p.handle), ["chris"]);
  assert.deepEqual(pendingRequests(db, chris.id).incoming.map((p) => p.handle), ["dave"]);
  declineFriendship(db, chris.id, dave.id);
  assert.deepEqual(pendingRequests(db, chris.id).incoming, []);
  assert.deepEqual(friendsOf(db, dave.id), []);
  assert.throws(() => declineFriendship(db, chris.id, dave.id), /no pending/);
  assert.equal(requestFriendship(db, dave.id, chris.id), "pending");
});
