import { type DB } from "../db.ts";
import { DomainError } from "../errors.ts";
import { getPost, type Post } from "./posts.ts";

/**
 * Who sees a post:
 * - public: everyone (also signed-out visitors), except people blocked by the author.
 * - friends: the author, guardians of the tagged pets, and the author's friends.
 * - private: the author and guardians of the tagged pets.
 */
export const VISIBLE_SQL = `(
  p.author_id = :viewer
  OR EXISTS (SELECT 1 FROM post_pets pp JOIN guardianships g ON g.pet_id = pp.pet_id
             WHERE pp.post_id = p.id AND g.human_id = :viewer)
  OR (
    NOT EXISTS (SELECT 1 FROM blocks b WHERE (b.blocker_id = p.author_id AND b.blocked_id = :viewer)
                                          OR (b.blocker_id = :viewer AND b.blocked_id = p.author_id))
    AND (
      p.visibility = 'public'
      OR (p.visibility = 'friends' AND EXISTS (
        SELECT 1 FROM friendships f WHERE f.status = 'accepted'
          AND ((f.requester_id = p.author_id AND f.addressee_id = :viewer)
            OR (f.requester_id = :viewer AND f.addressee_id = p.author_id))))
    )
  )
)`;

export function canView(db: DB, viewerId: string | null, postId: string): boolean {
  return !!db
    .prepare(`SELECT 1 FROM posts p WHERE p.id = :post AND ${VISIBLE_SQL}`)
    .get({ post: postId, viewer: viewerId ?? "" });
}

/** Reads a post as `viewerId`. A hidden post looks the same as a missing one. */
export function readPost(db: DB, viewerId: string | null, postId: string): Post {
  if (!canView(db, viewerId, postId)) throw new DomainError("not_found", "post not found");
  return getPost(db, postId);
}
