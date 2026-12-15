import { existsSync, readFileSync, statSync } from "node:fs";
import { extname, join, normalize, resolve, sep } from "node:path";
import type { ServerResponse } from "node:http";

const TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon",
  ".json": "application/json; charset=utf-8",
  ".webmanifest": "application/manifest+json",
};

export const CSP =
  "default-src 'self'; img-src 'self' https: data: blob:; media-src 'self' https: blob:; style-src 'self'; script-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'";

/** Serves files from `root`. Returns false when there is no such file. Never leaves `root`. */
export function serveStatic(root: string, pathname: string, res: ServerResponse): boolean {
  const base = resolve(root);
  let rel: string;
  try {
    rel = decodeURIComponent(pathname);
  } catch {
    return false;
  }
  if (rel.includes("\0")) return false;
  let file = resolve(join(base, normalize(rel)));
  if (file !== base && !file.startsWith(base + sep)) return false;
  if (existsSync(file) && statSync(file).isDirectory()) file = join(file, "index.html");
  if (!existsSync(file) || !statSync(file).isFile()) return false;
  const type = TYPES[extname(file)] ?? "application/octet-stream";
  const data = readFileSync(file);
  res.writeHead(200, {
    "content-type": type,
    "content-length": data.length,
    "x-content-type-options": "nosniff",
    "referrer-policy": "same-origin",
    "cache-control": extname(file) === ".html" ? "no-cache" : "public, max-age=300",
    ...(extname(file) === ".html" ? { "content-security-policy": CSP, "x-frame-options": "DENY" } : {}),
  });
  res.end(data);
  return true;
}
