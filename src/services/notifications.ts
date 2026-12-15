import { randomUUID } from "node:crypto";
import { type DB } from "../db.ts";
import { nowIso } from "../clock.ts";
import { getProfile, type Profile } from "./profiles.ts";

export type NotificationType =
  | "friend_request"
  | "friend_accepted"
  | "pet_friend"
  | "like"
  | "comment"
  | "mention"
  | "playdate_request"
  | "birthday"
  | "instagram_reconnect"
  | "instagram_published";

export interface Notification {
  id: string;
  type: NotificationType;
  actor: Profile | null;
  subject_id: string | null;
  created_at: string;
  read_at: string | null;
}

/** Humans who get notifications for a profile: the human, or every guardian of a pet. */
export function inboxOwners(db: DB, profileId: string): string[] {
  const p = getProfile(db, profileId);
  if (p.kind === "human") return [p.id];
  return (db.prepare("SELECT human_id FROM guardianships WHERE pet_id = ? ORDER BY human_id").all(profileId) as { human_id: string }[]).map(
    (r) => r.human_id,
  );
}

/**
 * Sends one notification to each recipient. The human who acted never
 * notifies themself, and nobody gets a notification from someone they blocked.
 */
export function notify(
  db: DB,
  recipients: string[],
  type: NotificationType,
  actorId: string | null,
  subjectId: string | null,
  actedBy: string | null = actorId,
): void {
  const ins = db.prepare(
    "INSERT INTO notifications (id, recipient_id, type, actor_id, subject_id, created_at) VALUES (?, ?, ?, ?, ?, ?)",
  );
  const blocked = db.prepare(
    "SELECT 1 FROM blocks WHERE (blocker_id = ? AND blocked_id = ?) OR (blocker_id = ? AND blocked_id = ?)",
  );
  for (const r of new Set(recipients)) {
    if (actedBy && r === actedBy) continue;
    if (actedBy && blocked.get(r, actedBy, actedBy, r)) continue;
    ins.run(randomUUID(), r, type, actorId, subjectId, nowIso());
  }
}

export function inbox(db: DB, humanId: string, limit = 50): Notification[] {
  const rows = db
    .prepare("SELECT * FROM notifications WHERE recipient_id = ? ORDER BY created_at DESC, id DESC LIMIT ?")
    .all(humanId, limit) as {
    id: string;
    type: NotificationType;
    actor_id: string | null;
    subject_id: string | null;
    created_at: string;
    read_at: string | null;
  }[];
  return rows.map((r) => ({
    id: r.id,
    type: r.type,
    actor: r.actor_id ? getProfile(db, r.actor_id) : null,
    subject_id: r.subject_id,
    created_at: r.created_at,
    read_at: r.read_at,
  }));
}

export function unreadCount(db: DB, humanId: string): number {
  const r = db.prepare("SELECT COUNT(*) AS n FROM notifications WHERE recipient_id = ? AND read_at IS NULL").get(humanId) as { n: number };
  return Number(r.n);
}

export function markAllRead(db: DB, humanId: string): void {
  db.prepare("UPDATE notifications SET read_at = ? WHERE recipient_id = ? AND read_at IS NULL").run(nowIso(), humanId);
}

/** The author of a post and the guardians of every pet in it. */
export function postAudienceOwners(db: DB, postId: string): string[] {
  return (
    db
      .prepare(
        `SELECT author_id AS id FROM posts WHERE id = :p
         UNION SELECT g.human_id FROM post_pets pp JOIN guardianships g ON g.pet_id = pp.pet_id WHERE pp.post_id = :p`,
      )
      .all({ p: postId }) as { id: string }[]
  ).map((r) => r.id);
}