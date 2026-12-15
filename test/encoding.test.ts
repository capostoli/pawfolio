import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

const files = execFileSync("git", ["ls-files"], { encoding: "utf8" })
  .split("\n")
  .filter((f) => /\.(ts|js|css|html|md|json|yml)$/.test(f) && f !== "package-lock.json");

test("text files are UTF-8 without a BOM and without double-encoded characters", () => {
  for (const f of files) {
    const buf = readFileSync(f);
    assert.notDeepEqual([...buf.subarray(0, 3)], [0xef, 0xbb, 0xbf], `${f} starts with a BOM`);
    // "Ã" or "Â" followed by another Latin-1 symbol is the mark of UTF-8 read as Windows-1252.
    assert.doesNotMatch(buf.toString("utf8"), /[ÂÃ][\u0080-¿‚ƒ]/, `${f} has double-encoded text`);
  }
});
