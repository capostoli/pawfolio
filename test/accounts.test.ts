import { test } from "node:test";
import assert from "node:assert/strict";
import { openDb } from "../src/db.ts";
import { seed } from "../src/seed.ts";
import { addPet, getProfile, signUp } from "../src/services/profiles.ts";
import { addCoGuardian, roleOf } from "../src/services/guardians.ts";
import { createPost, getPost } from "../src/services/posts.ts";
import { like, likeCount } from "../src/services/likes.ts";
import { deleteAccount } from "../src/services/accounts.ts";
import { petFriendsOf } from "../src/services/friends.ts";

const media = [{ kind: "image" as const, url: "https://cdn.example.com/a.jpg" }];

test("deleting Dave removes his solo pets and content; shared pets pass to the co-guardian", () => {
  const db = openDb();
  const w = seed(db);
  const sara = signUp(db, { email: "s@x.io", handle: "sara", displayName: "Sara" });
  const daisy = addPet(db, w.dave.id, { handle: "daisy", displayName: "Daisy", species: "dog" });
  addCoGuardian(db, w.dave.id, daisy.id, sara.id);
  const chrisPost = createPost(db, w.chris.id, { petIds: [w.cornelius.id], media, visibility: "public" });
  like(db, w.dave.id, chrisPost.id, w.buck.id);
  const davePost = createPost(db, w.dave.id, { petIds: [w.buck.id], media });

  deleteAccount(db, w.dave.account_id!);

  assert.throws(() => getProfile(db, w.dave.id), /not found/);
  assert.throws(() => getProfile(db, w.buck.id), /not found/);
  assert.throws(() => getPost(db, davePost.id), /not found/);
  assert.equal(roleOf(db, daisy.id, sara.id), "owner");
  assert.equal(likeCount(db, chrisPost.id), 0);
  assert.deepEqual(petFriendsOf(db, w.cornelius.id), []);
  assert.throws(() => deleteAccount(db, w.dave.account_id!), /not found/);
});
