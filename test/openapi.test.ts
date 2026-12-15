import { test } from "node:test";
import assert from "node:assert/strict";
import { startServer } from "./helpers/http.ts";

test("openapi.json lists every route", async (t) => {
  const s = await startServer();
  t.after(() => s.close());
  const doc = (await s.call("GET", "/openapi.json")).json;
  assert.equal(doc.openapi, "3.1.0");
  assert.equal(doc.info.version, "1.0.0");
  for (const r of s.app.router.routes) {
    const p = r.path.replace(/:([a-zA-Z_]+)/g, "{$1}");
    assert.ok(doc.paths[p]?.[r.method.toLowerCase()], `${r.method} ${r.path} missing`);
  }
  assert.deepEqual(doc.paths["/profiles/{handle}/friends"].get.parameters[0].name, "handle");
});
