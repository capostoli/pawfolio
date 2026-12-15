import { type DB } from "../db.ts";
import { clampLimit, decodeCursor, encodeCursor, type Page } from "../pagination.ts";
import { getPost, type Post } from "./posts.ts";
import { VISIBLE_SQL } from "./visibility.ts";

export interface PageOpts {
  cursor?: string | null;
  limit?: number;
}

function run(db: DB, viewerId: string | null, where: string, params: Record<string, string>, opts: PageOpts): Page<Post> {
  const limit = clampLimit(opts.limit);
  const cursor = decodeCursor(opts.cursor);
  const rows = db
    .prepare(
      `SELECT p.id, p.created_at FROM posts p
       WHERE ${where} AND ${VISIBLE_SQL}
         AND NOT EXISTS (SELECT 1 FROM reports rp WHERE rp.post_id = p.id AND rp.reporter_id = :viewer)
         AND (:c_at IS NULL OR p.created_at < :c_at OR (p.created_at = :c_at AND p.id < :c_id))
       ORDER BY p.created_at DESC, p.id DESC
       LIMIT :lim`,
    )
    .all({ ...params, viewer: viewerId ?? "", c_at: cursor?.createdAt ?? null, c_id: cursor?.id ?? "", lim: limit + 1 }) as {
    id: string;
    created_at: string;
  }[];
  const more = rows.length > limit;
  const page = rows.slice(0, limit);
  const last = page[page.length - 1];
  return {
    items: page.map((r) => getPost(db, r.id)),
    next: more && last ? encodeCursor({ createdAt: last.created_at, id: last.id }) : null,
  };
}

/**
 * Home feed: my posts, my friends' posts, posts by or about profiles I follow,
 * and posts about my pets' playdate friends (the pets my pets know on their own).
 */
export function homeFeed(db: DB, viewerId: string, opts: PageOpts = {}): Page<Post> {
  return run(
    db,
    viewerId,
    `(
      p.author_id = :me
      OR p.author_id IN (
        SELECT CASE WHEN requester_id = :me THEN addressee_id ELSE requester_id END
        FROM friendships WHERE status = 'accepted' AND (requester_id = :me OR addressee_id = :me))
      OR p.author_id IN (SELECT followee_id FROM follows WHERE follower_id = :me)
      OR EXISTS (SELECT 1 FROM post_pets pp JOIN follows f ON f.followee_id = pp.pet_id
                 WHERE pp.post_id = p.id AND f.follower_id = :me)
      OR EXISTS (SELECT 1 FROM post_pets pp
                 JOIN playdates pd ON pd.status = 'accepted' AND (pd.from_pet_id = pp.pet_id OR pd.to_pet_id = pp.pet_id)
                 JOIN guardianships g ON g.human_id = :me
                   AND g.pet_id = CASE WHEN pd.from_pet_id = pp.pet_id THEN pd.to_pet_id ELSE pd.from_pet_id END
                 WHERE pp.post_id = p.id)
    )`,
    { me: viewerId },
    opts,
  );
}

/** Every visible post a pet is tagged in. */
export function petFeed(db: DB, viewerId: string | null, petId: string, opts: PageOpts = {}): Page<Post> {
  return run(db, viewerId, "EXISTS (SELECT 1 FROM post_pets pp WHERE pp.post_id = p.id AND pp.pet_id = :pet)", { pet: petId }, opts);
}

/** Visible posts written by a human. */
export function authorFeed(db: DB, viewerId: string | null, authorId: string, opts: PageOpts = {}): Page<Post> {
  return run(db, viewerId, "p.author_id = :author", { author: authorId }, opts);
}

/** Visible posts with a hashtag, newest first. */
export function hashtagFeed(db: DB, viewerId: string | null, tag: string, opts: PageOpts = {}): Page<Post> {
  const t = tag.replace(/^#/, "").toLowerCase();
  return run(db, viewerId, "EXISTS (SELECT 1 FROM post_hashtags h WHERE h.post_id = p.id AND h.tag = :tag)", { tag: t }, opts);
}

/** Most used hashtags in visible public posts since `sinceIso`. */
export function trendingHashtags(db: DB, sinceIso: string, limit = 10): { tag: string; posts: number }[] {
  const rows = db
    .prepare(
      `SELECT h.tag, COUNT(*) AS n FROM post_hashtags h JOIN posts p ON p.id = h.post_id
       WHERE p.visibility = 'public' AND p.created_at >= ?
       GROUP BY h.tag ORDER BY n DESC, h.tag LIMIT ?`,
    )
    .all(sinceIso, limit) as { tag: string; n: number }[];
  return rows.map((r) => ({ tag: r.tag, posts: Number(r.n) }));
}