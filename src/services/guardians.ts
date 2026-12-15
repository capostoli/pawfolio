import { type DB, transaction } from "../db.ts";
import { DomainError } from "../errors.ts";
import { nowIso } from "../clock.ts";
import { getProfile } from "./profiles.ts";

export type GuardianRole = "owner" | "co_guardian";

export function roleOf(db: DB, petId: string, humanId: string): GuardianRole | null {
  const row = db
    .prepare("SELECT role FROM guardianships WHERE pet_id = ? AND human_id = ?")
    .get(petId, humanId) as { role: GuardianRole } | undefined;
  return row?.role ?? null;
}

export function requireGuardian(db: DB, petId: string, humanId: string): GuardianRole {
  const role = roleOf(db, petId, humanId);
  if (!role) throw new DomainError("forbidden", "you are not a guardian of this pet");
  return role;
}

function requireOwner(db: DB, petId: string, humanId: string): void {
  if (roleOf(db, petId, humanId) !== "owner") {
    throw new DomainError("forbidden", "only the pet's owner can do this");
  }
}

/** The owner adds another human (a partner, a roommate) who can post for the pet. */
export function addCoGuardian(db: DB, ownerId: string, petId: string, humanId: string): void {
  requireOwner(db, petId, ownerId);
  if (getProfile(db, humanId).kind !== "human") throw new DomainError("invalid", "guardians must be humans");
  if (roleOf(db, petId, humanId)) throw new DomainError("conflict", "already a guardian");
  db.prepare("INSERT INTO guardianships (pet_id, human_id, role, created_at) VALUES (?, ?, 'co_guardian', ?)").run(
    petId,
    humanId,
    nowIso(),
  );
}

/** The owner removes a co-guardian, or a co-guardian steps down. */
export function removeCoGuardian(db: DB, actorId: string, petId: string, humanId: string): void {
  if (actorId !== humanId) requireOwner(db, petId, actorId);
  const role = roleOf(db, petId, humanId);
  if (!role) throw new DomainError("not_found", "not a guardian");
  if (role === "owner") throw new DomainError("invalid", "transfer ownership before the owner steps down");
  db.prepare("DELETE FROM guardianships WHERE pet_id = ? AND human_id = ?").run(petId, humanId);
}

/** The owner hands the pet to another human. The old owner stays as a co-guardian. */
export function transferOwnership(db: DB, ownerId: string, petId: string, newOwnerId: string): void {
  transaction(db, () => {
    requireOwner(db, petId, ownerId);
    if (ownerId === newOwnerId) throw new DomainError("invalid", "already the owner");
    if (getProfile(db, newOwnerId).kind !== "human") throw new DomainError("invalid", "owners must be humans");
    db.prepare("UPDATE guardianships SET role = 'co_guardian' WHERE pet_id = ? AND human_id = ?").run(petId, ownerId);
    db.prepare(
      `INSERT INTO guardianships (pet_id, human_id, role, created_at) VALUES (?, ?, 'owner', ?)
       ON CONFLICT (pet_id, human_id) DO UPDATE SET role = 'owner'`,
    ).run(petId, newOwnerId, nowIso());
  });
}
