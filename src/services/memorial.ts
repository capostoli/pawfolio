import { type DB } from "../db.ts";
import { DomainError } from "../errors.ts";
import { nowIso } from "../clock.ts";
import { getProfile, type Profile } from "./profiles.ts";
import { roleOf } from "./guardians.ts";

/**
 * When a pet dies, the owner can turn the profile into a memorial. The profile,
 * its posts and its friendships stay. New tags and birthday reminders stop.
 */
export function rememberPet(db: DB, ownerId: string, petId: string): Profile {
  const pet = getProfile(db, petId);
  if (pet.kind !== "pet") throw new DomainError("invalid", "only pet profiles become memorials");
  if (roleOf(db, petId, ownerId) !== "owner") throw new DomainError("forbidden", "only the owner can do this");
  if (pet.remembered_at) throw new DomainError("conflict", "already a memorial");
  db.prepare("UPDATE profiles SET remembered_at = ? WHERE id = ?").run(nowIso(), petId);
  return getProfile(db, petId);
}

/** Undo for a mistake. */
export function unrememberPet(db: DB, ownerId: string, petId: string): Profile {
  if (roleOf(db, petId, ownerId) !== "owner") throw new DomainError("forbidden", "only the owner can do this");
  db.prepare("UPDATE profiles SET remembered_at = NULL WHERE id = ?").run(petId);
  return getProfile(db, petId);
}

export function isRemembered(p: Profile): boolean {
  return p.remembered_at !== null;
}
