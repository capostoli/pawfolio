import { test } from "node:test";
import assert from "node:assert/strict";
import { openDb } from "../src/db.ts";
import { seed } from "../src/seed.ts";
import { signUp } from "../src/services/profiles.ts";
import { createPost } from "../src/services/posts.ts";
import { addComment } from "../src/services/comments.ts";
import { inbox } from "../src/services/notifications.ts";

const media = [{ kind: "image" as const, url: "https://cdn.example.com/a.jpg" }];

test("mentioning @cornelius reaches Chris; mentions never leak private posts", () => {
  const db = openDb();
  const w = seed(db);
  const pat = signUp(db, { email: "p@x.io", handle: "pat", displayName: "Pat" });
  const post = createPost(db, w.dave.id, { petIds: [w.buck.id], media, caption: "with @cornelius and @pat" });
  const mentionsOf = (id: string) => inbox(db, id).filter((n) => n.type === "mention");
  assert.deepEqual(mentionsOf(w.chris.id).map((n) => n.actor?.handle), ["dave"]);
  assert.deepEqual(mentionsOf(pat.id), []);
  addComment(db, w.chris.id, post.id, "hi @dave", w.cornelius.id);
  assert.deepEqual(mentionsOf(w.dave.id).map((n) => n.actor?.handle), ["cornelius"]);
});
