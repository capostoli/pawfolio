import { type DB } from "../db.ts";
import { now, nowIso } from "../clock.ts";
import type { SecretBox } from "../secretbox.ts";
import type { InstagramClient } from "../integrations/instagram/client.ts";
import { inboxOwners, notify } from "../services/notifications.ts";

export const REFRESH_WITHIN_DAYS = 10;

/**
 * Daily job. Long-lived Instagram tokens last 60 days and can be refreshed.
 * Refreshes tokens that expire within 10 days. When a refresh fails (the
 * person revoked access), the guardians get a "reconnect" notification once.
 */
export async function refreshInstagramTokens(db: DB, ig: InstagramClient, box: SecretBox): Promise<{ refreshed: number; failed: number }> {
  const soon = new Date(now().getTime() + REFRESH_WITHIN_DAYS * 86_400_000).toISOString();
  const rows = db
    .prepare("SELECT profile_id, token_sealed FROM external_accounts WHERE provider = 'instagram' AND token_expires_at < ? AND token_expires_at > ?")
    .all(soon, nowIso()) as { profile_id: string; token_sealed: string }[];
  let refreshed = 0;
  let failed = 0;
  for (const r of rows) {
    try {
      const t = await ig.refresh(box.open(r.token_sealed));
      db.prepare("UPDATE external_accounts SET token_sealed = ?, token_expires_at = ? WHERE profile_id = ? AND provider = 'instagram'").run(
        box.seal(t.accessToken),
        new Date(now().getTime() + t.expiresIn * 1000).toISOString(),
        r.profile_id,
      );
      refreshed++;
    } catch {
      failed++;
      const already = db
        .prepare("SELECT 1 FROM notifications WHERE type = 'instagram_reconnect' AND subject_id = ? AND read_at IS NULL")
        .get(r.profile_id);
      if (!already) notify(db, inboxOwners(db, r.profile_id), "instagram_reconnect", null, r.profile_id);
    }
  }
  return { refreshed, failed };
}
