import { test } from "node:test";
import assert from "node:assert/strict";
import { openDb } from "../src/db.ts";
import { addPet, signUp } from "../src/services/profiles.ts";

test("sign up trims names and lowercases email", () => {
  const db = openDb();
  const p = signUp(db, { email: " Dave@Example.COM ", handle: "dave", displayName: "  Dave  " });
  assert.equal(p.display_name, "Dave");
  assert.throws(
    () => signUp(db, { email: "dave@example.com", handle: "dave2", displayName: "D" }),
    /already registered/,
  );
});

test("sign up rejects bad email, empty name, bad handle", () => {
  const db = openDb();
  assert.throws(() => signUp(db, { email: "nope", handle: "dave", displayName: "D" }), /email/);
  assert.throws(() => signUp(db, { email: "a@b.co", handle: "dave", displayName: "  " }), /display name/);
  assert.throws(() => signUp(db, { email: "a@b.co", handle: "da", displayName: "D" }), /handle/);
  assert.throws(() => signUp(db, { email: "a@b.co", handle: "da ve", displayName: "D" }), /handle/);
});

test("pet species is required and normalized", () => {
  const db = openDb();
  const dave = signUp(db, { email: "d@x.io", handle: "dave", displayName: "Dave" });
  assert.throws(() => addPet(db, dave.id, { handle: "buck", displayName: "Buck", species: " " }), /species/);
  const buck = addPet(db, dave.id, { handle: "buck", displayName: "Buck", species: " Dog " });
  assert.equal(buck.species, "dog");
  assert.equal(buck.breed, null);
});

test("a pet cannot own a pet", () => {
  const db = openDb();
  const dave = signUp(db, { email: "d@x.io", handle: "dave", displayName: "Dave" });
  const buck = addPet(db, dave.id, { handle: "buck", displayName: "Buck", species: "dog" });
  assert.throws(() => addPet(db, buck.id, { handle: "flea", displayName: "Flea", species: "insect" }), /only humans/);
});
