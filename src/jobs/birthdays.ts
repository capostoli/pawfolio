import { type DB } from "../db.ts";
import { now } from "../clock.ts";
import { isBirthday } from "../services/age.ts";
import { petFriendsOf } from "../services/friends.ts";
import { inboxOwners, notify } from "../services/notifications.ts";

/**
 * Daily job. For each pet with a birthday today (and not a memorial), tells
 * its guardians and the guardians of its pet friends. Safe to run twice a day:
 * a pet gets at most one birthday notification per recipient per day.
 */
export function runBirthdayJob(db: DB, on: Date = now()): number {
  const day = on.toISOString().slice(0, 10);
  const pets = db
    .prepare("SELECT id, birthday FROM profiles WHERE kind = 'pet' AND birthday IS NOT NULL AND remembered_at IS NULL")
    .all() as { id: string; birthday: string }[];
  const already = db.prepare(
    "SELECT 1 FROM notifications WHERE recipient_id = ? AND type = 'birthday' AND actor_id = ? AND substr(created_at, 1, 10) = ?",
  );
  let sent = 0;
  for (const pet of pets) {
    if (!isBirthday(pet.birthday, on)) continue;
    const recipients = new Set(inboxOwners(db, pet.id));
    for (const f of petFriendsOf(db, pet.id)) for (const h of inboxOwners(db, f.pet.id)) recipients.add(h);
    const fresh = [...recipients].filter((r) => !already.get(r, pet.id, day));
    notify(db, fresh, "birthday", pet.id, pet.id, null);
    sent += fresh.length;
  }
  return sent;
}
