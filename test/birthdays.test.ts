import { test } from "node:test";
import assert from "node:assert/strict";
import { openDb } from "../src/db.ts";
import { seed } from "../src/seed.ts";
import { updateProfile } from "../src/services/profiles.ts";
import { rememberPet } from "../src/services/memorial.ts";
import { inbox } from "../src/services/notifications.ts";
import { runBirthdayJob } from "../src/jobs/birthdays.ts";
import { setClock } from "../src/clock.ts";

test("Buck's birthday reaches Dave and Chris once; memorials are skipped", (t) => {
  t.after(() => setClock(null));
  setClock(new Date("2026-05-01T09:00:00Z"));
  const db = openDb();
  const w = seed(db);
  updateProfile(db, w.dave.id, w.buck.id, { birthday: "2019-05-01" });
  assert.equal(runBirthdayJob(db), 2);
  assert.equal(runBirthdayJob(db), 0);
  assert.ok(inbox(db, w.chris.id).some((n) => n.type === "birthday" && n.actor?.handle === "buck"));
  setClock(new Date("2027-05-01T09:00:00Z"));
  rememberPet(db, w.dave.id, w.buck.id);
  assert.equal(runBirthdayJob(db), 0);
});
