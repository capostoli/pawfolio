import { test } from "node:test";
import assert from "node:assert/strict";
import { openDb } from "../src/db.ts";
import { seed } from "../src/seed.ts";
import { SecretBox } from "../src/secretbox.ts";
import { InstagramClient } from "../src/integrations/instagram/client.ts";
import { linkedAccount, tokenFor } from "../src/integrations/instagram/connect.ts";
import { refreshInstagramTokens } from "../src/jobs/instagram-tokens.ts";
import { inbox } from "../src/services/notifications.ts";
import { advanceClock, setClock } from "../src/clock.ts";
import { cfg, igServer, linkInstagram } from "./helpers/fake-instagram.ts";

const box = new SecretBox("s".repeat(40));

test("tokens near expiry are refreshed; revoked ones ask the guardians to reconnect once", async (t) => {
  t.after(() => setClock(null));
  setClock(new Date("2026-01-01T00:00:00Z"));
  const db = openDb();
  const w = seed(db);
  let revoked = false;
  const server = igServer("buck.the.lab", "1784", {
    "GET graph.instagram.com/refresh_access_token": () =>
      revoked ? [400, { error: { message: "Error validating access token", code: 190 } }] : [200, { access_token: "long-fresh", expires_in: 5184000 }],
  });
  const ig = new InstagramClient(cfg, server.fetch);
  await linkInstagram(db, ig, box, w.dave.id, w.buck.id);

  assert.deepEqual(await refreshInstagramTokens(db, ig, box), { refreshed: 0, failed: 0 });
  advanceClock(55 * 86_400_000);
  assert.deepEqual(await refreshInstagramTokens(db, ig, box), { refreshed: 1, failed: 0 });
  assert.equal(tokenFor(db, box, w.buck.id).token, "long-fresh");
  assert.equal(linkedAccount(db, w.buck.id)!.tokenExpiresAt, "2026-04-26T00:00:00.000Z");

  revoked = true;
  advanceClock(55 * 86_400_000);
  assert.deepEqual(await refreshInstagramTokens(db, ig, box), { refreshed: 0, failed: 1 });
  await refreshInstagramTokens(db, ig, box);
  assert.equal(inbox(db, w.dave.id).filter((n) => n.type === "instagram_reconnect").length, 1);
});
