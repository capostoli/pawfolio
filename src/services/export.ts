import { type DB } from "../db.ts";
import { nowIso } from "../clock.ts";
import { getPost } from "./posts.ts";
import { friendsOf } from "./friends.ts";
import { followingOf } from "./follows.ts";
import { getProfile, petsOf } from "./profiles.ts";

/**
 * Everything Pawfolio holds about one person, as JSON: their profile, their
 * pets, their posts, their comments and likes (as themself or as a pet), and
 * their connections. Secrets (password hash, tokens) are never included.
 */
export function exportAccount(db: DB, humanId: string) {
  const me = getProfile(db, humanId);
  const email = (db.prepare("SELECT email FROM accounts WHERE id = ?").get(me.account_id) as { email: string }).email;
  const posts = (db.prepare("SELECT id FROM posts WHERE author_id = ? ORDER BY created_at").all(humanId) as { id: string }[]).map((r) => {
    const p = getPost(db, r.id);
    return { id: p.id, caption: p.caption, visibility: p.visibility, pets: p.pets.map((x) => x.handle), media: p.media, createdAt: p.created_at };
  });
  const comments = db
    .prepare(
      `SELECT c.post_id AS postId, pr.handle AS asHandle, c.body, c.created_at AS createdAt
       FROM comments c JOIN profiles pr ON pr.id = c.profile_id WHERE c.acted_by = ? ORDER BY c.created_at`,
    )
    .all(humanId);
  const likes = db
    .prepare(
      `SELECT l.post_id AS postId, pr.handle AS asHandle, l.created_at AS createdAt
       FROM likes l JOIN profiles pr ON pr.id = l.profile_id WHERE l.acted_by = ? ORDER BY l.created_at`,
    )
    .all(humanId);
  return {
    exportedAt: nowIso(),
    account: { email, createdAt: me.created_at },
    profile: { handle: me.handle, displayName: me.display_name, bio: me.bio },
    pets: petsOf(db, humanId).map((p) => ({ handle: p.handle, displayName: p.display_name, species: p.species, breed: p.breed, birthday: p.birthday, bio: p.bio })),
    friends: friendsOf(db, humanId).map((p) => p.handle),
    following: followingOf(db, humanId).map((p) => p.handle),
    posts,
    comments,
    likes,
  };
}
