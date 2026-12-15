import { test } from "node:test";
import assert from "node:assert/strict";
import { advanceClock, nowIso, setClock } from "../src/clock.ts";
import { openDb } from "../src/db.ts";
import { signUp } from "../src/services/profiles.ts";

test("services stamp rows with the injected clock", (t) => {
  t.after(() => setClock(null));
  setClock(new Date("2026-01-02T03:04:05.000Z"));
  const db = openDb();
  const dave = signUp(db, { email: "d@example.com", handle: "dave", displayName: "Dave" });
  assert.equal(dave.created_at, "2026-01-02T03:04:05.000Z");
  advanceClock(1000);
  assert.equal(nowIso(), "2026-01-02T03:04:06.000Z");
});
