import { type DB } from "../../db.ts";
import { inbox, markAllRead, unreadCount } from "../../services/notifications.ts";
import { searchProfiles } from "../../services/search.ts";
import { profileOut } from "../serialize.ts";
import type { Router } from "../router.ts";
import { optionalUser, requireUser } from "./auth.ts";

export function inboxRoutes(r: Router, db: DB): void {
  r.get("/me/notifications", (ctx) => {
    const me = requireUser(db, ctx);
    return {
      unread: unreadCount(db, me),
      items: inbox(db, me).map((n) => ({
        id: n.id,
        type: n.type,
        actor: n.actor ? profileOut(n.actor) : null,
        subjectId: n.subject_id,
        createdAt: n.created_at,
        read: n.read_at !== null,
      })),
    };
  });
  r.post("/me/notifications/read", (ctx) => {
    markAllRead(db, requireUser(db, ctx));
  });

  // GET /search?q=buck&kind=pet&species=dog
  r.get("/search", (ctx) => {
    const kind = ctx.query.get("kind");
    return searchProfiles(db, optionalUser(db, ctx), ctx.query.get("q") ?? "", {
      kind: kind === "human" || kind === "pet" ? kind : undefined,
      species: ctx.query.get("species") ?? undefined,
    }).map(profileOut);
  });
}
