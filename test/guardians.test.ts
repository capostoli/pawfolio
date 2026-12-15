import { test } from "node:test";
import assert from "node:assert/strict";
import { openDb } from "../src/db.ts";
import { addPet, guardiansOf, signUp } from "../src/services/profiles.ts";
import { addCoGuardian, removeCoGuardian, roleOf, transferOwnership } from "../src/services/guardians.ts";
import { acceptFriendship, petFriendsOf, requestFriendship } from "../src/services/friends.ts";

function world() {
  const db = openDb();
  const dave = signUp(db, { email: "dave@x.io", handle: "dave", displayName: "Dave" });
  const sara = signUp(db, { email: "sara@x.io", handle: "sara", displayName: "Sara" });
  const chris = signUp(db, { email: "chris@x.io", handle: "chris", displayName: "Chris" });
  const buck = addPet(db, dave.id, { handle: "buck", displayName: "Buck", species: "dog" });
  const cornelius = addPet(db, chris.id, { handle: "cornelius", displayName: "Cornelius", species: "lizard" });
  return { db, dave, sara, chris, buck, cornelius };
}

test("owner adds a co-guardian", () => {
  const { db, dave, sara, buck } = world();
  addCoGuardian(db, dave.id, buck.id, sara.id);
  assert.equal(roleOf(db, buck.id, sara.id), "co_guardian");
  assert.deepEqual(guardiansOf(db, buck.id).map((g) => g.handle).sort(), ["dave", "sara"]);
});

test("co-guardian's friendships also make the pet friends", () => {
  const { db, dave, sara, chris, buck } = world();
  addCoGuardian(db, dave.id, buck.id, sara.id);
  requestFriendship(db, sara.id, chris.id);
  acceptFriendship(db, chris.id, sara.id);
  assert.deepEqual(petFriendsOf(db, buck.id).map((f) => f.pet.handle), ["cornelius"]);
});

test("only the owner adds guardians; co-guardian may step down", () => {
  const { db, dave, sara, chris, buck } = world();
  addCoGuardian(db, dave.id, buck.id, sara.id);
  assert.throws(() => addCoGuardian(db, sara.id, buck.id, chris.id), /owner/);
  removeCoGuardian(db, sara.id, buck.id, sara.id);
  assert.equal(roleOf(db, buck.id, sara.id), null);
});

test("owner cannot step down without transfer", () => {
  const { db, dave, buck } = world();
  assert.throws(() => removeCoGuardian(db, dave.id, buck.id, dave.id), /transfer/);
});

test("transfer ownership keeps the old owner as co-guardian", () => {
  const { db, dave, sara, buck } = world();
  transferOwnership(db, dave.id, buck.id, sara.id);
  assert.equal(roleOf(db, buck.id, sara.id), "owner");
  assert.equal(roleOf(db, buck.id, dave.id), "co_guardian");
  assert.throws(() => transferOwnership(db, dave.id, buck.id, dave.id), /owner/);
});
