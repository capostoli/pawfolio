import { test } from "node:test";
import assert from "node:assert/strict";
import { openDb } from "../src/db.ts";
import { seed } from "../src/seed.ts";
import { SecretBox } from "../src/secretbox.ts";
import { InstagramClient } from "../src/integrations/instagram/client.ts";
import { crossPost, crossPostStatus, DAILY_PUBLISH_LIMIT } from "../src/integrations/instagram/publisher.ts";
import { createPost } from "../src/services/posts.ts";
import { cfg, igServer, linkInstagram } from "./helpers/fake-instagram.ts";

const box = new SecretBox("s".repeat(40));
const opts = { publicBaseUrl: "https://pawfolio.example", sleep: async () => {} };

test("share Buck's photo to Buck's Instagram", async () => {
  const db = openDb();
  const w = seed(db);
  const server = igServer("buck.the.lab", "1784", {
    "POST graph.instagram.com/1784/media": (c) => {
      assert.equal(new URLSearchParams(c.body).get("image_url"), "https://pawfolio.example/uploads/abcdefghijklmnopqrstuv.jpg");
      return [200, { id: "ctr" }];
    },
    "POST graph.instagram.com/1784/media_publish": () => [200, { id: "ig-1" }],
  });
  const ig = new InstagramClient(cfg, server.fetch);
  await linkInstagram(db, ig, box, w.dave.id, w.buck.id);
  const post = createPost(db, w.dave.id, { petIds: [w.buck.id], media: [{ kind: "image", url: "/uploads/abcdefghijklmnopqrstuv.jpg" }], caption: "Beach" });
  assert.equal(await crossPost(db, ig, box, w.dave.id, post.id, opts), "ig-1");
  assert.deepEqual(crossPostStatus(db, post.id), { status: "published", externalMediaId: "ig-1", error: null });
  await assert.rejects(crossPost(db, ig, box, w.dave.id, post.id, opts), /already shared/);
});

test("videos wait for processing; failures are recorded; rules hold", async () => {
  const db = openDb();
  const w = seed(db);
  let polls = 0;
  const server = igServer("buck.the.lab", "1784", {
    "POST graph.instagram.com/1784/media": () => [200, { id: "vctr" }],
    "GET graph.instagram.com/vctr": () => [200, { status_code: ++polls < 3 ? "IN_PROGRESS" : "ERROR" }],
  });
  const ig = new InstagramClient(cfg, server.fetch);
  const video = createPost(db, w.dave.id, { petIds: [w.buck.id], media: [{ kind: "video", url: "https://cdn.example.com/v.mp4" }] });
  await assert.rejects(crossPost(db, ig, box, w.dave.id, video.id, opts), /no.*linked|none of the tagged/);
  await linkInstagram(db, ig, box, w.dave.id, w.buck.id);
  await assert.rejects(crossPost(db, ig, box, w.chris.id, video.id, opts), /only the author/);
  await assert.rejects(crossPost(db, ig, box, w.dave.id, video.id, opts), /could not process the video \(ERROR\)/);
  assert.equal(polls, 3);
  assert.equal(crossPostStatus(db, video.id)?.status, "failed");
});

test("stops at the daily publishing limit per Instagram account", async () => {
  const db = openDb();
  const w = seed(db);
  let n = 0;
  const server = igServer("buck.the.lab", "1784", {
    "POST graph.instagram.com/1784/media": () => [200, { id: `c${n}` }],
    "POST graph.instagram.com/1784/media_publish": () => [200, { id: `ig${n++}` }],
  });
  const ig = new InstagramClient(cfg, server.fetch);
  await linkInstagram(db, ig, box, w.dave.id, w.buck.id);
  const mk = () => createPost(db, w.dave.id, { petIds: [w.buck.id], media: [{ kind: "image", url: "https://cdn.example.com/a.jpg" }] }).id;
  for (let i = 0; i < DAILY_PUBLISH_LIMIT; i++) await crossPost(db, ig, box, w.dave.id, mk(), opts);
  await assert.rejects(crossPost(db, ig, box, w.dave.id, mk(), opts), /per day/);
});