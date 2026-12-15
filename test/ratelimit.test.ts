import { test } from "node:test";
import assert from "node:assert/strict";
import { openDb } from "../src/db.ts";
import { RateLimiter } from "../src/http/ratelimit.ts";
import { advanceClock, setClock } from "../src/clock.ts";
import { startServer } from "./helpers/http.ts";

test("token bucket refills over time", (t) => {
  t.after(() => setClock(null));
  setClock(new Date("2026-01-01T00:00:00Z"));
  const rl = new RateLimiter(2, 60);
  rl.take("a");
  rl.take("a");
  assert.throws(() => rl.take("a"), /slow down/);
  rl.take("b");
  advanceClock(1000);
  rl.take("a");
});

test("server answers 429 with retry-after when writes exceed the limit", async (t) => {
  const s = await startServer(openDb(), { writesPerMinute: 2 });
  t.after(() => s.close());
  await s.call("POST", "/auth/login", { email: "a@b.co", password: "x" });
  await s.call("POST", "/auth/login", { email: "a@b.co", password: "x" });
  const res = await fetch(s.base + "/auth/login", { method: "POST", headers: { "content-type": "application/json" }, body: "{}" });
  assert.equal(res.status, 429);
  assert.equal(res.headers.get("retry-after"), "60");
  assert.equal((await s.call("GET", "/health")).status, 200);
});
