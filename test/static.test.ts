import { test } from "node:test";
import assert from "node:assert/strict";
import { startServer } from "./helpers/http.ts";

test("serves the web client with a strict CSP and never leaves web/", async (t) => {
  const s = await startServer();
  t.after(() => s.close());
  const home = await fetch(s.base + "/");
  assert.equal(home.status, 200);
  assert.match(home.headers.get("content-type") ?? "", /text\/html/);
  assert.match(home.headers.get("content-security-policy") ?? "", /script-src 'self'/);
  assert.match(await home.text(), /Pawfolio/);
  assert.match((await fetch(s.base + "/app.js")).headers.get("content-type") ?? "", /javascript/);
  for (const p of ["/../package.json", "/%2e%2e/package.json", "/..%5cpackage.json", "/%00"]) {
    assert.equal((await fetch(s.base + p)).status, 404, p);
  }
});

test("static files revalidate with ETags so deploys reach browsers", async (t) => {
  const s = await startServer();
  t.after(() => s.close());
  const first = await fetch(s.base + "/app.js");
  assert.equal(first.headers.get("cache-control"), "no-cache");
  const etag = first.headers.get("etag")!;
  assert.ok(etag);
  const again = await fetch(s.base + "/app.js", { headers: { "if-none-match": etag } });
  assert.equal(again.status, 304);
});