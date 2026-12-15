import { type DB } from "../db.ts";
import { DomainError } from "../errors.ts";
import { nowIso } from "../clock.ts";
import { getProfile, type Profile } from "./profiles.ts";
import { isBlockedEitherWay } from "./blocks.ts";
import { notify } from "./notifications.ts";

function requireHuman(db: DB, id: string): Profile {
  const p = getProfile(db, id);
  if (p.kind !== "human") {
    throw new DomainError("invalid", "pets do not send friend requests; their humans do");
  }
  return p;
}

/** Sends a request. If the other person already asked, this accepts it instead. */
export function requestFriendship(db: DB, fromId: string, toId: string): "pending" | "accepted" {
  requireHuman(db, fromId);
  requireHuman(db, toId);
  if (fromId === toId) throw new DomainError("invalid", "you cannot befriend yourself");
  if (isBlockedEitherWay(db, fromId, toId)) throw new DomainError("forbidden", "you cannot send this request");
  const existing = db
    .prepare(
      `SELECT requester_id, status FROM friendships
       WHERE (requester_id = ? AND addressee_id = ?) OR (requester_id = ? AND addressee_id = ?)`,
    )
    .get(fromId, toId, toId, fromId) as { requester_id: string; status: string } | undefined;
  if (existing) {
    if (existing.status === "accepted") throw new DomainError("conflict", "already friends");
    if (existing.requester_id === fromId) throw new DomainError("conflict", "request already sent");
    acceptFriendship(db, fromId, toId);
    return "accepted";
  }
  db.prepare(
    "INSERT INTO friendships (requester_id, addressee_id, status, created_at) VALUES (?, ?, 'pending', ?)",
  ).run(fromId, toId, nowIso());
  notify(db, [toId], "friend_request", fromId, null);
  return "pending";
}

/** `meId` accepts the pending request that `requesterId` sent. */
export function acceptFriendship(db: DB, meId: string, requesterId: string): void {
  const res = db
    .prepare(
      `UPDATE friendships SET status = 'accepted', responded_at = ?
       WHERE requester_id = ? AND addressee_id = ? AND status = 'pending'`,
    )
    .run(nowIso(), requesterId, meId);
  if (res.changes === 0) throw new DomainError("not_found", "no pending request from that person");
  notify(db, [requesterId], "friend_accepted", meId, null);
  announceNewPetFriends(db, meId, requesterId);
}

/**
 * Tells each side about the pets that just became friends:
 * Dave gets "Cornelius is now friends with Buck" (actor Cornelius, subject Buck).
 */
function announceNewPetFriends(db: DB, aId: string, bId: string): void {
  const pets = (h: string) =>
    (db.prepare("SELECT pet_id FROM guardianships WHERE human_id = ?").all(h) as { pet_id: string }[]).map((r) => r.pet_id);
  const aPets = pets(aId);
  const bPets = pets(bId);
  for (const ap of aPets) {
    for (const bp of bPets) {
      notify(db, [aId], "pet_friend", bp, ap, null);
      notify(db, [bId], "pet_friend", ap, bp, null);
    }
  }
}

/** Removes a friendship or a pending request in either direction. */
export function removeFriendship(db: DB, aId: string, bId: string): void {
  const res = db
    .prepare(
      `DELETE FROM friendships
       WHERE (requester_id = ? AND addressee_id = ?) OR (requester_id = ? AND addressee_id = ?)`,
    )
    .run(aId, bId, bId, aId);
  if (res.changes === 0) throw new DomainError("not_found", "no friendship to remove");
}

/** `meId` declines the pending request that `requesterId` sent. The requester is not told. */
export function declineFriendship(db: DB, meId: string, requesterId: string): void {
  const res = db
    .prepare("DELETE FROM friendships WHERE requester_id = ? AND addressee_id = ? AND status = 'pending'")
    .run(requesterId, meId);
  if (res.changes === 0) throw new DomainError("not_found", "no pending request from that person");
}

export interface PendingRequests {
  incoming: Profile[];
  outgoing: Profile[];
}

export function pendingRequests(db: DB, humanId: string): PendingRequests {
  const incoming = db
    .prepare(
      `SELECT p.* FROM friendships f JOIN profiles p ON p.id = f.requester_id
       WHERE f.addressee_id = ? AND f.status = 'pending' ORDER BY f.created_at DESC, p.handle`,
    )
    .all(humanId) as unknown as Profile[];
  const outgoing = db
    .prepare(
      `SELECT p.* FROM friendships f JOIN profiles p ON p.id = f.addressee_id
       WHERE f.requester_id = ? AND f.status = 'pending' ORDER BY f.created_at DESC, p.handle`,
    )
    .all(humanId) as unknown as Profile[];
  return { incoming, outgoing };
}

export function friendsOf(db: DB, humanId: string): Profile[] {
  return db
    .prepare(
      `SELECT p.* FROM friendships f
       JOIN profiles p ON p.id = CASE WHEN f.requester_id = ? THEN f.addressee_id ELSE f.requester_id END
       WHERE f.status = 'accepted' AND (f.requester_id = ? OR f.addressee_id = ?)
       ORDER BY p.handle`,
    )
    .all(humanId, humanId, humanId) as unknown as Profile[];
}

