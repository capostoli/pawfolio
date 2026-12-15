import { test } from "node:test";
import assert from "node:assert/strict";
import { serve } from "../src/server.ts";

test("serve starts on a free port and stops cleanly", async () => {
  const r = await serve({ port: 0 });
  const res = await fetch(`http://127.0.0.1:${r.port}/health`);
  assert.deepEqual(await res.json(), { ok: true });
  await r.stop();
});
