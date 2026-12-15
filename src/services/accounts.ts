import { type DB, transaction } from "../db.ts";
import { DomainError } from "../errors.ts";

/**
 * Deletes an account and everything that only it owns:
 * - the human profile, its posts, likes, comments, friendships, follows, blocks;
 * - pets with no other guardian.
 * A pet with another guardian stays. If the leaving human was its owner, the
 * longest-standing co-guardian becomes the owner.
 */
export function deleteAccount(db: DB, accountId: string): void {
  transaction(db, () => {
    const human = db.prepare("SELECT id FROM profiles WHERE account_id = ? AND kind = 'human'").get(accountId) as
      | { id: string }
      | undefined;
    if (!human) throw new DomainError("not_found", "account not found");
    const pets = db.prepare("SELECT pet_id, role FROM guardianships WHERE human_id = ?").all(human.id) as {
      pet_id: string;
      role: string;
    }[];
    for (const { pet_id, role } of pets) {
      const heir = db
        .prepare("SELECT human_id FROM guardianships WHERE pet_id = ? AND human_id <> ? ORDER BY created_at, human_id LIMIT 1")
        .get(pet_id, human.id) as { human_id: string } | undefined;
      if (!heir) {
        db.prepare("DELETE FROM profiles WHERE id = ?").run(pet_id);
      } else if (role === "owner") {
        db.prepare("UPDATE guardianships SET role = 'owner' WHERE pet_id = ? AND human_id = ?").run(pet_id, heir.human_id);
      }
    }
    // Rows that point at the profile through acted_by (likes/comments made for a pet) go too.
    db.prepare("DELETE FROM accounts WHERE id = ?").run(accountId);
  });
}
