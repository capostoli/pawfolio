import { test } from "node:test";
import assert from "node:assert/strict";
import { openDb } from "../src/db.ts";
import { seed } from "../src/seed.ts";
import { createPost } from "../src/services/posts.ts";

const photo = { kind: "image" as const, url: "https://cdn.example.com/buck.jpg", alt: "Buck with a ball" };

test("Dave posts a photo of Buck", () => {
  const db = openDb();
  const w = seed(db);
  const post = createPost(db, w.dave.id, { caption: "Beach day", petIds: [w.buck.id, w.buck.id], media: [photo] });
  assert.equal(post.author.handle, "dave");
  assert.deepEqual(post.pets.map((p) => p.handle), ["buck"]);
  assert.equal(post.visibility, "friends");
  assert.equal(post.media[0].alt, "Buck with a ball");
});

test("post rules: own pets only, at least one pet and one photo, https media", () => {
  const db = openDb();
  const w = seed(db);
  assert.throws(() => createPost(db, w.dave.id, { petIds: [w.cornelius.id], media: [photo] }), /own pets/);
  assert.throws(() => createPost(db, w.dave.id, { petIds: [], media: [photo] }), /at least one pet/);
  assert.throws(() => createPost(db, w.dave.id, { petIds: [w.buck.id], media: [] }), /photo or video/);
  assert.throws(
    () => createPost(db, w.dave.id, { petIds: [w.buck.id], media: [{ kind: "image", url: "http://x.io/a.jpg" }] }),
    /https/,
  );
  assert.throws(
    () => createPost(db, w.dave.id, { petIds: [w.buck.id], media: [photo], visibility: "secret" as never }),
    /visibility/,
  );
  assert.throws(() => createPost(db, w.buck.id, { petIds: [w.buck.id], media: [photo] }), /humans write/);
});
