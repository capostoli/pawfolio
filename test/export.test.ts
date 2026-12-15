import { test } from "node:test";
import assert from "node:assert/strict";
import { openDb } from "../src/db.ts";
import { seed } from "../src/seed.ts";
import { createPost } from "../src/services/posts.ts";
import { like } from "../src/services/likes.ts";
import { addComment } from "../src/services/comments.ts";
import { exportAccount } from "../src/services/export.ts";

test("export holds my data, including what I did as my pet, and no secrets", () => {
  const db = openDb();
  const w = seed(db);
  const p = createPost(db, w.dave.id, { petIds: [w.buck.id], media: [{ kind: "image", url: "https://cdn.example.com/a.jpg" }], caption: "hi" });
  like(db, w.chris.id, p.id, w.cornelius.id);
  addComment(db, w.chris.id, p.id, "nice", w.cornelius.id);
  const e = exportAccount(db, w.chris.id);
  assert.equal(e.account.email, "chris@example.com");
  assert.deepEqual(e.pets.map((x) => x.handle), ["cornelius"]);
  assert.deepEqual(e.friends, ["dave"]);
  assert.deepEqual((e.likes as { asHandle: string }[]).map((l) => l.asHandle), ["cornelius"]);
  assert.deepEqual((e.comments as { body: string }[]).map((c) => c.body), ["nice"]);
  assert.equal(JSON.stringify(e).includes("password"), false);
  assert.equal(exportAccount(db, w.dave.id).posts[0].caption, "hi");
});
