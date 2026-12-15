import { test } from "node:test";
import assert from "node:assert/strict";
import { openDb } from "../src/db.ts";
import { seed } from "../src/seed.ts";
import { addPet, signUp } from "../src/services/profiles.ts";
import { createPost } from "../src/services/posts.ts";
import { follow } from "../src/services/follows.ts";
import { homeFeed, petFeed } from "../src/services/feed.ts";
import { advanceClock, setClock } from "../src/clock.ts";

const media = [{ kind: "image" as const, url: "https://cdn.example.com/a.jpg" }];

test("home feed: friends and follows, newest first, paginated", (t) => {
  t.after(() => setClock(null));
  setClock(new Date("2026-06-01T00:00:00Z"));
  const db = openDb();
  const w = seed(db);
  const pat = signUp(db, { email: "p@x.io", handle: "pat", displayName: "Pat" });
  const rex = addPet(db, pat.id, { handle: "rex", displayName: "Rex", species: "dog" });
  const captions: string[] = [];
  for (let i = 0; i < 5; i++) {
    advanceClock(60_000);
    createPost(db, w.dave.id, { petIds: [w.buck.id], media, caption: `buck ${i}` });
    captions.push(`buck ${i}`);
  }
  advanceClock(60_000);
  createPost(db, pat.id, { petIds: [rex.id], media, caption: "rex public", visibility: "public" });
  advanceClock(60_000);
  createPost(db, pat.id, { petIds: [rex.id], media, caption: "rex friends only" });

  // Chris is Dave's friend; he does not know Pat yet.
  let page = homeFeed(db, w.chris.id, { limit: 3 });
  assert.deepEqual(page.items.map((p) => p.caption), ["buck 4", "buck 3", "buck 2"]);
  page = homeFeed(db, w.chris.id, { limit: 3, cursor: page.next });
  assert.deepEqual(page.items.map((p) => p.caption), ["buck 1", "buck 0"]);
  assert.equal(page.next, null);

  // Following Rex adds Rex's public posts, not friends-only ones.
  follow(db, w.chris.id, rex.id);
  assert.equal(homeFeed(db, w.chris.id).items[0].caption, "rex public");
  assert.deepEqual(petFeed(db, null, rex.id).items.map((p) => p.caption), ["rex public"]);
  assert.equal(petFeed(db, pat.id, rex.id).items.length, 2);
});

test("posts about my pet's playdate friend reach my feed (when I may see them)", async () => {
  const { requestPlaydate, acceptPlaydate } = await import("../src/services/playdates.ts");
  const db = openDb();
  const w = seed(db);
  const pat = signUp(db, { email: "pat@x.io", handle: "pat", displayName: "Pat" });
  const rex = addPet(db, pat.id, { handle: "rex", displayName: "Rex", species: "dog" });
  const pub = createPost(db, pat.id, { petIds: [rex.id], media, caption: "rex at the park", visibility: "public" });
  createPost(db, pat.id, { petIds: [rex.id], media, caption: "rex friends only" });
  assert.equal(homeFeed(db, w.dave.id).items.some((p) => p.id === pub.id), false);
  requestPlaydate(db, w.dave.id, w.buck.id, rex.id);
  acceptPlaydate(db, pat.id, rex.id, w.buck.id);
  assert.deepEqual(homeFeed(db, w.dave.id).items.map((p) => p.caption), ["rex at the park"]);
});
