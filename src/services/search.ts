import { type DB } from "../db.ts";
import { type Profile } from "./profiles.ts";
import { normalizeSpecies } from "../species.ts";

export interface SearchOpts {
  kind?: "human" | "pet";
  species?: string;
  limit?: number;
}

function escapeLike(s: string): string {
  return s.replace(/[\\%_]/g, (c) => `\\${c}`);
}

/**
 * Finds profiles by handle or name. Handle-prefix matches rank first, then
 * name matches. Profiles of people who blocked the viewer (or whom the viewer
 * blocked) are left out.
 */
export function searchProfiles(db: DB, viewerId: string | null, query: string, opts: SearchOpts = {}): Profile[] {
  const q = query.trim().replace(/^@/, "");
  if (!q) return [];
  const limit = Math.max(1, Math.min(50, opts.limit ?? 20));
  const e = escapeLike(q);
  return db
    .prepare(
      `SELECT p.* FROM profiles p
       WHERE (p.handle LIKE :prefix ESCAPE '\\' OR p.display_name LIKE :anywhere ESCAPE '\\')
         AND (:kind IS NULL OR p.kind = :kind)
         AND (:species IS NULL OR p.species = :species)
         AND NOT EXISTS (
           SELECT 1 FROM blocks b
           WHERE (b.blocker_id = :viewer AND (b.blocked_id = p.id OR b.blocked_id IN (SELECT human_id FROM guardianships WHERE pet_id = p.id)))
              OR (b.blocked_id = :viewer AND (b.blocker_id = p.id OR b.blocker_id IN (SELECT human_id FROM guardianships WHERE pet_id = p.id)))
         )
       ORDER BY CASE WHEN p.handle = :exact THEN 0 WHEN p.handle LIKE :prefix ESCAPE '\\' THEN 1 ELSE 2 END,
                length(p.handle), p.handle
       LIMIT :limit`,
    )
    .all({
      prefix: `${e}%`,
      anywhere: `%${e}%`,
      exact: q,
      kind: opts.kind ?? null,
      species: opts.species ? normalizeSpecies(opts.species) : null,
      viewer: viewerId ?? "",
      limit,
    }) as unknown as Profile[];
}
