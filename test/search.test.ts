import { test } from "node:test";
import assert from "node:assert/strict";
import { openDb } from "../src/db.ts";
import { seed } from "../src/seed.ts";
import { addPet, signUp } from "../src/services/profiles.ts";
import { searchProfiles } from "../src/services/search.ts";
import { block } from "../src/services/blocks.ts";

test("search ranks exact and prefix handle matches, filters by kind and species", () => {
  const db = openDb();
  const w = seed(db);
  addPet(db, w.dave.id, { handle: "buckaroo", displayName: "Buckaroo", species: "horse" });
  const s = signUp(db, { email: "s@x.io", handle: "sam", displayName: "Sam Buckley" });
  assert.deepEqual(searchProfiles(db, null, "@buck").map((p) => p.handle), ["buck", "buckaroo", "sam"]);
  assert.deepEqual(searchProfiles(db, null, "buck", { species: "Dog" }).map((p) => p.handle), ["buck"]);
  assert.deepEqual(searchProfiles(db, null, "buck", { kind: "human" }).map((p) => p.handle), ["sam"]);
  assert.deepEqual(searchProfiles(db, null, "%"), []);
  block(db, w.dave.id, s.id);
  assert.deepEqual(searchProfiles(db, s.id, "buck").map((p) => p.handle), ["sam"]);
});
