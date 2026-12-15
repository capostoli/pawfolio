import { type DB } from "../db.ts";
import { getProfile } from "./profiles.ts";

/**
 * Human-readable reasons why two pets are friends, for the UI:
 * "@dave and @chris are friends", "@buck and @daisy live with @dave", "@buck and @rex had a playdate".
 */
export function explainPetFriendship(db: DB, petAId: string, petBId: string): string[] {
  const a = getProfile(db, petAId);
  const b = getProfile(db, petBId);
  const lines: string[] = [];

  const friendPairs = db
    .prepare(
      `SELECT ha.handle AS ah, hb.handle AS bh
       FROM guardianships ga
       JOIN guardianships gb ON gb.pet_id = :b
       JOIN friendships f ON f.status = 'accepted'
         AND ((f.requester_id = ga.human_id AND f.addressee_id = gb.human_id)
           OR (f.requester_id = gb.human_id AND f.addressee_id = ga.human_id))
       JOIN profiles ha ON ha.id = ga.human_id
       JOIN profiles hb ON hb.id = gb.human_id
       WHERE ga.pet_id = :a
       ORDER BY ha.handle, hb.handle`,
    )
    .all({ a: petAId, b: petBId }) as { ah: string; bh: string }[];
  for (const p of friendPairs) lines.push(`@${p.ah} and @${p.bh} are friends`);

  const shared = db
    .prepare(
      `SELECT h.handle FROM guardianships ga
       JOIN guardianships gb ON gb.human_id = ga.human_id AND gb.pet_id = :b
       JOIN profiles h ON h.id = ga.human_id
       WHERE ga.pet_id = :a ORDER BY h.handle`,
    )
    .all({ a: petAId, b: petBId }) as { handle: string }[];
  for (const s of shared) lines.push(`@${a.handle} and @${b.handle} live with @${s.handle}`);

  const playdate = db
    .prepare(
      `SELECT 1 FROM playdates WHERE status = 'accepted'
       AND ((from_pet_id = ? AND to_pet_id = ?) OR (from_pet_id = ? AND to_pet_id = ?))`,
    )
    .get(petAId, petBId, petBId, petAId);
  if (playdate) lines.push(`@${a.handle} and @${b.handle} had a playdate`);

  return lines;
}
