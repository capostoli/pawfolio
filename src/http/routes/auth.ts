import { type DB } from "../../db.ts";
import { DomainError } from "../../errors.ts";
import { authenticate, changePassword, listSessions, login, logout, logoutEverywhere, register, revokeSession } from "../../auth/sessions.ts";
import { deleteAccount } from "../../services/accounts.ts";
import { exportAccount } from "../../services/export.ts";
import { profileOut } from "../serialize.ts";
import type { Ctx, Router } from "../router.ts";

export function bearer(ctx: Ctx): string | null {
  const h = ctx.req.headers.authorization ?? "";
  const m = /^Bearer\s+(\S+)$/i.exec(h);
  return m ? m[1] : null;
}

/** Signed-in human id, or 401. */
export function requireUser(db: DB, ctx: Ctx): string {
  if (ctx.userId) return ctx.userId;
  const token = bearer(ctx);
  const me = authenticate(db, token);
  ctx.userId = me.id;
  ctx.token = token;
  return me.id;
}

/** Signed-in human id, or null for visitors. A bad token is still an error. */
export function optionalUser(db: DB, ctx: Ctx): string | null {
  return bearer(ctx) ? requireUser(db, ctx) : null;
}

export function body(ctx: Ctx): Record<string, unknown> {
  if (typeof ctx.body !== "object" || ctx.body === null || Array.isArray(ctx.body)) {
    throw new DomainError("invalid", "send a JSON object");
  }
  return ctx.body as Record<string, unknown>;
}

function sessionOut(s: { token: string; expiresAt: string; profile: Parameters<typeof profileOut>[0] }) {
  return { token: s.token, expiresAt: s.expiresAt, me: profileOut(s.profile) };
}

export function authRoutes(r: Router, db: DB): void {
  r.post("/auth/register", (ctx) => {
    const b = body(ctx);
    return sessionOut(
      register(
        db,
        { email: b.email as string, handle: b.handle as string, displayName: b.displayName as string, password: b.password as string },
        ctx.req.headers["user-agent"] ?? "",
      ),
    );
  });
  r.post("/auth/login", (ctx) => {
    const b = body(ctx);
    return sessionOut(login(db, b.email as string, b.password as string, ctx.req.headers["user-agent"] ?? ""));
  });
  r.post("/auth/logout", (ctx) => {
    requireUser(db, ctx);
    logout(db, ctx.token!);
  });
  r.post("/auth/logout-everywhere", (ctx) => {
    const me = requireUser(db, ctx);
    logoutEverywhere(db, accountOf(db, me));
  });
  r.post("/auth/password", (ctx) => {
    const me = requireUser(db, ctx);
    const b = body(ctx);
    changePassword(db, accountOf(db, me), b.oldPassword as string, b.newPassword as string, ctx.token!);
  });
  r.get("/me/export", (ctx) => {
    const me = requireUser(db, ctx);
    ctx.res.setHeader("content-disposition", "attachment; filename=\"pawfolio-export.json\"");
    return exportAccount(db, me);
  });
  r.get("/me/sessions", (ctx) => {
    const me = requireUser(db, ctx);
    return listSessions(db, accountOf(db, me), ctx.token);
  });
  r.delete("/me/sessions/:id", (ctx) => {
    const me = requireUser(db, ctx);
    revokeSession(db, accountOf(db, me), ctx.params.id);
  });
  r.get("/me", (ctx) => {
    const me = requireUser(db, ctx);
    const p = db.prepare("SELECT * FROM profiles WHERE id = ?").get(me) as never;
    return profileOut(p);
  });
  r.delete("/me", (ctx) => {
    const me = requireUser(db, ctx);
    deleteAccount(db, accountOf(db, me));
  });
}

function accountOf(db: DB, humanId: string): string {
  return (db.prepare("SELECT account_id FROM profiles WHERE id = ?").get(humanId) as { account_id: string }).account_id;
}
