import { test } from "node:test";
import assert from "node:assert/strict";
import { loadConfig } from "../src/config.ts";

test("defaults: Instagram off", () => {
  const c = loadConfig({});
  assert.equal(c.port, 3000);
  assert.equal(c.instagram, undefined);
  assert.deepEqual(c.allowedOrigins, []);
});

test("full Instagram settings turn it on; partial settings fail loudly", () => {
  const env = {
    PAWFOLIO_PUBLIC_URL: "https://pawfolio.example/",
    INSTAGRAM_CLIENT_ID: "1",
    INSTAGRAM_CLIENT_SECRET: "2",
    INSTAGRAM_WEBHOOK_VERIFY_TOKEN: "3",
    PAWFOLIO_SECRET_KEY: "k".repeat(32),
    PAWFOLIO_ORIGINS: "https://a.example, https://b.example",
  };
  const c = loadConfig(env);
  assert.equal(c.instagram?.client.cfg.redirectUri, "https://pawfolio.example/instagram-callback.html");
  assert.deepEqual(c.allowedOrigins, ["https://a.example", "https://b.example"]);
  assert.equal(c.hsts, true);
  assert.equal(loadConfig({}).hsts, false);
  assert.throws(() => loadConfig({ INSTAGRAM_CLIENT_ID: "1" }), /incomplete.*INSTAGRAM_CLIENT_SECRET/);
});
