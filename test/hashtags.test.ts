import { test } from "node:test";
import assert from "node:assert/strict";
import { openDb } from "../src/db.ts";
import { seed } from "../src/seed.ts";
import { createPost, editPost } from "../src/services/posts.ts";
import { hashtagFeed, trendingHashtags } from "../src/services/feed.ts";

const media = [{ kind: "image" as const, url: "https://cdn.example.com/a.jpg" }];

test("hashtag feed follows edits and visibility", () => {
  const db = openDb();
  const w = seed(db);
  const a = createPost(db, w.dave.id, { petIds: [w.buck.id], media, caption: "#BeachDay", visibility: "public" });
  createPost(db, w.chris.id, { petIds: [w.cornelius.id], media, caption: "#beachday #heatlamp", visibility: "private" });
  assert.deepEqual(hashtagFeed(db, null, "#beachday").items.map((p) => p.id), [a.id]);
  assert.equal(hashtagFeed(db, w.chris.id, "beachday").items.length, 2);
  editPost(db, w.dave.id, a.id, { caption: "#parkday" });
  assert.equal(hashtagFeed(db, null, "beachday").items.length, 0);
  assert.deepEqual(trendingHashtags(db, "2000-01-01"), [{ tag: "parkday", posts: 1 }]);
});
