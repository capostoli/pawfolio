import { randomUUID } from "node:crypto";
import { type DB, transaction } from "../db.ts";
import { DomainError } from "../errors.ts";
import { nowIso } from "../clock.ts";
import * as v from "../validate.ts";
import { parseBirthday } from "./age.ts";
import { normalizeSpecies } from "../species.ts";

export interface Profile {
  id: string;
  kind: "human" | "pet";
  handle: string;
  display_name: string;
  bio: string;
  account_id: string | null;
  species: string | null;
  breed: string | null;
  birthday: string | null;
  remembered_at: string | null;
  created_at: string;
}

function checkHandle(db: DB, raw: unknown): string {
  const handle = v.handle(raw);
  if (db.prepare("SELECT 1 FROM profiles WHERE handle = ?").get(handle)) {
    throw new DomainError("conflict", `handle @${handle} is taken`);
  }
  const held = db.prepare("SELECT changed_at FROM handle_history WHERE old_handle = ?").get(handle) as
    | { changed_at: string }
    | undefined;
  if (held && (Date.parse(nowIso()) - Date.parse(held.changed_at)) / 86_400_000 < HANDLE_HOLD_DAYS) {
    throw new DomainError("conflict", `handle @${handle} is taken`);
  }
  if (held) db.prepare("DELETE FROM handle_history WHERE old_handle = ?").run(handle);
  return handle;
}

export interface SignUpInput {
  email: string;
  handle: string;
  displayName: string;
}

/** Creates an account and its single human profile. */
export function signUp(db: DB, input: SignUpInput): Profile {
  return transaction(db, () => {
    const handle = checkHandle(db, input.handle);
    const email = v.email(input.email);
    const displayName = v.text("display name", input.displayName, { min: 1, max: 60 });
    if (db.prepare("SELECT 1 FROM accounts WHERE email = ?").get(email)) {
      throw new DomainError("conflict", "email is already registered");
    }
    const accountId = randomUUID();
    db.prepare("INSERT INTO accounts (id, email, created_at) VALUES (?, ?, ?)").run(accountId, email, nowIso());
    const id = randomUUID();
    db.prepare(
      `INSERT INTO profiles (id, kind, handle, display_name, account_id, created_at)
       VALUES (?, 'human', ?, ?, ?, ?)`,
    ).run(id, handle, displayName, accountId, nowIso());
    return getProfile(db, id);
  });
}

export interface AddPetInput {
  handle: string;
  displayName: string;
  species: string;
  breed?: string;
}

/** Creates a pet profile with `guardianId` as its owner. */
export function addPet(db: DB, guardianId: string, input: AddPetInput): Profile {
  return transaction(db, () => {
    const guardian = getProfile(db, guardianId);
    if (guardian.kind !== "human") throw new DomainError("invalid", "only humans can own pets");
    const handle = checkHandle(db, input.handle);
    const displayName = v.text("display name", input.displayName, { min: 1, max: 60 });
    const species = normalizeSpecies(v.text("species", input.species, { min: 1, max: 40 }));
    const breed = v.optionalText("breed", input.breed, 60);
    const id = randomUUID();
    db.prepare(
      `INSERT INTO profiles (id, kind, handle, display_name, species, breed, created_at)
       VALUES (?, 'pet', ?, ?, ?, ?, ?)`,
    ).run(id, handle, displayName, species, breed, nowIso());
    db.prepare(
      "INSERT INTO guardianships (pet_id, human_id, role, created_at) VALUES (?, ?, 'owner', ?)",
    ).run(id, guardianId, nowIso());
    return getProfile(db, id);
  });
}

export function getProfile(db: DB, id: string): Profile {
  const row = db.prepare("SELECT * FROM profiles WHERE id = ?").get(id) as Profile | undefined;
  if (!row) throw new DomainError("not_found", "profile not found");
  return row;
}

/** Finds a profile by its handle, or by a handle it used before (old links keep working). */
export function getProfileByHandle(db: DB, handle: string): Profile {
  const row = db.prepare("SELECT * FROM profiles WHERE handle = ?").get(handle) as Profile | undefined;
  if (row) return row;
  const old = db.prepare("SELECT profile_id FROM handle_history WHERE old_handle = ?").get(handle) as
    | { profile_id: string }
    | undefined;
  if (!old) throw new DomainError("not_found", `@${handle} not found`);
  return getProfile(db, old.profile_id);
}

