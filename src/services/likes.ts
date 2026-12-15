import { type DB } from "../db.ts";
import { DomainError } from "../errors.ts";
import { nowIso } from "../clock.ts";
import { getProfile, type Profile } from "./profiles.ts";
import { roleOf } from "./guardians.ts";
import { canView } from "./visibility.ts";
import { notify, postAudienceOwners } from "./notifications.ts";

/**
 * `actorId` (a human) likes a post as `asProfileId`: as themself, or as one of
 * their pets. "Buck liked your post" is the point of the app.
 */
export function like(db: DB, actorId: string, postId: string, asProfileId: string = actorId): void {
  checkActingAs(db, actorId, asProfileId);
  if (!canView(db, actorId, postId)) throw new DomainError("not_found", "post not found");
  const res = db.prepare(
    "INSERT INTO likes (post_id, profile_id, acted_by, created_at) VALUES (?, ?, ?, ?) ON CONFLICT DO NOTHING",
  ).run(postId, asProfileId, actorId, nowIso());
  if (res.changes > 0) notify(db, postAudienceOwners(db, postId), "like", asProfileId, postId, actorId);
}

export function unlike(db: DB, actorId: string, postId: string, asProfileId: string = actorId): void {
  checkActingAs(db, actorId, asProfileId);
  db.prepare("DELETE FROM likes WHERE post_id = ? AND profile_id = ?").run(postId, asProfileId);
}

export function likesOf(db: DB, postId: string): Profile[] {
  return db
    .prepare(
      `SELECT p.* FROM likes l JOIN profiles p ON p.id = l.profile_id
       WHERE l.post_id = ? ORDER BY l.created_at DESC, p.handle`,
    )
    .all(postId) as unknown as Profile[];
}

export function likeCount(db: DB, postId: string): number {
  const r = db.prepare("SELECT COUNT(*) AS n FROM likes WHERE post_id = ?").get(postId) as { n: number };
  return Number(r.n);
}

/** A human acts as themself or as a pet they guard. */
export function checkActingAs(db: DB, actorId: string, asProfileId: string): void {
  if (getProfile(db, actorId).kind !== "human") throw new DomainError("invalid", "a human must act");
  if (asProfileId === actorId) return;
  if (!roleOf(db, asProfileId, actorId)) throw new DomainError("forbidden", "you can only act as your own pets");
}
