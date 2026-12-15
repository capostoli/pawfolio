import { test } from "node:test";
import assert from "node:assert/strict";
import { openDb } from "../src/db.ts";
import { seed } from "../src/seed.ts";
import { signUp } from "../src/services/profiles.ts";
import { addCoGuardian } from "../src/services/guardians.ts";
import { block } from "../src/services/blocks.ts";
import { createPost, type Visibility } from "../src/services/posts.ts";
import { canView, readPost } from "../src/services/visibility.ts";

const media = [{ kind: "image" as const, url: "https://cdn.example.com/a.jpg" }];

function world() {
  const db = openDb();
  const w = seed(db);
  const stranger = signUp(db, { email: "s@x.io", handle: "stranger", displayName: "S" });
  const sara = signUp(db, { email: "sara@x.io", handle: "sara", displayName: "Sara" });
  addCoGuardian(db, w.dave.id, w.buck.id, sara.id);
  const post = (visibility: Visibility) => createPost(db, w.dave.id, { petIds: [w.buck.id], media, visibility }).id;
  return { db, ...w, stranger, sara, post };
}

test("public posts: everyone, signed out too", () => {
  const { db, stranger, post } = world();
  const id = post("public");
  assert.equal(canView(db, null, id), true);
  assert.equal(canView(db, stranger.id, id), true);
});

test("friends posts: author, co-guardian, friends; not strangers", () => {
  const { db, dave, chris, sara, stranger, post } = world();
  const id = post("friends");
  assert.equal(canView(db, dave.id, id), true);
  assert.equal(canView(db, sara.id, id), true);
  assert.equal(canView(db, chris.id, id), true);
  assert.equal(canView(db, stranger.id, id), false);
  assert.equal(canView(db, null, id), false);
  assert.throws(() => readPost(db, stranger.id, id), /not found/);
});

test("private posts: only the pet's guardians", () => {
  const { db, chris, sara, post } = world();
  const id = post("private");
  assert.equal(canView(db, sara.id, id), true);
  assert.equal(canView(db, chris.id, id), false);
});

test("blocked people do not see public posts", () => {
  const { db, dave, stranger, post } = world();
  const id = post("public");
  block(db, dave.id, stranger.id);
  assert.equal(canView(db, stranger.id, id), false);
});
