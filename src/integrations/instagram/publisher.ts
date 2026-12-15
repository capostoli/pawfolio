import { type DB } from "../../db.ts";
import { DomainError } from "../../errors.ts";
import { nowIso } from "../../clock.ts";
import type { SecretBox } from "../../secretbox.ts";
import { getPost } from "../../services/posts.ts";
import { roleOf } from "../../services/guardians.ts";
import { inboxOwners, notify } from "../../services/notifications.ts";
import type { InstagramClient } from "./client.ts";
import { tokenFor } from "./connect.ts";

/**
 * Meta's publishing guide states both 100 and 50 API posts per 24 hours. We use
 * the lower number until a real account confirms which one applies.
 */
export const DAILY_PUBLISH_LIMIT = 50;

export interface CrossPostOpts {
  /** Public origin of this server, e.g. https://pawfolio.example. Instagram fetches the file from here. */
  publicBaseUrl: string;
  /** Pet whose Instagram gets the post. Default: the first tagged pet with a linked account. */
  petId?: string;
  /** How often to check a video container, and how many times. */
  pollMs?: number;
  maxPolls?: number;
  sleep?: (ms: number) => Promise<void>;
}

/**
 * Publishes a Pawfolio post to the pet's own Instagram account. Only a guardian
 * of that pet who also wrote the post can do this, because it makes the photo
 * public on Instagram. The outcome is kept in cross_posts.
 */
export async function crossPost(db: DB, ig: InstagramClient, box: SecretBox, humanId: string, postId: string, opts: CrossPostOpts): Promise<string> {
  const post = getPost(db, postId);
  if (post.author.id !== humanId) throw new DomainError("forbidden", "only the author can share this post to Instagram");
  const linked = (db.prepare("SELECT profile_id FROM external_accounts WHERE provider = 'instagram'").all() as { profile_id: string }[]).map((r) => r.profile_id);
  const pet = opts.petId ? post.pets.find((p) => p.id === opts.petId) : post.pets.find((p) => linked.includes(p.id));
  if (!pet || !linked.includes(pet.id)) throw new DomainError("invalid", "none of the tagged pets has a linked Instagram account");
  if (!roleOf(db, pet.id, humanId)) throw new DomainError("forbidden", "you are not a guardian of this pet");
  if (post.media.length !== 1) throw new DomainError("invalid", "sharing to Instagram supports one photo or video per post for now");
  const done = db.prepare("SELECT status FROM cross_posts WHERE post_id = ? AND provider = 'instagram'").get(postId) as { status: string } | undefined;
  if (done?.status === "published") throw new DomainError("conflict", "already shared to Instagram");

  const since = new Date(Date.parse(nowIso()) - 86_400_000).toISOString();
  const recent = Number(
    (db.prepare("SELECT COUNT(*) AS n FROM cross_posts WHERE pet_id = ? AND status = 'published' AND created_at > ?").get(pet.id, since) as { n: number }).n,
  );
  if (recent >= DAILY_PUBLISH_LIMIT) throw new DomainError("rate_limited", `Instagram allows ${DAILY_PUBLISH_LIMIT} shared posts per day for this account`);

  const m = post.media[0];
  const mediaUrl = m.url.startsWith("/") ? new URL(m.url, opts.publicBaseUrl).toString() : m.url;
  if (!mediaUrl.startsWith("https://")) throw new DomainError("invalid", "Instagram needs a public https address for the file");
  const { token, igUserId } = tokenFor(db, box, pet.id);
  const record = (status: string, externalId: string | null, error: string | null) =>
    db
      .prepare(
        `INSERT INTO cross_posts (post_id, provider, status, external_media_id, error, created_at, pet_id) VALUES (?, 'instagram', ?, ?, ?, ?, ?)
         ON CONFLICT (post_id, provider) DO UPDATE SET status = excluded.status, external_media_id = excluded.external_media_id,
           error = excluded.error, created_at = excluded.created_at, pet_id = excluded.pet_id`,
      )
      .run(postId, status, externalId, error, nowIso(), pet.id);

  record("pending", null, null);
  try {
    const container = await ig.createContainer(igUserId, token, { mediaUrl, kind: m.kind, caption: post.caption });
    if (m.kind === "video") {
      const sleep = opts.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
      let status = "IN_PROGRESS";
      for (let i = 0; i < (opts.maxPolls ?? 30) && status === "IN_PROGRESS"; i++) {
        await sleep(opts.pollMs ?? 5000);
        status = await ig.containerStatus(container, token);
      }
      if (status !== "FINISHED") throw new DomainError("invalid", `Instagram could not process the video (${status})`);
    }
    const igMediaId = await ig.publish(igUserId, token, container);
    record("published", igMediaId, null);
    notify(db, inboxOwners(db, pet.id), "instagram_published", pet.id, postId, humanId);
    return igMediaId;
  } catch (err) {
    record("failed", null, err instanceof Error ? err.message.slice(0, 500) : "unknown error");
    throw err;
  }
}

export function crossPostStatus(db: DB, postId: string): { status: string; externalMediaId: string | null; error: string | null } | null {
  const r = db.prepare("SELECT status, external_media_id, error FROM cross_posts WHERE post_id = ? AND provider = 'instagram'").get(postId) as
    | { status: string; external_media_id: string | null; error: string | null }
    | undefined;
  return r ? { status: r.status, externalMediaId: r.external_media_id, error: r.error } : null;
}
