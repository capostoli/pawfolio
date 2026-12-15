import { type DB } from "../db.ts";
import { DomainError } from "../errors.ts";
import { nowIso } from "../clock.ts";
import { getProfile, type Profile } from "./profiles.ts";

/** Humans whose blocks apply to a profile: the human itself, or a pet's guardians. */
export function controllersOf(db: DB, profileId: string): string[] {
  const p = getProfile(db, profileId);
  if (p.kind === "human") return [p.id];
  return (db.prepare("SELECT human_id FROM guardianships WHERE pet_id = ?").all(profileId) as { human_id: string }[]).map(
    (r) => r.human_id,
  );
}

export function isBlockedFrom(db: DB, humanId: string, profileId: string): boolean {
  const ids = controllersOf(db, profileId);
  if (ids.length === 0) return false;
  const marks = ids.map(() => "?").join(",");
  return !!db
    .prepare(
      `SELECT 1 FROM blocks
       WHERE (blocker_id IN (${marks}) AND blocked_id = ?) OR (blocked_id IN (${marks}) AND blocker_id = ?)`,
    )
    .get(...ids, humanId, ...ids, humanId);
}

/**
 * One-way follow, like Instagram. A human follows any profile, human or pet.
 * Following is separate from friendship and does not create pet friendships.
 */
export function follow(db: DB, followerId: string, followeeId: string): void {
  if (getProfile(db, followerId).kind !== "human") throw new DomainError("invalid", "only humans follow");
  if (followerId === followeeId) throw new DomainError("invalid", "you cannot follow yourself");
  if (isBlockedFrom(db, followerId, followeeId)) throw new DomainError("forbidden", "you cannot follow this profile");
  db.prepare("INSERT INTO follows (follower_id, followee_id, created_at) VALUES (?, ?, ?) ON CONFLICT DO NOTHING").run(
    followerId,
    followeeId,
    nowIso(),
  );
}

export function unfollow(db: DB, followerId: string, followeeId: string): void {
  db.prepare("DELETE FROM follows WHERE follower_id = ? AND followee_id = ?").run(followerId, followeeId);
}

export function followersOf(db: DB, profileId: string): Profile[] {
  return db
    .prepare(
      `SELECT p.* FROM follows f JOIN profiles p ON p.id = f.follower_id
       WHERE f.followee_id = ? ORDER BY f.created_at DESC, p.handle`,
    )
    .all(profileId) as unknown as Profile[];
}

export function followingOf(db: DB, humanId: string): Profile[] {
  return db
    .prepare(
      `SELECT p.* FROM follows f JOIN profiles p ON p.id = f.followee_id
       WHERE f.follower_id = ? ORDER BY f.created_at DESC, p.handle`,
    )
    .all(humanId) as unknown as Profile[];
}

export function followCounts(db: DB, profileId: string): { followers: number; following: number } {
  const r = db
    .prepare(
      `SELECT (SELECT COUNT(*) FROM follows WHERE followee_id = :id) AS followers,
              (SELECT COUNT(*) FROM follows WHERE follower_id = :id) AS following`,
    )
    .get({ id: profileId }) as { followers: number; following: number };
  return { followers: Number(r.followers), following: Number(r.following) };
}
