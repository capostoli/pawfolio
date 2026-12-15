import { test } from "node:test";
import assert from "node:assert/strict";
import { openDb } from "../src/db.ts";
import { seed } from "../src/seed.ts";
import { SecretBox } from "../src/secretbox.ts";
import { InstagramClient } from "../src/integrations/instagram/client.ts";
import { disconnect, finishConnect, linkedAccount, startConnect, tokenFor } from "../src/integrations/instagram/connect.ts";
import { advanceClock, setClock } from "../src/clock.ts";
import { cfg, fakeInstagram } from "./helpers/fake-instagram.ts";

export function igServer(username = "buck.the.lab", userId = "1784") {
  return fakeInstagram({
    "POST api.instagram.com/oauth/access_token": () => [200, { data: [{ access_token: "short", user_id: userId, permissions: "instagram_business_basic" }] }],
    "GET graph.instagram.com/access_token": () => [200, { access_token: `long-${userId}`, expires_in: 5184000 }],
    "GET graph.instagram.com/me": () => [200, { user_id: userId, username }],
  });
}

const box = new SecretBox("s".repeat(40));

test("Dave links Buck's own Instagram; the token is stored encrypted", async () => {
  const db = openDb();
  const w = seed(db);
  const ig = new InstagramClient(cfg, igServer().fetch);
  const url = new URL(startConnect(db, ig, w.dave.id, w.buck.id));
  const state = url.searchParams.get("state")!;
  const linked = await finishConnect(db, ig, box, w.dave.id, state, "code");
  assert.equal(linked.username, "buck.the.lab");
  const raw = db.prepare("SELECT token_sealed FROM external_accounts").get() as { token_sealed: string };
  assert.equal(raw.token_sealed.includes("long-1784"), false);
  assert.deepEqual(tokenFor(db, box, w.buck.id), { token: "long-1784", igUserId: "1784" });
  await assert.rejects(finishConnect(db, ig, box, w.dave.id, state, "code"), /expired/);
  disconnect(db, w.dave.id, w.buck.id);
  assert.equal(linkedAccount(db, w.buck.id), null);
});

test("state must match the human, be fresh, and the account cannot link twice", async (t) => {
  t.after(() => setClock(null));
  setClock(new Date("2026-01-01T00:00:00Z"));
  const db = openDb();
  const w = seed(db);
  const ig = new InstagramClient(cfg, igServer().fetch);
  assert.throws(() => startConnect(db, ig, w.chris.id, w.buck.id), /cannot connect/);
  const s1 = new URL(startConnect(db, ig, w.dave.id, w.buck.id)).searchParams.get("state")!;
  await assert.rejects(finishConnect(db, ig, box, w.chris.id, s1, "code"), /expired/);
  const s2 = new URL(startConnect(db, ig, w.dave.id, w.buck.id)).searchParams.get("state")!;
  advanceClock(11 * 60_000);
  await assert.rejects(finishConnect(db, ig, box, w.dave.id, s2, "code"), /expired/);
  const s3 = new URL(startConnect(db, ig, w.dave.id, w.buck.id)).searchParams.get("state")!;
  await finishConnect(db, ig, box, w.dave.id, s3, "code");
  const s4 = new URL(startConnect(db, ig, w.dave.id, w.dave.id)).searchParams.get("state")!;
  await assert.rejects(finishConnect(db, ig, box, w.dave.id, s4, "code"), /already linked/);
});
