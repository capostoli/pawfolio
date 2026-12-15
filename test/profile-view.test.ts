import { test } from "node:test";
import assert from "node:assert/strict";
import { openDb } from "../src/db.ts";
import { seed } from "../src/seed.ts";
import { signUp, updateProfile } from "../src/services/profiles.ts";
import { createPost } from "../src/services/posts.ts";
import { follow } from "../src/services/follows.ts";
import { requestFriendship } from "../src/services/friends.ts";
import { block } from "../src/services/blocks.ts";
import { profileView } from "../src/services/profile-view.ts";
import { setClock } from "../src/clock.ts";

const media = [{ kind: "image" as const, url: "https://cdn.example.com/a.jpg" }];

test("Buck's profile page as Chris sees it", (t) => {
  t.after(() => setClock(null));
  setClock(new Date("2026-12-15T00:00:00Z"));
  const db = openDb();
  const w = seed(db);
  updateProfile(db, w.dave.id, w.buck.id, { birthday: "2019-05-01" });
  createPost(db, w.dave.id, { petIds: [w.buck.id], media });
  follow(db, w.chris.id, w.buck.id);
  const v = profileView(db, w.chris.id, w.buck.id);
  assert.deepEqual(v.age, { years: 7, months: 7 });
  assert.equal(v.posts, 1);
  assert.equal(v.followers, 1);
  assert.deepEqual(v.family.map((p) => p.handle), ["dave"]);
  assert.equal(v.friendCount, 1);
  assert.deepEqual(v.viewer, {
    relationship: "none",
    following: true,
    canEdit: false,
    petFriendReasons: ["@chris and @dave are friends"],
    myPetsAlreadyFriends: ["cornelius"],
  });
  assert.equal(profileView(db, w.dave.id, w.buck.id).viewer.canEdit, true);
  assert.equal(profileView(db, w.chris.id, w.dave.id).viewer.relationship, "friend");
});

test("relationship states and blocked viewers", () => {
  const db = openDb();
  const w = seed(db);
  const pat = signUp(db, { email: "p@x.io", handle: "pat", displayName: "Pat" });
  requestFriendship(db, pat.id, w.dave.id);
  assert.equal(profileView(db, pat.id, w.dave.id).viewer.relationship, "request_sent");
  assert.equal(profileView(db, w.dave.id, pat.id).viewer.relationship, "request_received");
  block(db, w.dave.id, pat.id);
  assert.throws(() => profileView(db, pat.id, w.buck.id), /not found/);
});
