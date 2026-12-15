import { test } from "node:test";
import assert from "node:assert/strict";
import { openDb } from "../src/db.ts";
import { seed } from "../src/seed.ts";
import { signUp } from "../src/services/profiles.ts";
import { createPost } from "../src/services/posts.ts";
import { like, likeCount, likesOf, unlike } from "../src/services/likes.ts";

const media = [{ kind: "image" as const, url: "https://cdn.example.com/a.jpg" }];

test("Cornelius likes Buck's post (Chris acts for him)", () => {
  const db = openDb();
  const w = seed(db);
  const post = createPost(db, w.dave.id, { petIds: [w.buck.id], media });
  like(db, w.chris.id, post.id, w.cornelius.id);
  like(db, w.chris.id, post.id);
  like(db, w.chris.id, post.id);
  assert.equal(likeCount(db, post.id), 2);
  assert.deepEqual(likesOf(db, post.id).map((p) => p.handle).sort(), ["chris", "cornelius"]);
  unlike(db, w.chris.id, post.id, w.cornelius.id);
  assert.equal(likeCount(db, post.id), 1);
});

test("cannot like as someone else's pet or a post you cannot see", () => {
  const db = openDb();
  const w = seed(db);
  const stranger = signUp(db, { email: "s@x.io", handle: "stranger", displayName: "S" });
  const post = createPost(db, w.dave.id, { petIds: [w.buck.id], media, visibility: "friends" });
  assert.throws(() => like(db, w.chris.id, post.id, w.buck.id), /own pets/);
  assert.throws(() => like(db, stranger.id, post.id), /not found/);
});
