import { test } from "node:test";
import assert from "node:assert/strict";
import { SecretBox } from "../src/secretbox.ts";

test("seal and open; tampering and wrong keys fail", () => {
  const box = new SecretBox("k".repeat(32));
  const s = box.seal("IGQVJ-token");
  assert.notEqual(s, box.seal("IGQVJ-token"));
  assert.equal(box.open(s), "IGQVJ-token");
  const parts = s.split(".");
  parts[3] = Buffer.from("tampered").toString("base64url");
  assert.throws(() => box.open(parts.join(".")), /unreadable/);
  assert.throws(() => new SecretBox("j".repeat(32)).open(s), /unreadable/);
  assert.throws(() => new SecretBox("short"), /32 characters/);
});
