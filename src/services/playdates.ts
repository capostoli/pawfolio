import { type DB } from "../db.ts";
import { DomainError } from "../errors.ts";
import { nowIso } from "../clock.ts";
import { getProfile, type Profile } from "./profiles.ts";
import { requireGuardian } from "./guardians.ts";
import { inboxOwners, notify } from "./notifications.ts";

/**
 * A playdate link is an explicit pet friendship, for pets whose humans are not
 * friends (two dogs that meet at the park). A guardian of one pet asks; a
 * guardian of the other pet accepts.
 */
export function requestPlaydate(db: DB, humanId: string, fromPetId: string, toPetId: string): "pending" | "accepted" {
  requireGuardian(db, fromPetId, humanId);
  if (getProfile(db, toPetId).kind !== "pet") throw new DomainError("invalid", "playdates are between pets");
  if (fromPetId === toPetId) throw new DomainError("invalid", "a pet cannot have a playdate with itself");
  const existing = db
    .prepare(
      `SELECT from_pet_id, status FROM playdates
       WHERE (from_pet_id = ? AND to_pet_id = ?) OR (from_pet_id = ? AND to_pet_id = ?)`,
    )
    .get(fromPetId, toPetId, toPetId, fromPetId) as { from_pet_id: string; status: string } | undefined;
  if (existing) {
    if (existing.status === "accepted") throw new DomainError("conflict", "already linked");
    if (existing.from_pet_id === fromPetId) throw new DomainError("conflict", "playdate already requested");
    acceptPlaydate(db, humanId, fromPetId, toPetId);
    return "accepted";
  }
  db.prepare(
    `INSERT INTO playdates (from_pet_id, to_pet_id, requested_by, status, created_at)
     VALUES (?, ?, ?, 'pending', ?)`,
  ).run(fromPetId, toPetId, humanId, nowIso());
  notify(db, inboxOwners(db, toPetId), "playdate_request", fromPetId, toPetId, humanId);
  return "pending";
}

/** A guardian of `myPetId` accepts the request that `otherPetId` sent. */
export function acceptPlaydate(db: DB, humanId: string, myPetId: string, otherPetId: string): void {
  requireGuardian(db, myPetId, humanId);
  const res = db
    .prepare(
      "UPDATE playdates SET status = 'accepted' WHERE from_pet_id = ? AND to_pet_id = ? AND status = 'pending'",
    )
    .run(otherPetId, myPetId);
  if (res.changes === 0) throw new DomainError("not_found", "no pending playdate request");
  notify(db, inboxOwners(db, otherPetId), "pet_friend", myPetId, otherPetId, humanId);
}

/** A guardian of either pet ends the link. */
export function endPlaydate(db: DB, humanId: string, myPetId: string, otherPetId: string): void {
  requireGuardian(db, myPetId, humanId);
  const res = db
    .prepare(
      `DELETE FROM playdates
       WHERE (from_pet_id = ? AND to_pet_id = ?) OR (from_pet_id = ? AND to_pet_id = ?)`,
    )
    .run(myPetId, otherPetId, otherPetId, myPetId);
  if (res.changes === 0) throw new DomainError("not_found", "no playdate link");
}

export interface PlaydateRequest {
  from: Profile;
  to: Profile;
}

/** Pending playdate requests sent to any pet `humanId` guards. */
export function incomingPlaydates(db: DB, humanId: string): PlaydateRequest[] {
  const rows = db
    .prepare(
      `SELECT p.from_pet_id, p.to_pet_id FROM playdates p JOIN guardianships g ON g.pet_id = p.to_pet_id
       WHERE g.human_id = ? AND p.status = 'pending' ORDER BY p.created_at DESC`,
    )
    .all(humanId) as { from_pet_id: string; to_pet_id: string }[];
  return rows.map((r) => ({ from: getProfile(db, r.from_pet_id), to: getProfile(db, r.to_pet_id) }));
}
