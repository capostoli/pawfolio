import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openDb } from "../src/db.ts";
import { seed } from "../src/seed.ts";
import { SecretBox } from "../src/secretbox.ts";
import { UploadStore } from "../src/services/uploads.ts";
import { InstagramClient } from "../src/integrations/instagram/client.ts";
import { importInstagram } from "../src/integrations/instagram/importer.ts";
import { linkedAccount } from "../src/integrations/instagram/connect.ts";
import { petFeed } from "../src/services/feed.ts";
import { inbox } from "../src/services/notifications.ts";
import { cfg, igServer, linkInstagram } from "./helpers/fake-instagram.ts";

const JPG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4]);
const box = new SecretBox("s".repeat(40));

test("imports Buck's Instagram once, with files copied and original times kept", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "pawfolio-ig-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const db = openDb();
  const w = seed(db);
  const server = igServer("buck.the.lab", "1784", {
    "GET graph.instagram.com/me/media": (c) =>
      c.url.searchParams.get("after")
        ? [200, { data: [{ id: "m1", media_type: "IMAGE", media_url: "https://scontent.cdninstagram.com/1.jpg", caption: "first walk @cornelius", timestamp: "2025-03-01T10:00:00+0000" }], paging: {} }]
        : [200, {
            data: [{ id: "m2", media_type: "CAROUSEL_ALBUM", caption: "#beachday", timestamp: "2025-06-01T10:00:00+0000",
              children: { data: [{ id: "c1", media_type: "IMAGE", media_url: "https://scontent.cdninstagram.com/2a.jpg" }, { id: "c2", media_type: "IMAGE", media_url: "https://scontent.cdninstagram.com/2b.jpg" }] } }],
            paging: { cursors: { after: "P2" }, next: "https://graph.instagram.com/me/media?after=P2" },
          }],
    "GET scontent.cdninstagram.com/1.jpg": () => [200, JPG],
    "GET scontent.cdninstagram.com/2a.jpg": () => [200, JPG],
    "GET scontent.cdninstagram.com/2b.jpg": () => [200, JPG],
  });
  const ig = new InstagramClient(cfg, server.fetch);
  await linkInstagram(db, ig, box, w.dave.id, w.buck.id);
  const store = new UploadStore(dir);

  assert.deepEqual(await importInstagram(db, ig, box, store, w.dave.id, w.buck.id), { imported: 2, skipped: 0 });
  assert.deepEqual(await importInstagram(db, ig, box, store, w.dave.id, w.buck.id), { imported: 0, skipped: 2 });

  const posts = petFeed(db, w.chris.id, w.buck.id).items;
  assert.deepEqual(posts.map((p) => [p.caption, p.media.length, p.created_at]), [
    ["#beachday", 2, "2025-06-01T10:00:00.000Z"],
    ["first walk @cornelius", 1, "2025-03-01T10:00:00.000Z"],
  ]);
  assert.ok(posts.every((p) => p.media.every((m) => m.url.startsWith("/uploads/"))));
  assert.equal(inbox(db, w.chris.id).some((n) => n.type === "mention"), false, "old captions do not ping people");
  assert.ok(linkedAccount(db, w.buck.id)!.lastSyncedAt);
  await assert.rejects(importInstagram(db, ig, box, store, w.chris.id, w.buck.id), /not a guardian/);
});
