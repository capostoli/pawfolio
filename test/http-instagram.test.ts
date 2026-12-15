import { test } from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { openDb } from "../src/db.ts";
import { SecretBox } from "../src/secretbox.ts";
import { InstagramClient } from "../src/integrations/instagram/client.ts";
import { startServer } from "./helpers/http.ts";
import { pet, user } from "./helpers/users.ts";
import { cfg, igServer } from "./helpers/fake-instagram.ts";

test("without Instagram config the routes say 503", async (t) => {
  const s = await startServer();
  t.after(() => s.close());
  const dave = await user(s, "dave");
  await pet(s, dave, "buck", "dog");
  assert.deepEqual((await s.call("GET", "/integrations/instagram")).json, { enabled: false });
  assert.equal((await s.call("POST", "/profiles/buck/instagram/connect", {}, dave)).status, 503);
});

test("connect Buck's Instagram over HTTP and receive a signed webhook", async (t) => {
  const ig = new InstagramClient(cfg, igServer().fetch);
  const s = await startServer(openDb(), {
    instagram: { client: ig, box: new SecretBox("s".repeat(40)), publicBaseUrl: "https://pawfolio.example", webhookVerifyToken: "vt" },
  });
  t.after(() => s.close());
  const dave = await user(s, "dave");
  await pet(s, dave, "buck", "dog");
  const { url } = (await s.call("POST", "/profiles/buck/instagram/connect", {}, dave)).json;
  const state = new URL(url).searchParams.get("state");
  const fin = await s.call("POST", "/integrations/instagram/finish", { state, code: "abc" }, dave);
  assert.equal(fin.status, 201);
  assert.deepEqual((await s.call("GET", "/profiles/buck/instagram")).json, { linked: true, username: "buck.the.lab", lastSyncedAt: null });
  assert.deepEqual((await s.call("GET", "/profiles/buck")).json.instagram, { username: "buck.the.lab", url: "https://www.instagram.com/buck.the.lab/" });
  assert.equal((await s.call("GET", "/profiles/dave")).json.instagram, null);

  const challenge = await fetch(`${s.base}/webhooks/instagram?hub.mode=subscribe&hub.verify_token=vt&hub.challenge=42`);
  assert.equal(await challenge.text(), "42");
  const body = JSON.stringify({ object: "instagram", entry: [] });
  const sig = "sha256=" + createHmac("sha256", cfg.clientSecret).update(body).digest("hex");
  assert.equal((await fetch(`${s.base}/webhooks/instagram`, { method: "POST", headers: { "x-hub-signature-256": sig }, body })).status, 200);
  assert.equal((await fetch(`${s.base}/webhooks/instagram`, { method: "POST", body })).status, 403);

  assert.equal((await s.call("DELETE", "/profiles/buck/instagram", undefined, dave)).status, 204);
  assert.deepEqual((await s.call("GET", "/profiles/buck/instagram")).json, { linked: false });
});
