import type { IncomingMessage, ServerResponse } from "node:http";
import { DomainError } from "../errors.ts";

export interface Ctx {
  req: IncomingMessage;
  res: ServerResponse;
  params: Record<string, string>;
  query: URLSearchParams;
  body: unknown;
  /** Set by auth middleware. */
  userId: string | null;
  token: string | null;
}

export type Handler = (ctx: Ctx) => unknown | Promise<unknown>;

interface Route {
  method: string;
  path: string;
  re: RegExp;
  keys: string[];
  handler: Handler;
}

/** Tiny router: "/profiles/:handle/posts" style paths, JSON in and out. */
export class Router {
  routes: Route[] = [];

  on(method: string, path: string, handler: Handler): this {
    const keys: string[] = [];
    const re = new RegExp(
      "^" +
        path.replace(/\/:([a-zA-Z_]+)/g, (_, k: string) => {
          keys.push(k);
          return "/([^/]+)";
        }) +
        "/?$",
    );
    this.routes.push({ method, path, re, keys, handler });
    return this;
  }

  get(p: string, h: Handler): this {
    return this.on("GET", p, h);
  }
  post(p: string, h: Handler): this {
    return this.on("POST", p, h);
  }
  patch(p: string, h: Handler): this {
    return this.on("PATCH", p, h);
  }
  delete(p: string, h: Handler): this {
    return this.on("DELETE", p, h);
  }

  match(method: string, path: string): { handler: Handler; params: Record<string, string> } | "method_not_allowed" | null {
    let pathMatched = false;
    for (const r of this.routes) {
      const m = r.re.exec(path);
      if (!m) continue;
      pathMatched = true;
      if (r.method !== method) continue;
      const params: Record<string, string> = {};
      r.keys.forEach((k, i) => (params[k] = decodeURIComponent(m[i + 1])));
      return { handler: r.handler, params };
    }
    return pathMatched ? "method_not_allowed" : null;
  }
}

export const MAX_BODY_BYTES = 1_000_000;

export async function readJson(req: IncomingMessage): Promise<unknown> {
  if (req.method === "GET" || req.method === "HEAD" || req.method === "DELETE") return undefined;
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    size += (chunk as Buffer).length;
    if (size > MAX_BODY_BYTES) throw new DomainError("invalid", "request body is too large");
    chunks.push(chunk as Buffer);
  }
  if (size === 0) return {};
  const type = req.headers["content-type"] ?? "";
  if (!type.startsWith("application/json")) throw new DomainError("invalid", "send JSON (content-type: application/json)");
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    throw new DomainError("invalid", "body is not valid JSON");
  }
}

export function sendJson(res: ServerResponse, status: number, data: unknown): void {
  const body = data === undefined ? "" : JSON.stringify(data);
  res.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "content-length": Buffer.byteLength(body),
    "x-content-type-options": "nosniff",
    "cache-control": "no-store",
  });
  res.end(body);
}
