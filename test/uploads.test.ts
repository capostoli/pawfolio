import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openDb } from "../src/db.ts";
import { detectType } from "../src/services/uploads.ts";
import { startServer } from "./helpers/http.ts";
import { pet, user } from "./helpers/users.ts";

const PNG = Buffer.from("89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d4944415478da63f8cfc0f01f0005000201a5f2ab4b0000000049454e44ae426082", "hex");

test("magic-byte detection ignores what the client claims", () => {
  assert.equal(detectType(PNG)?.mime, "image/png");
  assert.equal(detectType(Buffer.from("<html><script>alert(1)</script>")), null);
});

test("upload a photo, then post it", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "pawfolio-up-"));
  const s = await startServer(openDb(), { uploadDir: dir });
  t.after(async () => {
    await s.close();
    rmSync(dir, { recursive: true, force: true });
  });
  const dave = await user(s, "dave");
  await pet(s, dave, "buck", "dog");
  const up = await fetch(s.base + "/uploads", { method: "POST", headers: { authorization: `Bearer ${dave}`, "content-type": "image/png" }, body: PNG });
  assert.equal(up.status, 201);
  const { url, kind } = (await up.json()) as { url: string; kind: string };
  assert.match(url, /^\/uploads\/[A-Za-z0-9_-]{22}\.png$/);
  const got = await fetch(s.base + url);
  assert.equal(got.headers.get("content-type"), "image/png");
  assert.deepEqual(Buffer.from(await got.arrayBuffer()), PNG);
  const post = await s.call("POST", "/posts", { pets: ["buck"], media: [{ kind, url }] }, dave);
  assert.equal(post.status, 201);

  const html = await fetch(s.base + "/uploads", { method: "POST", headers: { authorization: `Bearer ${dave}` }, body: "<html>" });
  assert.equal(html.status, 400);
  assert.equal((await fetch(s.base + "/uploads", { method: "POST", body: PNG })).status, 401);
  assert.equal((await fetch(s.base + "/uploads/..%2f..%2fpackage.json")).status, 404);
});
