import { randomUUID } from "node:crypto";
import { type DB } from "../db.ts";
import { nowIso } from "../clock.ts";
import * as v from "../validate.ts";
import { canView } from "./visibility.ts";
import { DomainError } from "../errors.ts";

export const REPORT_REASONS = ["spam", "harassment", "animal_harm", "not_a_pet", "other"] as const;
export type ReportReason = (typeof REPORT_REASONS)[number];

/**
 * A person reports a post. The post leaves the reporter's feeds at once, and
 * the report waits in a queue for a moderator. "animal_harm" is first in the
 * queue: on a pet network that is the report that cannot wait.
 */
export function reportPost(db: DB, reporterId: string, postId: string, reason: unknown, note: unknown = ""): void {
  if (!canView(db, reporterId, postId)) throw new DomainError("not_found", "post not found");
  const r = v.oneOf("reason", reason, REPORT_REASONS);
  const n = v.text("note", note ?? "", { max: 1000 });
  db.prepare(
    `INSERT INTO reports (id, reporter_id, post_id, reason, note, created_at) VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT (reporter_id, post_id) DO UPDATE SET reason = excluded.reason, note = excluded.note`,
  ).run(randomUUID(), reporterId, postId, r, n, nowIso());
}

export interface QueueItem {
  postId: string;
  reports: number;
  reasons: string[];
  firstAt: string;
}

/** Open reports grouped by post: animal harm first, then by number of reports, oldest first. */
export function moderationQueue(db: DB, limit = 50): QueueItem[] {
  const rows = db
    .prepare(
      `SELECT post_id, COUNT(*) AS n, group_concat(DISTINCT reason) AS reasons, MIN(created_at) AS first_at,
              MAX(reason = 'animal_harm') AS urgent
       FROM reports WHERE resolved_at IS NULL AND post_id IS NOT NULL
       GROUP BY post_id ORDER BY urgent DESC, n DESC, first_at LIMIT ?`,
    )
    .all(limit) as { post_id: string; n: number; reasons: string; first_at: string }[];
  return rows.map((r) => ({ postId: r.post_id, reports: Number(r.n), reasons: r.reasons.split(",").sort(), firstAt: r.first_at }));
}
