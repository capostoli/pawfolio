import { test } from "node:test";
import assert from "node:assert/strict";
import { openDb } from "../src/db.ts";
import { addPet, signUp } from "../src/services/profiles.ts";
import { petFriendsOf } from "../src/services/friends.ts";
import { acceptPlaydate, endPlaydate, requestPlaydate } from "../src/services/playdates.ts";
import { block } from "../src/services/blocks.ts";
import { inbox } from "../src/services/notifications.ts";

function world() {
  const db = openDb();
  const dave = signUp(db, { email: "d@x.io", handle: "dave", displayName: "Dave" });
  const pat = signUp(db, { email: "p@x.io", handle: "pat", displayName: "Pat" });
  const buck = addPet(db, dave.id, { handle: "buck", displayName: "Buck", species: "dog" });
  const rex = addPet(db, pat.id, { handle: "rex", displayName: "Rex", species: "dog" });
  return { db, dave, pat, buck, rex };
}

test("pets of strangers become friends through an accepted playdate", () => {
  const { db, dave, pat, buck, rex } = world();
  assert.equal(requestPlaydate(db, dave.id, buck.id, rex.id), "pending");
  assert.deepEqual(petFriendsOf(db, buck.id), []);
  acceptPlaydate(db, pat.id, rex.id, buck.id);
  assert.deepEqual(petFriendsOf(db, buck.id).map((f) => [f.pet.handle, f.reasons]), [["rex", ["playdate"]]]);
  endPlaydate(db, pat.id, rex.id, buck.id);
  assert.deepEqual(petFriendsOf(db, buck.id), []);
});

test("only a guardian can request or accept for a pet", () => {
  const { db, dave, pat, buck, rex } = world();
  assert.throws(() => requestPlaydate(db, pat.id, buck.id, rex.id), /not a guardian/);
  requestPlaydate(db, dave.id, buck.id, rex.id);
  assert.throws(() => acceptPlaydate(db, dave.id, rex.id, buck.id), /not a guardian/);
});

test("crossing requests auto-accept, and a block cancels the playdate friendship", () => {
  const { db, dave, pat, buck, rex } = world();
  requestPlaydate(db, dave.id, buck.id, rex.id);
  assert.equal(requestPlaydate(db, pat.id, rex.id, buck.id), "accepted");
  block(db, pat.id, dave.id);
  assert.deepEqual(petFriendsOf(db, buck.id), []);
});

test("playdate request and acceptance notify the other pet's guardians", () => {
  const { db, dave, pat, buck, rex } = world();
  requestPlaydate(db, dave.id, buck.id, rex.id);
  assert.deepEqual(inbox(db, pat.id).map((n) => [n.type, n.actor?.handle]), [["playdate_request", "buck"]]);
  acceptPlaydate(db, pat.id, rex.id, buck.id);
  assert.deepEqual(inbox(db, dave.id).map((n) => [n.type, n.actor?.handle]), [["pet_friend", "rex"]]);
});