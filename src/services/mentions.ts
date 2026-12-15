import { type DB } from "../db.ts";
import { mentions } from "../text.ts";
import { inboxOwners, notify } from "./notifications.ts";
import { canView } from "./visibility.ts";

/**
 * Notifies the people behind every @handle in `text`. Mentioning @buck reaches
 * Buck's guardians. Only people who can see the post are told, so a mention
 * never leaks a private post.
 */
export function notifyMentions(db: DB, text: string, postId: string, asProfileId: string, actedBy: string): void {
  const find = db.prepare("SELECT id FROM profiles WHERE handle = ?");
  for (const handle of mentions(text)) {
    const row = find.get(handle) as { id: string } | undefined;
    if (!row) continue;
    const owners = inboxOwners(db, row.id).filter((h) => canView(db, h, postId));
    notify(db, owners, "mention", asProfileId, postId, actedBy);
  }
}
