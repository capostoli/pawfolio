import { test } from "node:test";
import assert from "node:assert/strict";
import { openDb } from "../src/db.ts";
import { seed } from "../src/seed.ts";
import { signUp } from "../src/services/profiles.ts";
import { createPost } from "../src/services/posts.ts";
import { addComment, commentsOf, deleteComment } from "../src/services/comments.ts";

const media = [{ kind: "image" as const, url: "https://cdn.example.com/a.jpg" }];

test("Cornelius comments on Buck's post; post author can remove it", () => {
  const db = openDb();
  const w = seed(db);
  const post = createPost(db, w.dave.id, { petIds: [w.buck.id], media, visibility: "public" });
  const c = addComment(db, w.chris.id, post.id, "  *flicks tongue*  ", w.cornelius.id);
  assert.equal(c.body, "*flicks tongue*");
  assert.equal(c.profile.handle, "cornelius");
  assert.deepEqual(commentsOf(db, null, post.id).map((x) => x.body), ["*flicks tongue*"]);
  deleteComment(db, w.dave.id, c.id);
  assert.deepEqual(commentsOf(db, w.dave.id, post.id), []);
});

test("strangers cannot delete others' comments or comment on hidden posts", () => {
  const db = openDb();
  const w = seed(db);
  const stranger = signUp(db, { email: "s@x.io", handle: "stranger", displayName: "S" });
  const pub = createPost(db, w.dave.id, { petIds: [w.buck.id], media, visibility: "public" });
  const c = addComment(db, w.chris.id, pub.id, "nice");
  assert.throws(() => deleteComment(db, stranger.id, c.id), /cannot delete/);
  const priv = createPost(db, w.dave.id, { petIds: [w.buck.id], media, visibility: "private" });
  assert.throws(() => addComment(db, stranger.id, priv.id, "hi"), /not found/);
  assert.throws(() => addComment(db, w.chris.id, pub.id, "   "), /at least 1/);
});
