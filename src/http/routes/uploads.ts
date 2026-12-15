import { type DB } from "../../db.ts";
import { DomainError } from "../../errors.ts";
import { MAX_UPLOAD_BYTES, type UploadStore } from "../../services/uploads.ts";
import type { Router } from "../router.ts";
import { requireUser } from "./auth.ts";

/** POST /uploads with the raw file as the body. Returns the url to put in a post's media. */
export function uploadRoutes(r: Router, db: DB, store: UploadStore): void {
  r.post("/uploads", async (ctx) => {
    requireUser(db, ctx);
    const chunks: Buffer[] = [];
    let size = 0;
    for await (const c of ctx.req) {
      size += (c as Buffer).length;
      if (size > MAX_UPLOAD_BYTES) throw new DomainError("invalid", "the file is larger than 15 MB");
      chunks.push(c as Buffer);
    }
    return store.save(Buffer.concat(chunks));
  });
  r.get("/uploads/:name", (ctx) => {
    const f = store.read(ctx.params.name);
    ctx.res.writeHead(200, {
      "content-type": f.mime,
      "content-length": f.data.length,
      "cache-control": "public, max-age=31536000, immutable",
      "x-content-type-options": "nosniff",
      "content-security-policy": "default-src 'none'",
    });
    ctx.res.end(f.data);
  });
}
