import { test } from "node:test";
import assert from "node:assert/strict";
import { openDb } from "../src/db.ts";
import { seed } from "../src/seed.ts";
import { signUp } from "../src/services/profiles.ts";
import { createPost } from "../src/services/posts.ts";
import { homeFeed } from "../src/services/feed.ts";
import { follow } from "../src/services/follows.ts";
import { moderationQueue, reportPost } from "../src/services/reports.ts";

const media = [{ kind: "image" as const, url: "https://cdn.example.com/a.jpg" }];

test("a reported post leaves the reporter's feed; animal harm goes first in the queue", () => {
  const db = openDb();
  const w = seed(db);
  const a = signUp(db, { email: "a@x.io", handle: "anna", displayName: "Anna" });
  const spam = createPost(db, w.dave.id, { petIds: [w.buck.id], media, visibility: "public", caption: "buy now" });
  const bad = createPost(db, w.dave.id, { petIds: [w.buck.id], media, visibility: "public", caption: "bad" });
  follow(db, a.id, w.buck.id);
  reportPost(db, a.id, spam.id, "spam");
  reportPost(db, w.chris.id, spam.id, "spam");
  reportPost(db, a.id, bad.id, "animal_harm", "this looks unsafe");
  assert.deepEqual(homeFeed(db, a.id).items, []);
  assert.equal(homeFeed(db, w.dave.id).items.length, 2);
  assert.deepEqual(moderationQueue(db).map((q) => [q.postId, q.reports]), [[bad.id, 1], [spam.id, 2]]);
  assert.throws(() => reportPost(db, a.id, spam.id, "rude"), /reason/);
});
