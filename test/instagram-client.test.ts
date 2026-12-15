import { test } from "node:test";
import assert from "node:assert/strict";
import { InstagramClient } from "../src/integrations/instagram/client.ts";
import { cfg, fakeInstagram } from "./helpers/fake-instagram.ts";

test("authorize URL carries client, redirect, scopes and state", () => {
  const u = new URL(new InstagramClient(cfg).authorizeUrl("st4te"));
  assert.equal(u.origin + u.pathname, "https://www.instagram.com/oauth/authorize");
  assert.equal(u.searchParams.get("client_id"), "123");
  assert.equal(u.searchParams.get("scope"), "instagram_business_basic,instagram_business_content_publish");
  assert.equal(u.searchParams.get("state"), "st4te");
  assert.equal(u.searchParams.get("response_type"), "code");
});

test("code -> short token -> long token -> refresh -> me", async () => {
  const ig = fakeInstagram({
    "POST api.instagram.com/oauth/access_token": (c) => {
      const f = new URLSearchParams(c.body);
      assert.equal(f.get("code"), "abc");
      assert.equal(f.get("grant_type"), "authorization_code");
      return [200, { data: [{ access_token: "short", user_id: 17841400000, permissions: "instagram_business_basic" }] }];
    },
    "GET graph.instagram.com/access_token": (c) => {
      assert.equal(c.url.searchParams.get("grant_type"), "ig_exchange_token");
      return [200, { access_token: "long", token_type: "bearer", expires_in: 5184000 }];
    },
    "GET graph.instagram.com/refresh_access_token": () => [200, { access_token: "long2", expires_in: 5184000 }],
    "GET graph.instagram.com/me": () => [200, { user_id: "17841400000", username: "buck.the.lab" }],
  });
  const client = new InstagramClient(cfg, ig.fetch);
  const short = await client.exchangeCode("abc#_");
  assert.deepEqual(short, { accessToken: "short", userId: "17841400000", permissions: ["instagram_business_basic"] });
  assert.deepEqual(await client.longLived("short"), { accessToken: "long", expiresIn: 5184000 });
  assert.equal((await client.refresh("long")).accessToken, "long2");
  assert.deepEqual(await client.me("long2"), { id: "17841400000", username: "buck.the.lab" });
});

test("Instagram errors become domain errors", async () => {
  const ig = fakeInstagram({
    "GET graph.instagram.com/me": () => [400, { error: { message: "Invalid OAuth access token", code: 190 } }],
  });
  await assert.rejects(new InstagramClient(cfg, ig.fetch).me("bad"), (e: Error & { code?: string }) => {
    assert.equal(e.code, "unauthorized");
    assert.match(e.message, /Invalid OAuth/);
    return true;
  });
});

test("list media pages and the two-step publish", async () => {
  const ig = fakeInstagram({
    "GET graph.instagram.com/me/media": (c) =>
      c.url.searchParams.get("after")
        ? [200, { data: [{ id: "m1", media_type: "IMAGE", media_url: "https://cdn/1.jpg", timestamp: "2026-01-01T00:00:00+0000" }], paging: {} }]
        : [200, { data: [{ id: "m2", media_type: "VIDEO", media_url: "https://cdn/2.mp4", timestamp: "2026-01-02T00:00:00+0000" }], paging: { cursors: { after: "C1" }, next: "https://graph.instagram.com/me/media?after=C1" } }],
    "POST graph.instagram.com/1784/media": (c) => {
      const f = new URLSearchParams(c.body);
      assert.equal(f.get("image_url"), "https://pawfolio.example/uploads/a.jpg");
      assert.equal(f.get("caption"), "Beach day");
      return [200, { id: "container-9" }];
    },
    "GET graph.instagram.com/container-9": () => [200, { status_code: "FINISHED", id: "container-9" }],
    "POST graph.instagram.com/1784/media_publish": (c) => {
      assert.equal(new URLSearchParams(c.body).get("creation_id"), "container-9");
      return [200, { id: "ig-media-77" }];
    },
  });
  const client = new InstagramClient(cfg, ig.fetch);
  const p1 = await client.listMedia("tok");
  assert.deepEqual([p1.items[0].id, p1.next], ["m2", "C1"]);
  const p2 = await client.listMedia("tok", "C1");
  assert.deepEqual([p2.items[0].id, p2.next], ["m1", null]);
  const container = await client.createContainer("1784", "tok", { mediaUrl: "https://pawfolio.example/uploads/a.jpg", kind: "image", caption: "Beach day" });
  assert.equal(await client.containerStatus(container, "tok"), "FINISHED");
  assert.equal(await client.publish("1784", "tok", container), "ig-media-77");
});