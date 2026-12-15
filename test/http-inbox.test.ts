import { test } from "node:test";
import assert from "node:assert/strict";
import { startServer } from "./helpers/http.ts";
import { pet, user } from "./helpers/users.ts";

test("notifications inbox and search over HTTP", async (t) => {
  const s = await startServer();
  t.after(() => s.close());
  const dave = await user(s, "dave");
  const chris = await user(s, "chris");
  await pet(s, dave, "buck", "dog");
  await s.call("POST", "/me/friend-requests", { handle: "chris" }, dave);
  const n = await s.call("GET", "/me/notifications", undefined, chris);
  assert.equal(n.json.unread, 1);
  assert.equal(n.json.items[0].type, "friend_request");
  assert.equal(n.json.items[0].actor.handle, "dave");
  await s.call("POST", "/me/notifications/read", {}, chris);
  assert.equal((await s.call("GET", "/me/notifications", undefined, chris)).json.unread, 0);
  assert.deepEqual((await s.call("GET", "/search?q=bu&kind=pet")).json.map((p: { handle: string }) => p.handle), ["buck"]);
  assert.deepEqual((await s.call("GET", "/search?q=")).json, []);
});
