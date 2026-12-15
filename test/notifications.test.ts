import { test } from "node:test";
import assert from "node:assert/strict";
import { openDb } from "../src/db.ts";
import { addPet, signUp } from "../src/services/profiles.ts";
import { acceptFriendship, requestFriendship } from "../src/services/friends.ts";
import { inbox, markAllRead, unreadCount } from "../src/services/notifications.ts";

test("friend request, accept, and the pets hear they are friends", () => {
  const db = openDb();
  const dave = signUp(db, { email: "d@x.io", handle: "dave", displayName: "Dave" });
  const chris = signUp(db, { email: "c@x.io", handle: "chris", displayName: "Chris" });
  const buck = addPet(db, dave.id, { handle: "buck", displayName: "Buck", species: "dog" });
  const cornelius = addPet(db, chris.id, { handle: "cornelius", displayName: "Cornelius", species: "lizard" });
  requestFriendship(db, dave.id, chris.id);
  assert.deepEqual(inbox(db, chris.id).map((n) => [n.type, n.actor?.handle]), [["friend_request", "dave"]]);
  acceptFriendship(db, chris.id, dave.id);
  const daves = inbox(db, dave.id).map((n) => [n.type, n.actor?.handle, n.subject_id]).sort();
  assert.deepEqual(daves, [["friend_accepted", "chris", null], ["pet_friend", "cornelius", buck.id]].sort());
  assert.ok(inbox(db, chris.id).some((n) => n.type === "pet_friend" && n.actor?.id === buck.id && n.subject_id === cornelius.id));
  assert.equal(unreadCount(db, dave.id), 2);
  markAllRead(db, dave.id);
  assert.equal(unreadCount(db, dave.id), 0);
});
