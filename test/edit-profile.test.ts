import { test } from "node:test";
import assert from "node:assert/strict";
import { openDb } from "../src/db.ts";
import { seed } from "../src/seed.ts";
import { updateProfile } from "../src/services/profiles.ts";

test("guardian edits the pet; friends cannot", () => {
  const db = openDb();
  const w = seed(db);
  const buck = updateProfile(db, w.dave.id, w.buck.id, { bio: "Good boy. Loves tennis balls.", birthday: "2019-05-01" });
  assert.equal(buck.bio, "Good boy. Loves tennis balls.");
  assert.equal(buck.birthday, "2019-05-01");
  assert.throws(() => updateProfile(db, w.chris.id, w.buck.id, { bio: "hacked" }), /cannot edit/);
});

test("humans edit themselves but have no breed or birthday", () => {
  const db = openDb();
  const w = seed(db);
  assert.equal(updateProfile(db, w.dave.id, w.dave.id, { displayName: "Dave B." }).display_name, "Dave B.");
  assert.throws(() => updateProfile(db, w.dave.id, w.dave.id, { breed: "human" }), /pet profiles/);
  assert.throws(() => updateProfile(db, w.dave.id, w.dave.id, { bio: "x".repeat(301) }), /at most 300/);
});
