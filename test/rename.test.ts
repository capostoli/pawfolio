import { test } from "node:test";
import assert from "node:assert/strict";
import { openDb } from "../src/db.ts";
import { seed } from "../src/seed.ts";
import { addPet, getProfileByHandle, renameHandle } from "../src/services/profiles.ts";
import { advanceClock, setClock } from "../src/clock.ts";

test("renaming keeps old links working and holds the old handle for 30 days", (t) => {
  t.after(() => setClock(null));
  setClock(new Date("2026-01-01T00:00:00Z"));
  const db = openDb();
  const w = seed(db);
  renameHandle(db, w.dave.id, w.buck.id, "buck_the_lab");
  assert.equal(getProfileByHandle(db, "buck").id, w.buck.id);
  assert.equal(getProfileByHandle(db, "BUCK_THE_LAB").id, w.buck.id);
  assert.throws(() => addPet(db, w.chris.id, { handle: "buck", displayName: "B", species: "dog" }), /taken/);
  assert.throws(() => renameHandle(db, w.chris.id, w.buck.id, "x_buck"), /cannot edit/);
  advanceClock(31 * 86_400_000);
  const other = addPet(db, w.chris.id, { handle: "buck", displayName: "B", species: "dog" });
  assert.equal(getProfileByHandle(db, "buck").id, other.id);
});

test("a profile can take back its own old handle", () => {
  const db = openDb();
  const w = seed(db);
  renameHandle(db, w.dave.id, w.dave.id, "davey");
  renameHandle(db, w.dave.id, w.dave.id, "dave");
  assert.equal(getProfileByHandle(db, "dave").id, w.dave.id);
  assert.equal(getProfileByHandle(db, "davey").id, w.dave.id);
});
