import { test } from "node:test";
import assert from "node:assert/strict";
import { startServer } from "./helpers/http.ts";
import { DomainError } from "../src/errors.ts";

test("health, 404, 405, JSON errors", async (t) => {
  const s = await startServer();
  t.after(() => s.close());
  s.app.router.post("/echo", (ctx) => ctx.body);
  s.app.router.get("/boom", () => {
    throw new DomainError("conflict", "nope");
  });
  assert.deepEqual(await s.call("GET", "/health"), { status: 200, json: { ok: true } });
  assert.equal((await s.call("GET", "/nope")).status, 404);
  assert.equal((await s.call("DELETE", "/health")).status, 405);
  assert.deepEqual(await s.call("POST", "/echo", { a: 1 }), { status: 201, json: { a: 1 } });
  assert.deepEqual(await s.call("GET", "/boom"), { status: 409, json: { error: { code: "conflict", message: "nope" } } });
  const bad = await fetch(s.base + "/echo", { method: "POST", headers: { "content-type": "application/json" }, body: "{" });
  assert.equal(bad.status, 400);
  const notJson = await fetch(s.base + "/echo", { method: "POST", headers: { "content-type": "text/plain" }, body: "hi" });
  assert.equal(notJson.status, 400);
});
