import { test } from "node:test";
import assert from "node:assert/strict";
import { hashPassword, needsRehash, verifyPassword } from "../src/auth/passwords.ts";

test("hash and verify; salts differ; weak passwords rejected", () => {
  const h1 = hashPassword("buck-loves-balls");
  const h2 = hashPassword("buck-loves-balls");
  assert.notEqual(h1, h2);
  assert.equal(verifyPassword("buck-loves-balls", h1), true);
  assert.equal(verifyPassword("buck-loves-ball", h1), false);
  assert.equal(verifyPassword("x", "garbage"), false);
  assert.equal(needsRehash(h1), false);
  assert.equal(needsRehash(h1.replace(/^scrypt\$\d+/, "scrypt$1024")), true);
  assert.throws(() => hashPassword("short"), /at least 10/);
});
