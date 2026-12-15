import { type DB, transaction } from "../db.ts";
import { DomainError } from "../errors.ts";
import { nowIso } from "../clock.ts";
import { getProfile } from "./profiles.ts";

/** True when either human blocked the other. */
export function isBlockedEitherWay(db: DB, aId: string, bId: string): boolean {
  return !!db
    .prepare(
      `SELECT 1 FROM blocks
       WHERE (blocker_id = ? AND blocked_id = ?) OR (blocker_id = ? AND blocked_id = ?)`,
    )
    .get(aId, bId, bId, aId);
}

/**
 * Blocks a human. Ends the friendship and any pending request, so the pets'
 * derived friendship also ends.
 */
export function block(db: DB, blockerId: string, blockedId: string): void {
  transaction(db, () => {
    if (blockerId === blockedId) throw new DomainError("invalid", "you cannot block yourself");
    if (getProfile(db, blockerId).kind !== "human" || getProfile(db, blockedId).kind !== "human") {
      throw new DomainError("invalid", "blocks are between humans");
    }
    db.prepare(
      "INSERT INTO blocks (blocker_id, blocked_id, created_at) VALUES (?, ?, ?) ON CONFLICT DO NOTHING",
    ).run(blockerId, blockedId, nowIso());
    db.prepare(
      `DELETE FROM friendships
       WHERE (requester_id = ? AND addressee_id = ?) OR (requester_id = ? AND addressee_id = ?)`,
    ).run(blockerId, blockedId, blockedId, blockerId);
    // Remove follows between the two humans and between each human and the other's pets.
    db.prepare(
      `DELETE FROM follows
       WHERE (follower_id = :a AND (followee_id = :b OR followee_id IN (SELECT pet_id FROM guardianships WHERE human_id = :b)))
          OR (follower_id = :b AND (followee_id = :a OR followee_id IN (SELECT pet_id FROM guardianships WHERE human_id = :a)))`,
    ).run({ a: blockerId, b: blockedId });
  });
}

export function unblock(db: DB, blockerId: string, blockedId: string): void {
  const res = db.prepare("DELETE FROM blocks WHERE blocker_id = ? AND blocked_id = ?").run(blockerId, blockedId);
  if (res.changes === 0) throw new DomainError("not_found", "not blocked");
}
