import { test } from "node:test";
import assert from "node:assert/strict";
import { startServer } from "./helpers/http.ts";

test("register, /me, logout, login, delete account over HTTP", async (t) => {
  const s = await startServer();
  t.after(() => s.close());
  const reg = await s.call("POST", "/auth/register", { email: "dave@x.io", handle: "dave", displayName: "Dave", password: "buck-is-a-good-boy" });
  assert.equal(reg.status, 201);
  assert.equal(reg.json.me.handle, "dave");
  assert.equal("account_id" in reg.json.me, false);
  const token = reg.json.token;
  assert.equal((await s.call("GET", "/me", undefined, token)).json.handle, "dave");
  assert.equal((await s.call("GET", "/me")).status, 401);
  assert.equal((await s.call("POST", "/auth/logout", {}, token)).status, 204);
  assert.equal((await s.call("GET", "/me", undefined, token)).status, 401);
  assert.equal((await s.call("POST", "/auth/login", { email: "dave@x.io", password: "nope-nope-nope" })).status, 401);
  const again = await s.call("POST", "/auth/login", { email: "dave@x.io", password: "buck-is-a-good-boy" });
  assert.equal(again.status, 201);
  assert.equal((await s.call("DELETE", "/me", undefined, again.json.token)).status, 204);
  assert.equal((await s.call("POST", "/auth/login", { email: "dave@x.io", password: "buck-is-a-good-boy" })).status, 401);
});

test("register validation errors are 400 and duplicates are 409", async (t) => {
  const s = await startServer();
  t.after(() => s.close());
  assert.equal((await s.call("POST", "/auth/register", { email: "x", handle: "dave", displayName: "D", password: "long-enough-pw" })).status, 400);
  assert.equal((await s.call("POST", "/auth/register", [])).status, 400);
  await s.call("POST", "/auth/register", { email: "d@x.io", handle: "dave", displayName: "D", password: "long-enough-pw" });
  assert.equal((await s.call("POST", "/auth/register", { email: "e@x.io", handle: "dave", displayName: "D", password: "long-enough-pw" })).status, 409);
});

test("list signed-in devices and sign one out", async (t) => {
  const s = await startServer();
  t.after(() => s.close());
  const phone = (await s.call("POST", "/auth/register", { email: "d@x.io", handle: "dave", displayName: "Dave", password: "long-enough-pw" })).json.token;
  const laptop = (await s.call("POST", "/auth/login", { email: "d@x.io", password: "long-enough-pw" })).json.token;
  const list = (await s.call("GET", "/me/sessions", undefined, laptop)).json;
  assert.equal(list.length, 2);
  const other = list.find((x: { current: boolean }) => !x.current);
  assert.match(other.id, /^[0-9a-f]{16}$/);
  assert.equal((await s.call("DELETE", `/me/sessions/${other.id}`, undefined, laptop)).status, 204);
  assert.equal((await s.call("GET", "/me", undefined, phone)).status, 401);
  assert.equal((await s.call("DELETE", "/me/sessions/zzz", undefined, laptop)).status, 404);
});