/** Old handles stay reserved for their profile for this long, then anyone may take them. */
export const HANDLE_HOLD_DAYS = 30;

export function renameHandle(db: DB, actorId: string, profileId: string, newHandle: string): Profile {
  return transaction(db, () => {
    const profile = getProfile(db, profileId);
    if (!canEditProfile(db, actorId, profileId)) throw new DomainError("forbidden", "you cannot edit this profile");
    const handle = v.handle(newHandle);
    if (handle.toLowerCase() === profile.handle.toLowerCase()) {
      db.prepare("UPDATE profiles SET handle = ? WHERE id = ?").run(handle, profileId);
      return getProfile(db, profileId);
    }
    if (db.prepare("SELECT 1 FROM profiles WHERE handle = ?").get(handle)) {
      throw new DomainError("conflict", `handle @${handle} is taken`);
    }
    const held = db.prepare("SELECT profile_id, changed_at FROM handle_history WHERE old_handle = ?").get(handle) as
      | { profile_id: string; changed_at: string }
      | undefined;
    if (held && held.profile_id !== profileId) {
      const ageDays = (Date.parse(nowIso()) - Date.parse(held.changed_at)) / 86_400_000;
      if (ageDays < HANDLE_HOLD_DAYS) throw new DomainError("conflict", `handle @${handle} is taken`);
    }
    db.prepare("DELETE FROM handle_history WHERE old_handle = ?").run(handle);
    db.prepare(
      `INSERT INTO handle_history (old_handle, profile_id, changed_at) VALUES (?, ?, ?)
       ON CONFLICT (old_handle) DO UPDATE SET profile_id = excluded.profile_id, changed_at = excluded.changed_at`,
    ).run(profile.handle, profileId, nowIso());
    db.prepare("UPDATE profiles SET handle = ? WHERE id = ?").run(handle, profileId);
    return getProfile(db, profileId);
  });
}

export function petsOf(db: DB, humanId: string): Profile[] {
  return db
    .prepare(
      `SELECT p.* FROM profiles p JOIN guardianships g ON g.pet_id = p.id
       WHERE g.human_id = ? ORDER BY p.created_at, p.handle`,
    )
    .all(humanId) as unknown as Profile[];
}

export function guardiansOf(db: DB, petId: string): Profile[] {
  return db
    .prepare(
      `SELECT p.* FROM profiles p JOIN guardianships g ON g.human_id = p.id
       WHERE g.pet_id = ? ORDER BY g.role DESC, p.handle`,
    )
    .all(petId) as unknown as Profile[];
}

/** A human edits their own profile; any guardian edits a pet's profile. */
export function canEditProfile(db: DB, actorId: string, profileId: string): boolean {
  if (actorId === profileId) return true;
  return !!db.prepare("SELECT 1 FROM guardianships WHERE pet_id = ? AND human_id = ?").get(profileId, actorId);
}

export interface ProfilePatch {
  displayName?: string;
  bio?: string;
  breed?: string | null;
  birthday?: string | null;
}

export function updateProfile(db: DB, actorId: string, profileId: string, patch: ProfilePatch): Profile {
  const profile = getProfile(db, profileId);
  if (!canEditProfile(db, actorId, profileId)) throw new DomainError("forbidden", "you cannot edit this profile");
  const next = {
    display_name: patch.displayName === undefined ? profile.display_name : v.text("display name", patch.displayName, { min: 1, max: 60 }),
    bio: patch.bio === undefined ? profile.bio : v.text("bio", patch.bio, { max: 300 }),
    breed: profile.breed,
    birthday: profile.birthday,
  };
  if (profile.kind === "pet") {
    if (patch.breed !== undefined) next.breed = v.optionalText("breed", patch.breed, 60);
    if (patch.birthday !== undefined) next.birthday = patch.birthday === null ? null : parseBirthday(patch.birthday);
  } else if (patch.breed !== undefined || patch.birthday !== undefined) {
    throw new DomainError("invalid", "breed and birthday are for pet profiles");
  }
  db.prepare("UPDATE profiles SET display_name = ?, bio = ?, breed = ?, birthday = ? WHERE id = ?").run(
    next.display_name,
    next.bio,
    next.breed,
    next.birthday,
    profileId,
  );
  return getProfile(db, profileId);
}