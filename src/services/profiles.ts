import { randomUUID } from "node:crypto";
import { type DB, transaction } from "../db.ts";
import { DomainError } from "../errors.ts";

export interface Profile {
  id: string;
  kind: "human" | "pet";
  handle: string;
  display_name: string;
  bio: string;
  account_id: string | null;
  species: string | null;
  breed: string | null;
  created_at: string;
}

const HANDLE_RE = /^[a-z0-9_]{3,30}$/i;

function now(): string {
  return new Date().toISOString();
}

function checkHandle(db: DB, handle: string): void {
  if (!HANDLE_RE.test(handle)) {
    throw new DomainError("invalid", "handle must be 3-30 letters, digits or underscores");
  }
  if (db.prepare("SELECT 1 FROM profiles WHERE handle = ?").get(handle)) {
    throw new DomainError("conflict", `handle @${handle} is taken`);
  }
}

export interface SignUpInput {
  email: string;
  handle: string;
  displayName: string;
}

/** Creates an account and its single human profile. */
export function signUp(db: DB, input: SignUpInput): Profile {
  return transaction(db, () => {
    checkHandle(db, input.handle);
    if (db.prepare("SELECT 1 FROM accounts WHERE email = ?").get(input.email)) {
      throw new DomainError("conflict", "email is already registered");
    }
    const accountId = randomUUID();
    db.prepare("INSERT INTO accounts (id, email, created_at) VALUES (?, ?, ?)").run(accountId, input.email, now());
    const id = randomUUID();
    db.prepare(
      `INSERT INTO profiles (id, kind, handle, display_name, account_id, created_at)
       VALUES (?, 'human', ?, ?, ?, ?)`,
    ).run(id, input.handle, input.displayName, accountId, now());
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
    checkHandle(db, input.handle);
    if (!input.species.trim()) throw new DomainError("invalid", "species is required");
    const id = randomUUID();
    db.prepare(
      `INSERT INTO profiles (id, kind, handle, display_name, species, breed, created_at)
       VALUES (?, 'pet', ?, ?, ?, ?, ?)`,
    ).run(id, input.handle, input.displayName, input.species.trim().toLowerCase(), input.breed ?? null, now());
    db.prepare(
      "INSERT INTO guardianships (pet_id, human_id, role, created_at) VALUES (?, ?, 'owner', ?)",
    ).run(id, guardianId, now());
    return getProfile(db, id);
  });
}

export function getProfile(db: DB, id: string): Profile {
  const row = db.prepare("SELECT * FROM profiles WHERE id = ?").get(id) as Profile | undefined;
  if (!row) throw new DomainError("not_found", "profile not found");
  return row;
}

export function getProfileByHandle(db: DB, handle: string): Profile {
  const row = db.prepare("SELECT * FROM profiles WHERE handle = ?").get(handle) as Profile | undefined;
  if (!row) throw new DomainError("not_found", `@${handle} not found`);
  return row;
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
