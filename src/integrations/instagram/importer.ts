import { type DB } from "../../db.ts";
import { DomainError } from "../../errors.ts";
import { nowIso } from "../../clock.ts";
import type { SecretBox } from "../../secretbox.ts";
import type { UploadStore } from "../../services/uploads.ts";
import { createPost, type MediaInput } from "../../services/posts.ts";
import { getProfile } from "../../services/profiles.ts";
import { roleOf } from "../../services/guardians.ts";
import type { Visibility } from "../../services/posts.ts";
import type { IgMedia, InstagramClient } from "./client.ts";
import { tokenFor } from "./connect.ts";

export interface ImportResult {
  imported: number;
  skipped: number;
}

/**
 * Copies a pet's Instagram posts into Pawfolio as posts about that pet.
 * - Files are downloaded into our own storage: Instagram CDN links expire.
 * - Each Instagram media id is imported once, so the job can run again safely.
 * - Posts keep their Instagram time, are written by the human who connected
 *   the account, and use `visibility` (default friends).
 */
export async function importInstagram(
  db: DB,
  ig: InstagramClient,
  box: SecretBox,
  store: UploadStore,
  humanId: string,
  petId: string,
  opts: { visibility?: Visibility; maxPages?: number } = {},
): Promise<ImportResult> {
  if (getProfile(db, petId).kind !== "pet") throw new DomainError("invalid", "import into a pet profile");
  if (!roleOf(db, petId, humanId)) throw new DomainError("forbidden", "you are not a guardian of this pet");
  const { token } = tokenFor(db, box, petId);
  const seen = db.prepare("SELECT 1 FROM imported_media WHERE provider = 'instagram' AND external_media_id = ?");
  const mark = db.prepare("INSERT INTO imported_media (provider, external_media_id, post_id) VALUES ('instagram', ?, ?)");
  let imported = 0;
  let skipped = 0;
  let after: string | undefined;
  for (let page = 0; page < (opts.maxPages ?? 10); page++) {
    const { items, next } = await ig.listMedia(token, after);
    for (const m of items) {
      if (seen.get(m.id)) {
        skipped++;
        continue;
      }
      const media = await download(ig, store, m);
      if (media.length === 0) {
        skipped++;
        continue;
      }
      const post = createPost(db, humanId, {
        petIds: [petId],
        media,
        caption: (m.caption ?? "").slice(0, 2200),
        visibility: opts.visibility ?? "friends",
        createdAt: new Date(m.timestamp).toISOString(),
        silent: true,
      });
      mark.run(m.id, post.id);
      imported++;
    }
    if (!next) break;
    after = next;
  }
  db.prepare("UPDATE external_accounts SET last_synced_at = ? WHERE profile_id = ? AND provider = 'instagram'").run(nowIso(), petId);
  return { imported, skipped };
}

async function download(ig: InstagramClient, store: UploadStore, m: IgMedia): Promise<MediaInput[]> {
  const parts =
    m.media_type === "CAROUSEL_ALBUM"
      ? (m.children?.data ?? []).map((c) => c.media_url).filter((u): u is string => !!u)
      : m.media_url
        ? [m.media_url]
        : [];
  const out: MediaInput[] = [];
  for (const url of parts.slice(0, 10)) {
    const res = await ig.fetch(url);
    if (!res.ok) continue;
    const saved = store.save(Buffer.from(await res.arrayBuffer()));
    out.push({ kind: saved.kind, url: saved.url, alt: "" });
  }
  return out;
}
