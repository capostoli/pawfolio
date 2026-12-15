import { test } from "node:test";
import assert from "node:assert/strict";
import { startServer } from "./helpers/http.ts";
import { pet, user } from "./helpers/users.ts";

test("the founding story over HTTP: Buck and Cornelius become friends", async (t) => {
  const s = await startServer();
  t.after(() => s.close());
  const dave = await user(s, "dave");
  const chris = await user(s, "chris");
  await pet(s, dave, "buck", "dog");
  await pet(s, chris, "cornelius", "lizard");

  assert.deepEqual((await s.call("POST", "/me/friend-requests", { handle: "chris" }, dave)).json, { status: "pending" });
  assert.deepEqual(
    (await s.call("GET", "/me/friend-requests", undefined, chris)).json.incoming.map((p: { handle: string }) => p.handle),
    ["dave"],
  );
  assert.equal((await s.call("POST", "/me/friend-requests/dave/accept", {}, chris)).status, 201);

  const buckFriends = await s.call("GET", "/profiles/buck/friends");
  assert.deepEqual(buckFriends.json, [
    {
      pet: buckFriends.json[0].pet,
      reasons: ["guardians_are_friends"],
      because: ["@dave and @chris are friends"],
    },
  ]);
  assert.equal(buckFriends.json[0].pet.handle, "cornelius");

  assert.equal((await s.call("DELETE", "/me/friends/chris", undefined, dave)).status, 204);
  assert.deepEqual((await s.call("GET", "/profiles/buck/friends")).json, []);
});

test("follow, block, playdate routes", async (t) => {
  const s = await startServer();
  t.after(() => s.close());
  const dave = await user(s, "dave");
  const pat = await user(s, "pat");
  await pet(s, dave, "buck", "dog");
  await pet(s, pat, "rex", "dog");
  await s.call("POST", "/profiles/buck/follow", {}, pat);
  assert.deepEqual((await s.call("GET", "/profiles/buck/followers")).json.map((p: { handle: string }) => p.handle), ["pat"]);
  assert.equal((await s.call("POST", "/pets/buck/playdates", { handle: "rex" }, dave)).json.status, "pending");
  const incoming = (await s.call("GET", "/me/playdate-requests", undefined, pat)).json;
  assert.deepEqual(incoming.map((r: { from: { handle: string }; to: { handle: string } }) => [r.from.handle, r.to.handle]), [["buck", "rex"]]);
  await s.call("POST", "/pets/rex/playdates/buck/accept", {}, pat);
  assert.deepEqual((await s.call("GET", "/me/playdate-requests", undefined, pat)).json, []);
  assert.deepEqual((await s.call("GET", "/profiles/rex/friends")).json[0].reasons, ["playdate"]);
  await s.call("POST", "/me/blocks", { handle: "pat" }, dave);
  assert.deepEqual((await s.call("GET", "/profiles/rex/friends")).json, []);
  assert.equal((await s.call("GET", "/profiles/buck/friends", undefined, pat)).status, 404);
  assert.equal((await s.call("POST", "/profiles/buck/follow", {}, pat)).status, 403);
});
