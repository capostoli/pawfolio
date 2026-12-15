import { test } from "node:test";
import assert from "node:assert/strict";
import { openDb } from "../src/db.ts";
import { startServer } from "./helpers/http.ts";

test("CORS only for allowed origins; preflight answers 204", async (t) => {
  const s = await startServer(openDb(), { allowedOrigins: ["https://app.pawfolio.example"] });
  t.after(() => s.close());
  const ok = await fetch(s.base + "/health", { headers: { origin: "https://app.pawfolio.example" } });
  assert.equal(ok.headers.get("access-control-allow-origin"), "https://app.pawfolio.example");
  const bad = await fetch(s.base + "/health", { headers: { origin: "https://evil.example" } });
  assert.equal(bad.headers.get("access-control-allow-origin"), null);
  const pre = await fetch(s.base + "/posts", { method: "OPTIONS", headers: { origin: "https://app.pawfolio.example" } });
  assert.equal(pre.status, 204);
  assert.match(pre.headers.get("access-control-allow-headers") ?? "", /authorization/);
});
