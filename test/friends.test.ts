import { test } from "node:test";
import assert from "node:assert/strict";
import { openDb } from "../src/db.ts";
import { addPet, signUp } from "../src/services/profiles.ts";
import {
  acceptFriendship,
  friendsOf,
  petFriendsOf,
  removeFriendship,
  requestFriendship,
} from "../src/services/friends.ts";

function world() {
  const db = openDb();
  const dave = signUp(db, { email: "dave@example.com", handle: "dave", displayName: "Dave" });
  const chris = signUp(db, { email: "chris@example.com", handle: "chris", displayName: "Chris" });
  const buck = addPet(db, dave.id, { handle: "buck", displayName: "Buck", species: "dog", breed: "Labrador" });
  const cornelius = addPet(db, chris.id, { handle: "cornelius", displayName: "Cornelius", species: "lizard" });
  return { db, dave, chris, buck, cornelius };
}

test("pets are not friends before their humans are", () => {
  const { db, buck } = world();
  assert.deepEqual(petFriendsOf(db, buck.id), []);
});

test("a pending request does not make pets friends", () => {
  const { db, dave, chris, buck } = world();
  requestFriendship(db, dave.id, chris.id);
  assert.deepEqual(petFriendsOf(db, buck.id), []);
});

test("Buck and Cornelius become friends when Dave and Chris do", () => {
  const { db, dave, chris, buck, cornelius } = world();
  requestFriendship(db, dave.id, chris.id);
  acceptFriendship(db, chris.id, dave.id);
  assert.deepEqual(friendsOf(db, dave.id).map((p) => p.handle), ["chris"]);
  const buckFriends = petFriendsOf(db, buck.id);
  assert.deepEqual(buckFriends.map((f) => f.pet.handle), ["cornelius"]);
  assert.deepEqual(buckFriends[0].reasons, ["guardians_are_friends"]);
  assert.deepEqual(petFriendsOf(db, cornelius.id).map((f) => f.pet.handle), ["buck"]);
});

test("unfriending the humans unfriends the pets", () => {
  const { db, dave, chris, buck } = world();
  requestFriendship(db, dave.id, chris.id);
  acceptFriendship(db, chris.id, dave.id);
  removeFriendship(db, chris.id, dave.id);
  assert.deepEqual(petFriendsOf(db, buck.id), []);
});

test("pets that share a guardian are housemates", () => {
  const { db, dave, buck } = world();
  const daisy = addPet(db, dave.id, { handle: "daisy", displayName: "Daisy", species: "dog" });
  assert.deepEqual(
    petFriendsOf(db, buck.id).map((f) => [f.pet.handle, f.reasons]),
    [["daisy", ["housemates"]]],
  );
  assert.deepEqual(petFriendsOf(db, daisy.id).map((f) => f.pet.handle), ["buck"]);
});

test("mutual requests auto-accept", () => {
  const { db, dave, chris } = world();
  assert.equal(requestFriendship(db, dave.id, chris.id), "pending");
  assert.equal(requestFriendship(db, chris.id, dave.id), "accepted");
});

test("pets cannot send friend requests", () => {
  const { db, buck, chris } = world();
  assert.throws(() => requestFriendship(db, buck.id, chris.id), /their humans do/);
});

test("duplicate and self requests are rejected", () => {
  const { db, dave, chris } = world();
  requestFriendship(db, dave.id, chris.id);
  assert.throws(() => requestFriendship(db, dave.id, chris.id), /already sent/);
  assert.throws(() => requestFriendship(db, dave.id, dave.id), /yourself/);
});

test("handles are unique across humans and pets, case-insensitive", () => {
  const { db, dave } = world();
  assert.throws(() => addPet(db, dave.id, { handle: "Chris", displayName: "x", species: "cat" }), /taken/);
});
