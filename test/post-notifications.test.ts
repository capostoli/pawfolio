import { test } from "node:test";
import assert from "node:assert/strict";
import { openDb } from "../src/db.ts";
import { seed } from "../src/seed.ts";
import { signUp } from "../src/services/profiles.ts";
import { addCoGuardian } from "../src/services/guardians.ts";
import { createPost } from "../src/services/posts.ts";
import { like } from "../src/services/likes.ts";
import { addComment } from "../src/services/comments.ts";
import { inbox, markAllRead } from "../src/services/notifications.ts";

const media = [{ kind: "image" as const, url: "https://cdn.example.com/a.jpg" }];

test("'Cornelius liked your post' reaches the author and Buck's co-guardian, once", () => {
  const db = openDb();
  const w = seed(db);
  const sara = signUp(db, { email: "s@x.io", handle: "sara", displayName: "Sara" });
  addCoGuardian(db, w.dave.id, w.buck.id, sara.id);
  const post = createPost(db, w.dave.id, { petIds: [w.buck.id], media, visibility: "public" });
  markAllRead(db, w.dave.id);
  like(db, w.chris.id, post.id, w.cornelius.id);
  like(db, w.chris.id, post.id, w.cornelius.id);
  addComment(db, w.chris.id, post.id, "nice", w.cornelius.id);
  const types = (id: string) => inbox(db, id).filter((n) => n.subject_id === post.id).map((n) => `${n.type}:${n.actor?.handle}`).sort();
  assert.deepEqual(types(w.dave.id), ["comment:cornelius", "like:cornelius"]);
  assert.deepEqual(types(sara.id), ["comment:cornelius", "like:cornelius"]);
  like(db, w.dave.id, post.id, w.buck.id);
  assert.deepEqual(types(w.dave.id), ["comment:cornelius", "like:cornelius"]);
  assert.deepEqual(types(sara.id), ["comment:cornelius", "like:buck", "like:cornelius"]);
});
