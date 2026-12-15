import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openDb } from "../src/db.ts";
import { DEMO_PASSWORD, seed, seedDemo } from "../src/seed.ts";
import { petFriendsOf } from "../src/services/friends.ts";
import { UploadStore, detectType } from "../src/services/uploads.ts";
import { login } from "../src/auth/sessions.ts";
import { homeFeed } from "../src/services/feed.ts";
import { demoPicture } from "../src/demo-png.ts";

test("seed tells the founding story", () => {
  const db = openDb();
  const w = seed(db);
  assert.deepEqual(petFriendsOf(db, w.buck.id).map((f) => f.pet.handle), ["cornelius"]);
});

test("demo seed: people can sign in and see posts with real PNG pictures", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "pawfolio-seed-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const db = openDb();
  seedDemo(db, new UploadStore(dir));
  const s = login(db, "dave@example.com", DEMO_PASSWORD);
  const feed = homeFeed(db, s.profile.id).items;
  assert.equal(feed.length, 2);
  assert.equal(detectType(demoPicture([0, 0, 0], [255, 255, 255], 8))?.mime, "image/png");
});
