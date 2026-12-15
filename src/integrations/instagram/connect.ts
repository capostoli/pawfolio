import { randomBytes } from "node:crypto";
import { type DB } from "../../db.ts";
import { DomainError } from "../../errors.ts";
import { now, nowIso } from "../../clock.ts";
import { canEditProfile, getProfile } from "../../services/profiles.ts";
import type { SecretBox } from "../../secretbox.ts";
import type { InstagramClient } from "./client.ts";

export const STATE_TTL_MIN = 10;

export interface LinkedAccount {
  profileId: string;
  externalUserId: string;
  username: string;
  tokenExpiresAt: string;
  lastSyncedAt: string | null;
}

/**
 * Step 1: Dave asks to connect Buck's Instagram. Any profile he may edit can be
 * linked: his own, or a pet he guards. Returns the Instagram URL to open.
 */
export function startConnect(db: DB, ig: InstagramClient, humanId: string, profileId: string): string {
  getProfile(db, profileId);
  if (!canEditProfile(db, humanId, profileId)) throw new DomainError("forbidden", "you cannot connect this profile");
  db.prepare("DELETE FROM oauth_states WHERE expires_at < ?").run(nowIso());
  const state = randomBytes(24).toString("base64url");
  db.prepare("INSERT INTO oauth_states (state, provider, profile_id, human_id, expires_at) VALUES (?, 'instagram', ?, ?, ?)").run(
    state,
    profileId,
    humanId,
    new Date(now().getTime() + STATE_TTL_MIN * 60_000).toISOString(),
  );
  return ig.authorizeUrl(state);
}

/**
 * Step 2: Instagram redirects back with `code` and `state`. The state is single
 * use and must belong to the same signed-in human (stops login CSRF).
 */
export async function finishConnect(db: DB, ig: InstagramClient, box: SecretBox, humanId: string, state: string, code: string): Promise<LinkedAccount> {
  const row = db.prepare("SELECT * FROM oauth_states WHERE state = ? AND provider = 'instagram'").get(state) as
    | { profile_id: string; human_id: string; expires_at: string }
    | undefined;
  db.prepare("DELETE FROM oauth_states WHERE state = ?").run(state);
  if (!row || row.expires_at < nowIso() || row.human_id !== humanId) {
    throw new DomainError("invalid", "this Instagram link expired, start again");
  }
  const short = await ig.exchangeCode(code);
  const long = await ig.longLived(short.accessToken);
  const me = await ig.me(long.accessToken);
  const taken = db
    .prepare("SELECT profile_id FROM external_accounts WHERE provider = 'instagram' AND external_user_id = ?")
    .get(me.id) as { profile_id: string } | undefined;
  if (taken && taken.profile_id !== row.profile_id) {
    throw new DomainError("conflict", `@${me.username} on Instagram is already linked to another profile`);
  }
  const expires = new Date(now().getTime() + long.expiresIn * 1000).toISOString();
  db.prepare(
    `INSERT INTO external_accounts (profile_id, provider, external_user_id, username, token_sealed, token_expires_at, connected_by, created_at)
     VALUES (?, 'instagram', ?, ?, ?, ?, ?, ?)
     ON CONFLICT (profile_id, provider) DO UPDATE SET external_user_id = excluded.external_user_id, username = excluded.username,
       token_sealed = excluded.token_sealed, token_expires_at = excluded.token_expires_at, connected_by = excluded.connected_by`,
  ).run(row.profile_id, me.id, me.username, box.seal(long.accessToken), expires, humanId, nowIso());
  return linkedAccount(db, row.profile_id)!;
}

export function linkedAccount(db: DB, profileId: string): LinkedAccount | null {
  const r = db.prepare("SELECT * FROM external_accounts WHERE profile_id = ? AND provider = 'instagram'").get(profileId) as
    | { profile_id: string; external_user_id: string; username: string; token_expires_at: string; last_synced_at: string | null }
    | undefined;
  if (!r) return null;
  return { profileId: r.profile_id, externalUserId: r.external_user_id, username: r.username, tokenExpiresAt: r.token_expires_at, lastSyncedAt: r.last_synced_at };
}

/** The decrypted token, for the importer and the publisher only. */
export function tokenFor(db: DB, box: SecretBox, profileId: string): { token: string; igUserId: string } {
  const r = db.prepare("SELECT token_sealed, external_user_id, token_expires_at FROM external_accounts WHERE profile_id = ? AND provider = 'instagram'").get(profileId) as
    | { token_sealed: string; external_user_id: string; token_expires_at: string }
    | undefined;
  if (!r) throw new DomainError("not_found", "no Instagram account linked");
  if (r.token_expires_at <= nowIso()) throw new DomainError("unauthorized", "the Instagram link expired, connect again");
  return { token: box.open(r.token_sealed), igUserId: r.external_user_id };
}

export function disconnect(db: DB, humanId: string, profileId: string): void {
  if (!canEditProfile(db, humanId, profileId)) throw new DomainError("forbidden", "you cannot change this profile");
  db.prepare("DELETE FROM external_accounts WHERE profile_id = ? AND provider = 'instagram'").run(profileId);
}
