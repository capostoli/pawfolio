import { test } from "node:test";
import assert from "node:assert/strict";
import { openDb } from "../src/db.ts";
import { seed } from "../src/seed.ts";
import { addPet } from "../src/services/profiles.ts";
import { explainPetFriendship } from "../src/services/explain.ts";

test("explains why Buck and Cornelius are friends", () => {
  const db = openDb();
  const w = seed(db);
  assert.deepEqual(explainPetFriendship(db, w.buck.id, w.cornelius.id), ["@dave and @chris are friends"]);
  assert.deepEqual(explainPetFriendship(db, w.cornelius.id, w.buck.id), ["@chris and @dave are friends"]);
});

test("explains housemates and returns nothing for strangers", () => {
  const db = openDb();
  const w = seed(db);
  const daisy = addPet(db, w.dave.id, { handle: "daisy", displayName: "Daisy", species: "dog" });
  assert.deepEqual(explainPetFriendship(db, w.buck.id, daisy.id), ["@buck and @daisy live with @dave"]);
  const rex = addPet(db, w.chris.id, { handle: "rex", displayName: "Rex", species: "dog" });
  assert.deepEqual(explainPetFriendship(db, rex.id, w.cornelius.id), ["@rex and @cornelius live with @chris"]);
});
