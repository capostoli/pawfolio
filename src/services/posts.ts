import { randomUUID } from "node:crypto";
import { type DB, transaction } from "../db.ts";
import { DomainError } from "../errors.ts";
import { nowIso } from "../clock.ts";
import * as v from "../validate.ts";
import { getProfile, type Profile } from "./profiles.ts";
import { roleOf } from "./guardians.ts";
import { hashtags } from "../text.ts";
import { notifyMentions } from "./mentions.ts";

export const VISIBILITIES = ["public", "friends", "private"] as const;
export type Visibility = (typeof VISIBILITIES)[number];

export interface MediaInput {
  kind: "image" | "video";
  url: string;
  alt?: string;
}

export interface Media {
  position: number;
  kind: "image" | "video";
  url: string;
  alt: string;
}

export interface Post {
  id: string;
  author: Profile;
  caption: string;
  visibility: Visibility;
  pets: Profile[];
  media: Media[];
  created_at: string;
  edited_at: string | null;
}

export interface CreatePostInput {
  caption?: string;
  visibility?: Visibility;
  petIds: string[];
  media: MediaInput[];
  /** For imports only: keep the original time of an Instagram post. */
  createdAt?: string;
  /** For imports only: do not send mention notifications for old captions. */
  silent?: boolean;
}

const MAX_MEDIA = 10;

function checkUrl(url: unknown): string {
  const u = v.text("media url", url, { min: 1, max: 2048 });
  if (u.startsWith("/uploads/")) return u;
  let parsed: URL;
  try {
    parsed = new URL(u);
  } catch {
    throw new DomainError("invalid", "media url is not valid");
  }
  if (parsed.protocol !== "https:") throw new DomainError("invalid", "media url must use https");
  return u;
}

/**
 * A human posts about one or more of their pets. Every post is about at least
 * one pet: that is what makes this a pet network.
 */
export function createPost(db: DB, authorId: string, input: CreatePostInput): Post {
  return transaction(db, () => {
    if (getProfile(db, authorId).kind !== "human") throw new DomainError("invalid", "humans write posts for their pets");
    const petIds = [...new Set(input.petIds)];
    if (petIds.length === 0) throw new DomainError("invalid", "tag at least one pet");
    for (const petId of petIds) {
      if (!roleOf(db, petId, authorId)) throw new DomainError("forbidden", "you can only post for your own pets");
    }
    if (input.media.length === 0) throw new DomainError("invalid", "add at least one photo or video");
    if (input.media.length > MAX_MEDIA) throw new DomainError("invalid", `at most ${MAX_MEDIA} photos or videos`);
    const caption = v.text("caption", input.caption ?? "", { max: 2200 });
    const visibility = v.oneOf("visibility", input.visibility ?? "friends", VISIBILITIES);
    const id = randomUUID();
    db.prepare("INSERT INTO posts (id, author_id, caption, visibility, created_at) VALUES (?, ?, ?, ?, ?)").run(
      id,
      authorId,
      caption,
      visibility,
      input.createdAt ?? nowIso(),
    );
    indexHashtags(db, id, caption);
    const tag = db.prepare("INSERT INTO post_pets (post_id, pet_id) VALUES (?, ?)");
    for (const petId of petIds) tag.run(id, petId);
    const addMedia = db.prepare("INSERT INTO post_media (post_id, position, kind, url, alt) VALUES (?, ?, ?, ?, ?)");
    input.media.forEach((m, i) => {
      addMedia.run(id, i, v.oneOf("media kind", m.kind, ["image", "video"] as const), checkUrl(m.url), v.text("alt text", m.alt ?? "", { max: 500 }));
    });
    if (!input.silent) notifyMentions(db, caption, id, authorId, authorId);
    return getPost(db, id);
  });
}

export function getPost(db: DB, id: string): Post {
  const row = db.prepare("SELECT * FROM posts WHERE id = ?").get(id) as
    | { id: string; author_id: string; caption: string; visibility: Visibility; created_at: string; edited_at: string | null }
    | undefined;
  if (!row) throw new DomainError("not_found", "post not found");
  const pets = db
    .prepare(
      "SELECT p.* FROM post_pets pp JOIN profiles p ON p.id = pp.pet_id WHERE pp.post_id = ? ORDER BY p.handle",
    )
    .all(id) as unknown as Profile[];
  const media = db
    .prepare("SELECT position, kind, url, alt FROM post_media WHERE post_id = ? ORDER BY position")
    .all(id) as unknown as Media[];
  return {
    id: row.id,
    author: getProfile(db, row.author_id),
    caption: row.caption,
    visibility: row.visibility,
    pets,
    media,
    created_at: row.created_at,
    edited_at: row.edited_at,
  };
}

export interface PostPatch {
  caption?: string;
  visibility?: Visibility;
}

/** Only the author edits. Photos and tagged pets stay fixed, as on Instagram. */
export function editPost(db: DB, actorId: string, postId: string, patch: PostPatch): Post {
  const post = getPost(db, postId);
  if (post.author.id !== actorId) throw new DomainError("forbidden", "only the author can edit this post");
  const caption = patch.caption === undefined ? post.caption : v.text("caption", patch.caption, { max: 2200 });
  const visibility = patch.visibility === undefined ? post.visibility : v.oneOf("visibility", patch.visibility, VISIBILITIES);
  db.prepare("UPDATE posts SET caption = ?, visibility = ?, edited_at = ? WHERE id = ?").run(caption, visibility, nowIso(), postId);
  indexHashtags(db, postId, caption);
  return getPost(db, postId);
}

/** The author, or the owner of any tagged pet, deletes the post. */
export function deletePost(db: DB, actorId: string, postId: string): void {
  const post = getPost(db, postId);
  const ownsTaggedPet = post.pets.some((p) => roleOf(db, p.id, actorId) === "owner");
  if (post.author.id !== actorId && !ownsTaggedPet) throw new DomainError("forbidden", "you cannot delete this post");
  db.prepare("DELETE FROM posts WHERE id = ?").run(postId);
}
function indexHashtags(db: DB, postId: string, caption: string): void {
  db.prepare("DELETE FROM post_hashtags WHERE post_id = ?").run(postId);
  const ins = db.prepare("INSERT INTO post_hashtags (post_id, tag) VALUES (?, ?)");
  for (const t of hashtags(caption)) ins.run(postId, t);
}