const FRIEND_IDS = `
  SELECT CASE WHEN requester_id = :id THEN addressee_id ELSE requester_id END AS id
  FROM friendships WHERE status = 'accepted' AND (requester_id = :id OR addressee_id = :id)`;

export function mutualFriends(db: DB, aId: string, bId: string): Profile[] {
  return db
    .prepare(
      `SELECT p.* FROM profiles p
       WHERE p.id IN (${FRIEND_IDS.replaceAll(":id", ":a")})
         AND p.id IN (${FRIEND_IDS.replaceAll(":id", ":b")})
       ORDER BY p.handle`,
    )
    .all({ a: aId, b: bId }) as unknown as Profile[];
}

export interface Suggestion {
  profile: Profile;
  mutualCount: number;
}

/** Friends of friends, ranked by how many friends they share with you. */
export function friendSuggestions(db: DB, humanId: string, limit = 10): Suggestion[] {
  const rows = db
    .prepare(
      `WITH mine AS (${FRIEND_IDS}),
       fof AS (
         SELECT CASE WHEN f.requester_id = m.id THEN f.addressee_id ELSE f.requester_id END AS id
         FROM friendships f JOIN mine m
           ON f.status = 'accepted' AND (f.requester_id = m.id OR f.addressee_id = m.id)
       )
       SELECT fof.id, COUNT(*) AS n FROM fof
       WHERE fof.id <> :id
         AND fof.id NOT IN (SELECT id FROM mine)
         AND NOT EXISTS (
           SELECT 1 FROM friendships f
           WHERE (f.requester_id = :id AND f.addressee_id = fof.id) OR (f.requester_id = fof.id AND f.addressee_id = :id)
         )
         AND NOT EXISTS (
           SELECT 1 FROM blocks b
           WHERE (b.blocker_id = :id AND b.blocked_id = fof.id) OR (b.blocker_id = fof.id AND b.blocked_id = :id)
         )
       GROUP BY fof.id
       ORDER BY n DESC
       LIMIT :limit`,
    )
    .all({ id: humanId, limit }) as { id: string; n: number }[];
  return rows
    .map((r) => ({ profile: getProfile(db, r.id), mutualCount: Number(r.n) }))
    .sort((a, b) => b.mutualCount - a.mutualCount || a.profile.handle.localeCompare(b.profile.handle));
}

export type PetFriendReason = "guardians_are_friends" | "housemates" | "playdate";

export interface PetFriend {
  pet: Profile;
  reasons: PetFriendReason[];
}

/**
 * Derived pet friendships. Nothing is stored: when the humans' friendship ends,
 * the pets' friendship ends with it.
 */
export function petFriendsOf(db: DB, petId: string): PetFriend[] {
  const pet = getProfile(db, petId);
  if (pet.kind !== "pet") throw new DomainError("invalid", "not a pet profile");
  const rows = db
    .prepare(
      `WITH my_guardians AS (SELECT human_id FROM guardianships WHERE pet_id = :pet),
       friend_humans AS (
         SELECT CASE WHEN f.requester_id = g.human_id THEN f.addressee_id ELSE f.requester_id END AS human_id
         FROM friendships f JOIN my_guardians g
           ON f.status = 'accepted' AND (f.requester_id = g.human_id OR f.addressee_id = g.human_id)
       ),
       candidates AS (
         SELECT g.pet_id, 'guardians_are_friends' AS reason
         FROM guardianships g JOIN friend_humans fh ON fh.human_id = g.human_id
         UNION
         SELECT g.pet_id, 'housemates' AS reason
         FROM guardianships g JOIN my_guardians mg ON mg.human_id = g.human_id
         UNION
         SELECT CASE WHEN p.from_pet_id = :pet THEN p.to_pet_id ELSE p.from_pet_id END, 'playdate' AS reason
         FROM playdates p
         WHERE p.status = 'accepted' AND (p.from_pet_id = :pet OR p.to_pet_id = :pet)
       )
       SELECT c.pet_id, group_concat(DISTINCT c.reason) AS reasons
       FROM candidates c
       WHERE c.pet_id <> :pet
         AND NOT EXISTS (
           SELECT 1 FROM guardianships og JOIN my_guardians mg
           JOIN blocks b ON (b.blocker_id = og.human_id AND b.blocked_id = mg.human_id)
                         OR (b.blocker_id = mg.human_id AND b.blocked_id = og.human_id)
           WHERE og.pet_id = c.pet_id
         )
       GROUP BY c.pet_id`,
    )
    .all({ pet: petId }) as { pet_id: string; reasons: string }[];
  return rows
    .map((r) => ({
      pet: getProfile(db, r.pet_id),
      reasons: r.reasons.split(",").sort() as PetFriendReason[],
    }))
    .sort((a, b) => a.pet.handle.localeCompare(b.pet.handle));
}
