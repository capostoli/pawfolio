import { randomUUID } from "node:crypto";
import { type DB } from "../db.ts";
import { DomainError } from "../errors.ts";
import { nowIso } from "../clock.ts";
import * as v from "../validate.ts";
import { getProfile, type Profile } from "./profiles.ts";
import { checkActingAs } from "./likes.ts";
import { canView } from "./visibility.ts";
import { notify, postAudienceOwners } from "./notifications.ts";
import { notifyMentions } from "./mentions.ts";

export interface Comment {
  id: string;
  post_id: string;
  profile: Profile;
  body: string;
  created_at: string;
}

interface CommentRow {
  id: string;
  post_id: string;
  profile_id: string;
  acted_by: string;
  body: string;
  created_at: string;
}

export function addComment(db: DB, actorId: string, postId: string, body: string, asProfileId: string = actorId): Comment {
  checkActingAs(db, actorId, asProfileId);
  if (!canView(db, actorId, postId)) throw new DomainError("not_found", "post not found");
  const text = v.text("comment", body, { min: 1, max: 1000 });
  const id = randomUUID();
  db.prepare(
    "INSERT INTO comments (id, post_id, profile_id, acted_by, body, created_at) VALUES (?, ?, ?, ?, ?, ?)",
  ).run(id, postId, asProfileId, actorId, text, nowIso());
  notify(db, postAudienceOwners(db, postId), "comment", asProfileId, postId, actorId);
  notifyMentions(db, text, postId, asProfileId, actorId);
  return getComment(db, id);
}

export function getComment(db: DB, id: string): Comment {
  const r = db.prepare("SELECT * FROM comments WHERE id = ?").get(id) as CommentRow | undefined;
  if (!r) throw new DomainError("not_found", "comment not found");
  return { id: r.id, post_id: r.post_id, profile: getProfile(db, r.profile_id), body: r.body, created_at: r.created_at };
}

export function commentsOf(db: DB, viewerId: string | null, postId: string): Comment[] {
  if (!canView(db, viewerId, postId)) throw new DomainError("not_found", "post not found");
  const rows = db
    .prepare("SELECT id FROM comments WHERE post_id = ? ORDER BY created_at, id")
    .all(postId) as { id: string }[];
  return rows.map((r) => getComment(db, r.id));
}

/** The human who wrote it, a guardian of the pet that "wrote" it, or the post's author can delete. */
export function deleteComment(db: DB, actorId: string, commentId: string): void {
  const r = db
    .prepare("SELECT c.*, p.author_id FROM comments c JOIN posts p ON p.id = c.post_id WHERE c.id = ?")
    .get(commentId) as (CommentRow & { author_id: string }) | undefined;
  if (!r) throw new DomainError("not_found", "comment not found");
  const asGuardian = !!db
    .prepare("SELECT 1 FROM guardianships WHERE pet_id = ? AND human_id = ?")
    .get(r.profile_id, actorId);
  if (r.acted_by !== actorId && r.profile_id !== actorId && r.author_id !== actorId && !asGuardian) {
    throw new DomainError("forbidden", "you cannot delete this comment");
  }
  db.prepare("DELETE FROM comments WHERE id = ?").run(commentId);
}
