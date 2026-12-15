import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync, existsSync } from "node:fs";
import { join, resolve, dirname } from "node:path";

function jsFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? jsFiles(join(dir, e.name)) : e.name.endsWith(".js") ? [join(dir, e.name)] : [],
  );
}

test("every web client file parses", () => {
  for (const f of jsFiles("web")) {
    execFileSync(process.execPath, ["--check", f], { stdio: "pipe" });
  }
});

test("every relative import in the web client points at a real file and a real export", () => {
  for (const f of jsFiles("web")) {
    const src = readFileSync(f, "utf8");
    for (const m of src.matchAll(/import\s+\{([^}]+)\}\s+from\s+"(\.[^"]+)"/g)) {
      const target = resolve(dirname(f), m[2]);
      assert.ok(existsSync(target), `${f}: ${m[2]} missing`);
      const targetSrc = readFileSync(target, "utf8");
      for (const name of m[1].split(",").map((s) => s.trim()).filter(Boolean)) {
        assert.match(targetSrc, new RegExp(`export (async )?(function|const|class) ${name}\\b|export \\{[^}]*\\b${name}\\b`), `${f}: ${name} not exported by ${m[2]}`);
      }
    }
  }
});

test("the web client never uses innerHTML", () => {
  for (const f of jsFiles("web")) assert.doesNotMatch(readFileSync(f, "utf8"), /innerHTML|outerHTML|insertAdjacentHTML/, f);
});
