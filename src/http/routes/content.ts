import { type DB } from "../../db.ts";
import { DomainError } from "../../errors.ts";
import { nowIso } from "../../clock.ts";
import { getProfileByHandle } from "../../services/profiles.ts";
import { createPost, deletePost, editPost, type MediaInput, type Post, type Visibility } from "../../services/posts.ts";
import { readPost } from "../../services/visibility.ts";
import { like, likeCount, likesOf, unlike } from "../../services/likes.ts";
import { addComment, commentsOf, deleteComment } from "../../services/comments.ts";
import { authorFeed, hashtagFeed, homeFeed, petFeed, trendingHashtags } from "../../services/feed.ts";
import type { Page } from "../../pagination.ts";
import { postOut, profileOut } from "../serialize.ts";
import { reportPost } from "../../services/reports.ts";
import type { Ctx, Router } from "../router.ts";
import { body, optionalUser, requireUser } from "./auth.ts";

function pageOpts(ctx: Ctx) {
  const limit = ctx.query.get("limit");
  return { cursor: ctx.query.get("cursor"), limit: limit ? Number(limit) : undefined };
}

/** Optional "as" field: act as one of my pets, by handle. */
function asProfile(db: DB, me: string, b: Record<string, unknown>): string {
  return typeof b.as === "string" && b.as ? getProfileByHandle(db, b.as).id : me;
}

export function contentRoutes(r: Router, db: DB): void {
  const likedAsQuery = db.prepare(
    `SELECT pr.handle FROM likes l JOIN profiles pr ON pr.id = l.profile_id
     WHERE l.post_id = :post AND (l.profile_id = :me OR l.profile_id IN (SELECT pet_id FROM guardianships WHERE human_id = :me))
     ORDER BY pr.handle`,
  );
  /** Adds the like count and, for a signed-in viewer, which of "me and my pets" already liked it. */
  const withCounts = (p: Post, viewer: string | null) => ({
    ...postOut(p),
    likeCount: likeCount(db, p.id),
    likedAs: viewer ? (likedAsQuery.all({ post: p.id, me: viewer }) as { handle: string }[]).map((r) => r.handle) : [],
  });
  const page = (pg: Page<Post>, viewer: string | null) => ({ items: pg.items.map((p) => withCounts(p, viewer)), next: pg.next });

  r.post("/posts", (ctx) => {
    const me = requireUser(db, ctx);
    const b = body(ctx);
    if (!Array.isArray(b.pets) || !Array.isArray(b.media)) throw new DomainError("invalid", "pets and media must be lists");
    const petIds = (b.pets as unknown[]).map((h) => getProfileByHandle(db, String(h)).id);
    return withCounts(
      createPost(db, me, {
        caption: b.caption as string | undefined,
        visibility: b.visibility as Visibility | undefined,
        petIds,
        media: b.media as MediaInput[],
      }),
      me,
    );
  });
  r.get("/posts/:id", (ctx) => {
    const viewer = optionalUser(db, ctx);
    return withCounts(readPost(db, viewer, ctx.params.id), viewer);
  });
  r.patch("/posts/:id", (ctx) => {
    const b = body(ctx);
    const me = requireUser(db, ctx);
    return withCounts(editPost(db, me, ctx.params.id, { caption: b.caption as string | undefined, visibility: b.visibility as Visibility | undefined }), me);
  });
  r.delete("/posts/:id", (ctx) => {
    deletePost(db, requireUser(db, ctx), ctx.params.id);
  });

  r.post("/posts/:id/likes", (ctx) => {
    const me = requireUser(db, ctx);
    like(db, me, ctx.params.id, asProfile(db, me, body(ctx)));
    return { likeCount: likeCount(db, ctx.params.id), likedAs: (likedAsQuery.all({ post: ctx.params.id, me }) as { handle: string }[]).map((r) => r.handle) };
  });
  r.delete("/posts/:id/likes", (ctx) => {
    const me = requireUser(db, ctx);
    const as = ctx.query.get("as");
    unlike(db, me, ctx.params.id, as ? getProfileByHandle(db, as).id : me);
  });
  r.get("/posts/:id/likes", (ctx) => {
    readPost(db, optionalUser(db, ctx), ctx.params.id);
    return likesOf(db, ctx.params.id).map(profileOut);
  });

  r.post("/posts/:id/reports", (ctx) => {
    const b = body(ctx);
    reportPost(db, requireUser(db, ctx), ctx.params.id, b.reason, b.note);
    return { reported: true };
  });
  r.get("/posts/:id/comments", (ctx) =>
    commentsOf(db, optionalUser(db, ctx), ctx.params.id).map((c) => ({ id: c.id, profile: profileOut(c.profile), body: c.body, createdAt: c.created_at })),
  );
  r.post("/posts/:id/comments", (ctx) => {
    const me = requireUser(db, ctx);
    const b = body(ctx);
    const c = addComment(db, me, ctx.params.id, b.body as string, asProfile(db, me, b));
    return { id: c.id, profile: profileOut(c.profile), body: c.body, createdAt: c.created_at };
  });
  r.delete("/comments/:id", (ctx) => {
    deleteComment(db, requireUser(db, ctx), ctx.params.id);
  });

  r.get("/feed", (ctx) => {
    const me = requireUser(db, ctx);
    return page(homeFeed(db, me, pageOpts(ctx)), me);
  });
  r.get("/profiles/:handle/posts", (ctx) => {
    const viewer = optionalUser(db, ctx);
    const p = getProfileByHandle(db, ctx.params.handle);
    return page(p.kind === "pet" ? petFeed(db, viewer, p.id, pageOpts(ctx)) : authorFeed(db, viewer, p.id, pageOpts(ctx)), viewer);
  });
  r.get("/hashtags/:tag/posts", (ctx) => {
    const viewer = optionalUser(db, ctx);
    return page(hashtagFeed(db, viewer, ctx.params.tag, pageOpts(ctx)), viewer);
  });
  r.get("/hashtags/trending", () => trendingHashtags(db, new Date(Date.parse(nowIso()) - 7 * 86_400_000).toISOString()));
}
