import { test } from "node:test";
import assert from "node:assert/strict";
import { openDb } from "../src/db.ts";
import { seed } from "../src/seed.ts";
import { signUp } from "../src/services/profiles.ts";
import { addCoGuardian } from "../src/services/guardians.ts";
import { createPost, deletePost, editPost, getPost } from "../src/services/posts.ts";
import { addComment } from "../src/services/comments.ts";

const media = [{ kind: "image" as const, url: "https://cdn.example.com/a.jpg" }];

test("author edits caption and visibility", () => {
  const db = openDb();
  const w = seed(db);
  const p = createPost(db, w.dave.id, { petIds: [w.buck.id], media, caption: "old" });
  const e = editPost(db, w.dave.id, p.id, { caption: "new", visibility: "public" });
  assert.equal(e.caption, "new");
  assert.equal(e.visibility, "public");
  assert.ok(e.edited_at);
  assert.throws(() => editPost(db, w.chris.id, p.id, { caption: "x" }), /only the author/);
});

test("the pet's owner can delete a co-guardian's post; comments go with it", () => {
  const db = openDb();
  const w = seed(db);
  const sara = signUp(db, { email: "s@x.io", handle: "sara", displayName: "Sara" });
  addCoGuardian(db, w.dave.id, w.buck.id, sara.id);
  const p = createPost(db, sara.id, { petIds: [w.buck.id], media, visibility: "public" });
  addComment(db, w.chris.id, p.id, "cute");
  assert.throws(() => deletePost(db, w.chris.id, p.id), /cannot delete/);
  deletePost(db, w.dave.id, p.id);
  assert.throws(() => getPost(db, p.id), /not found/);
  assert.equal((db.prepare("SELECT COUNT(*) AS n FROM comments").get() as { n: number }).n, 0);
});
