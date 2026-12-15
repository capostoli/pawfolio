import { test } from "node:test";
import assert from "node:assert/strict";
import { isKnownSpecies, normalizeSpecies } from "../src/species.ts";
import { openDb } from "../src/db.ts";
import { seed } from "../src/seed.ts";
import { addPet } from "../src/services/profiles.ts";
import { searchProfiles } from "../src/services/search.ts";

test("species aliases collapse to one name; unknown species are kept", () => {
  assert.equal(normalizeSpecies(" Puppy "), "dog");
  assert.equal(normalizeSpecies("Bearded  Dragon"), "lizard");
  assert.equal(normalizeSpecies("guinea pig"), "guinea_pig");
  assert.equal(normalizeSpecies("Axolotl"), "axolotl");
  assert.equal(isKnownSpecies("axolotl"), false);
});

test("pets and search use the normalized species", () => {
  const db = openDb();
  const w = seed(db);
  const g = addPet(db, w.chris.id, { handle: "gex", displayName: "Gex", species: "Gecko" });
  assert.equal(g.species, "lizard");
  assert.deepEqual(searchProfiles(db, null, "e", { species: "iguana" }).map((p) => p.handle).sort(), ["cornelius", "gex"]);
});
