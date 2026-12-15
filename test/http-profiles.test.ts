import { test } from "node:test";
import assert from "node:assert/strict";
import { startServer } from "./helpers/http.ts";
import { pet, user } from "./helpers/users.ts";

test("create Buck, edit him, add a co-guardian, view his page", async (t) => {
  const s = await startServer();
  t.after(() => s.close());
  const dave = await user(s, "dave");
  const sara = await user(s, "sara");
  const created = await s.call("POST", "/pets", { handle: "buck", displayName: "Buck", species: "puppy", birthday: "2019-05-01" }, dave);
  assert.equal(created.status, 201);
  assert.equal(created.json.species, "dog");
  assert.equal(created.json.birthday, "2019-05-01");

  const edited = await s.call("PATCH", "/profiles/buck", { bio: "Tennis ball enthusiast", breed: "Labrador" }, dave);
  assert.equal(edited.json.bio, "Tennis ball enthusiast");
  assert.equal((await s.call("PATCH", "/profiles/buck", { bio: "x" }, sara)).status, 403);

  const g = await s.call("POST", "/pets/buck/guardians", { handle: "sara" }, dave);
  assert.deepEqual(g.json.map((p: { handle: string }) => p.handle).sort(), ["dave", "sara"]);

  const page = await s.call("GET", "/profiles/buck");
  assert.equal(page.status, 200);
  assert.equal(page.json.profile.handle, "buck");
  assert.equal(page.json.viewer.relationship, "none");
  assert.equal((await s.call("GET", "/profiles/buck", undefined, sara)).json.viewer.canEdit, true);
  assert.deepEqual((await s.call("GET", "/profiles/dave/pets")).json.map((p: { handle: string }) => p.handle), ["buck"]);
  assert.equal((await s.call("GET", "/profiles/nobody")).status, 404);
  assert.equal((await s.call("GET", "/profiles/buck", undefined, "bad-token")).status, 401);
});

test("rename keeps the old URL working", async (t) => {
  const s = await startServer();
  t.after(() => s.close());
  const dave = await user(s, "dave");
  await pet(s, dave, "buck", "dog");
  await s.call("PATCH", "/profiles/buck", { handle: "buck_lab" }, dave);
  assert.equal((await s.call("GET", "/profiles/buck")).json.profile.handle, "buck_lab");
});
