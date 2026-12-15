import { type DB } from "../../db.ts";
import { DomainError } from "../../errors.ts";
import { getProfileByHandle } from "../../services/profiles.ts";
import {
  acceptFriendship,
  declineFriendship,
  friendSuggestions,
  friendsOf,
  mutualFriends,
  pendingRequests,
  petFriendsOf,
  removeFriendship,
  requestFriendship,
} from "../../services/friends.ts";
import { explainPetFriendship } from "../../services/explain.ts";
import { follow, followersOf, followingOf, unfollow, isBlockedFrom } from "../../services/follows.ts";
import { block, unblock } from "../../services/blocks.ts";
import { acceptPlaydate, endPlaydate, incomingPlaydates, requestPlaydate } from "../../services/playdates.ts";
import { profileOut } from "../serialize.ts";
import type { Router } from "../router.ts";
import { body, optionalUser, requireUser } from "./auth.ts";

export function socialRoutes(r: Router, db: DB): void {
  const byHandle = (h: string) => getProfileByHandle(db, h);
  const target = (b: Record<string, unknown>) => byHandle(String(b.handle ?? ""));

  // Friendships (humans)
  r.get("/me/friends", (ctx) => friendsOf(db, requireUser(db, ctx)).map(profileOut));
  r.get("/me/friend-requests", (ctx) => {
    const p = pendingRequests(db, requireUser(db, ctx));
    return { incoming: p.incoming.map(profileOut), outgoing: p.outgoing.map(profileOut) };
  });
  r.post("/me/friend-requests", (ctx) => ({ status: requestFriendship(db, requireUser(db, ctx), target(body(ctx)).id) }));
  r.post("/me/friend-requests/:handle/accept", (ctx) => {
    acceptFriendship(db, requireUser(db, ctx), byHandle(ctx.params.handle).id);
    return { status: "accepted" };
  });
  r.post("/me/friend-requests/:handle/decline", (ctx) => {
    declineFriendship(db, requireUser(db, ctx), byHandle(ctx.params.handle).id);
  });
  r.delete("/me/friends/:handle", (ctx) => {
    removeFriendship(db, requireUser(db, ctx), byHandle(ctx.params.handle).id);
  });
  r.get("/me/friend-suggestions", (ctx) =>
    friendSuggestions(db, requireUser(db, ctx)).map((s) => ({ profile: profileOut(s.profile), mutualCount: s.mutualCount })),
  );
  r.get("/profiles/:handle/mutual-friends", (ctx) =>
    mutualFriends(db, requireUser(db, ctx), byHandle(ctx.params.handle).id).map(profileOut),
  );
  r.get("/profiles/:handle/friends", (ctx) => {
    const viewer = optionalUser(db, ctx);
    const p = byHandle(ctx.params.handle);
    if (viewer && isBlockedFrom(db, viewer, p.id)) throw new DomainError("not_found", "profile not found");
    if (p.kind === "human") return friendsOf(db, p.id).map(profileOut);
    return petFriendsOf(db, p.id).map((f) => ({
      pet: profileOut(f.pet),
      reasons: f.reasons,
      because: explainPetFriendship(db, p.id, f.pet.id),
    }));
  });

  // Follows
  r.post("/profiles/:handle/follow", (ctx) => {
    follow(db, requireUser(db, ctx), byHandle(ctx.params.handle).id);
    return { following: true };
  });
  r.delete("/profiles/:handle/follow", (ctx) => {
    unfollow(db, requireUser(db, ctx), byHandle(ctx.params.handle).id);
  });
  r.get("/profiles/:handle/followers", (ctx) => followersOf(db, byHandle(ctx.params.handle).id).map(profileOut));
  r.get("/profiles/:handle/following", (ctx) => followingOf(db, byHandle(ctx.params.handle).id).map(profileOut));

  // Blocks
  r.post("/me/blocks", (ctx) => {
    block(db, requireUser(db, ctx), target(body(ctx)).id);
    return { blocked: true };
  });
  r.delete("/me/blocks/:handle", (ctx) => {
    unblock(db, requireUser(db, ctx), byHandle(ctx.params.handle).id);
  });

  r.get("/me/playdate-requests", (ctx) =>
    incomingPlaydates(db, requireUser(db, ctx)).map((p) => ({ from: profileOut(p.from), to: profileOut(p.to) })),
  );
  // Playdates: POST /pets/buck/playdates {"handle":"rex"}
  r.post("/pets/:handle/playdates", (ctx) => ({
    status: requestPlaydate(db, requireUser(db, ctx), byHandle(ctx.params.handle).id, target(body(ctx)).id),
  }));
  r.post("/pets/:handle/playdates/:other/accept", (ctx) => {
    acceptPlaydate(db, requireUser(db, ctx), byHandle(ctx.params.handle).id, byHandle(ctx.params.other).id);
    return { status: "accepted" };
  });
  r.delete("/pets/:handle/playdates/:other", (ctx) => {
    endPlaydate(db, requireUser(db, ctx), byHandle(ctx.params.handle).id, byHandle(ctx.params.other).id);
  });
}
