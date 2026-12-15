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
  const withCounts = (p: Post) => ({ ...postOut(p), likeCount: likeCount(db, p.id) });
  const page = (pg: Page<Post>) => ({ items: pg.items.map(withCounts), next: pg.next });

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
    );
  });
  r.get("/posts/:id", (ctx) => withCounts(readPost(db, optionalUser(db, ctx), ctx.params.id)));
  r.patch("/posts/:id", (ctx) => {
    const b = body(ctx);
    return withCounts(editPost(db, requireUser(db, ctx), ctx.params.id, { caption: b.caption as string | undefined, visibility: b.visibility as Visibility | undefined }));
  });
  r.delete("/posts/:id", (ctx) => {
    deletePost(db, requireUser(db, ctx), ctx.params.id);
  });

  r.post("/posts/:id/likes", (ctx) => {
    const me = requireUser(db, ctx);
    like(db, me, ctx.params.id, asProfile(db, me, body(ctx)));
    return { likeCount: likeCount(db, ctx.params.id) };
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

  r.get("/feed", (ctx) => page(homeFeed(db, requireUser(db, ctx), pageOpts(ctx))));
  r.get("/profiles/:handle/posts", (ctx) => {
    const viewer = optionalUser(db, ctx);
    const p = getProfileByHandle(db, ctx.params.handle);
    return page(p.kind === "pet" ? petFeed(db, viewer, p.id, pageOpts(ctx)) : authorFeed(db, viewer, p.id, pageOpts(ctx)));
  });
  r.get("/hashtags/:tag/posts", (ctx) => page(hashtagFeed(db, optionalUser(db, ctx), ctx.params.tag, pageOpts(ctx))));
  r.get("/hashtags/trending", () => trendingHashtags(db, new Date(Date.parse(nowIso()) - 7 * 86_400_000).toISOString()));
}
