import { test } from "node:test";
import assert from "node:assert/strict";
import { openDb } from "../src/db.ts";
import { startServer } from "./helpers/http.ts";

test("one log line per request, without query strings or tokens", async (t) => {
  const lines: string[] = [];
  const s = await startServer(openDb(), { log: (l) => lines.push(l) });
  t.after(() => s.close());
  await s.call("GET", "/search?q=secret", undefined, "my-token");
  await s.call("GET", "/health");
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(lines.length, 2);
  const first = JSON.parse(lines[0]);
  assert.equal(first.path, "/search");
  assert.equal(first.status, 401);
  assert.equal(lines.join("").includes("secret") || lines.join("").includes("my-token"), false);
});
