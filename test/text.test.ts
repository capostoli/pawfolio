import { test } from "node:test";
import assert from "node:assert/strict";
import { hashtags, mentions } from "../src/text.ts";

test("hashtags: unicode, lowercase, unique, not inside words or URLs", () => {
  assert.deepEqual(hashtags("#BeachDay with @chris #labrador #beachday #perro_feliz"), ["beachday", "labrador", "perro_feliz"]);
  assert.deepEqual(hashtags("see https://x.io/page#anchor and a&#39;b"), []);
  assert.deepEqual(hashtags("#café"), ["café"]);
});

test("mentions: handles only, not emails", () => {
  assert.deepEqual(mentions("Hi @Chris and @cornelius! mail dave@example.com @ab"), ["chris", "cornelius"]);
});
