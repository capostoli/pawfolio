import { createServer, type Server } from "node:http";
import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { type DB } from "../db.ts";
import { DomainError } from "../errors.ts";
import { readJson, Router, sendJson, type Ctx } from "./router.ts";
import { RateLimiter } from "./ratelimit.ts";
import { openApi } from "./openapi.ts";
import { uploadRoutes } from "./routes/uploads.ts";
import { UploadStore } from "../services/uploads.ts";
import { instagramRoutes, type InstagramWiring } from "./routes/instagram.ts";
import { serveStatic } from "./static.ts";
import { authRoutes } from "./routes/auth.ts";
import { profileRoutes } from "./routes/profiles.ts";
import { socialRoutes } from "./routes/social.ts";
import { contentRoutes } from "./routes/content.ts";
import { inboxRoutes } from "./routes/inbox.ts";

export interface App {
  server: Server;
  router: Router;
}

export interface AppOptions {
  /** Requests per minute per client IP for reads, and for writes (POST, PATCH, DELETE). */
  readsPerMinute?: number;
  writesPerMinute?: number;
  /** Browser origins allowed to call the API (CORS). Same-origin needs no entry. */
  allowedOrigins?: string[];
  /** Receives one JSON log line per request. Paths only: no query strings, no headers, no bodies. */
  log?: (line: string) => void;
  /** Folder for uploaded photos and videos. Default: ./uploads */
  uploadDir?: string;
  /** Instagram app wiring. Leave out to run without Instagram. */
  instagram?: InstagramWiring;
  /** Folder with the web client. Default: ./web. Set to null for API only. */
  webDir?: string | null;
  /** Send Strict-Transport-Security. Turn on only when the site is served over https. */
  hsts?: boolean;
}

export function createApp(db: DB, opts: AppOptions = {}): App {
  const router = new Router();
  const reads = new RateLimiter(opts.readsPerMinute ?? 300, opts.readsPerMinute ?? 300);
  const writes = new RateLimiter(opts.writesPerMinute ?? 60, opts.writesPerMinute ?? 60);
  router.get("/health", () => {
    db.prepare("SELECT 1").get();
    return { ok: true };
  });
  authRoutes(router, db);
  profileRoutes(router, db);
  socialRoutes(router, db);
  contentRoutes(router, db);
  inboxRoutes(router, db);
  const store = new UploadStore(opts.uploadDir ?? "uploads");
  uploadRoutes(router, db, store);
  instagramRoutes(router, db, store, opts.instagram);
  const version = (JSON.parse(readFileSync(new URL("../../package.json", import.meta.url), "utf8")) as { version: string }).version;
  router.get("/openapi.json", () => openApi(router, version));

  const server = createServer(async (req, res) => {
    const started = performance.now();
    // One id per request, returned to the client and written to the log, so a bug report can be matched to its log line.
    const requestId = randomUUID();
    res.setHeader("x-request-id", requestId);
    res.setHeader("referrer-policy", "same-origin");
    res.setHeader("x-frame-options", "DENY");
    if (opts.hsts) res.setHeader("strict-transport-security", "max-age=31536000; includeSubDomains");
    if (opts.log) {
      const log = opts.log;
      res.on("finish", () => {
        log(
          JSON.stringify({
            t: new Date().toISOString(),
            id: requestId,
            method: req.method,
            path: (req.url ?? "/").split("?")[0],
            status: res.statusCode,
            ms: Math.round(performance.now() - started),
          }),
        );
      });
    }
    try {
      const url = new URL(req.url ?? "/", "http://localhost");
      const origin = req.headers.origin;
      if (origin && (opts.allowedOrigins ?? []).includes(origin)) {
        res.setHeader("access-control-allow-origin", origin);
        res.setHeader("vary", "origin");
        res.setHeader("access-control-allow-headers", "authorization, content-type");
        res.setHeader("access-control-allow-methods", "GET, POST, PATCH, DELETE");
        res.setHeader("access-control-max-age", "600");
      }
      if (req.method === "OPTIONS") {
        res.writeHead(204).end();
        return;
      }
      const ip = req.socket.remoteAddress ?? "unknown";
      (req.method === "GET" || req.method === "HEAD" ? reads : writes).take(ip);
      const found = router.match(req.method ?? "GET", url.pathname);
      if (found === null) {
        const webDir = opts.webDir === undefined ? "web" : opts.webDir;
        if ((req.method === "GET" || req.method === "HEAD") && webDir && serveStatic(webDir, url.pathname, res, req)) return;
        throw new DomainError("not_found", "no such endpoint");
      }
      if (found === "method_not_allowed") {
        sendJson(res, 405, { error: { code: "method_not_allowed", message: "method not allowed" } });
        return;
      }
      const ctx: Ctx = { req, res, params: found.params, query: url.searchParams, body: url.pathname === "/uploads" || url.pathname.startsWith("/webhooks/") ? undefined : await readJson(req), userId: null, token: null };
      const out = await found.handler(ctx);
      if (res.headersSent) return;
      if (out === undefined) {
        res.writeHead(204).end();
      } else {
        sendJson(res, req.method === "POST" ? 201 : 200, out);
      }
    } catch (err) {
      if (err instanceof DomainError) {
        if (err.code === "rate_limited") res.setHeader("retry-after", "60");
        sendJson(res, err.status, { error: { code: err.code, message: err.message } });
      } else {
        console.error(`[${requestId}]`, err);
        sendJson(res, 500, { error: { code: "internal", message: "something went wrong", requestId } });
      }
    }
  });
  return { server, router };
}
