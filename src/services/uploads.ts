import { randomBytes } from "node:crypto";
import { mkdirSync, writeFileSync, readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { DomainError } from "../errors.ts";

export const MAX_UPLOAD_BYTES = 15 * 1024 * 1024;

export interface Detected {
  ext: string;
  mime: string;
  kind: "image" | "video";
}

/** Trusts the file's first bytes, never the client's content-type. */
export function detectType(buf: Buffer): Detected | null {
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return { ext: "jpg", mime: "image/jpeg", kind: "image" };
  if (buf.length >= 8 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) {
    return { ext: "png", mime: "image/png", kind: "image" };
  }
  if (buf.length >= 6 && (buf.subarray(0, 6).toString("latin1") === "GIF87a" || buf.subarray(0, 6).toString("latin1") === "GIF89a")) {
    return { ext: "gif", mime: "image/gif", kind: "image" };
  }
  if (buf.length >= 12 && buf.subarray(0, 4).toString("latin1") === "RIFF" && buf.subarray(8, 12).toString("latin1") === "WEBP") {
    return { ext: "webp", mime: "image/webp", kind: "image" };
  }
  if (buf.length >= 12 && buf.subarray(4, 8).toString("latin1") === "ftyp") {
    const brand = buf.subarray(8, 12).toString("latin1");
    if (brand.startsWith("hei") || brand === "mif1") return { ext: "heic", mime: "image/heic", kind: "image" };
    if (brand === "qt  ") return { ext: "mov", mime: "video/quicktime", kind: "video" };
    return { ext: "mp4", mime: "video/mp4", kind: "video" };
  }
  return null;
}

const NAME_RE = /^[A-Za-z0-9_-]{22}\.(jpg|png|gif|webp|heic|mp4|mov)$/;

export class UploadStore {
  dir: string;
  constructor(dir: string) {
    this.dir = dir;
    mkdirSync(dir, { recursive: true });
  }

  save(buf: Buffer): { url: string; kind: "image" | "video"; mime: string } {
    if (buf.length === 0) throw new DomainError("invalid", "the file is empty");
    if (buf.length > MAX_UPLOAD_BYTES) throw new DomainError("invalid", "the file is larger than 15 MB");
    const t = detectType(buf);
    if (!t) throw new DomainError("invalid", "send a JPEG, PNG, GIF, WebP, HEIC, MP4 or MOV file");
    const name = `${randomBytes(16).toString("base64url")}.${t.ext}`;
    writeFileSync(join(this.dir, name), buf, { flag: "wx" });
    return { url: `/uploads/${name}`, kind: t.kind, mime: t.mime };
  }

  read(name: string): { data: Buffer; mime: string } {
    if (!NAME_RE.test(name)) throw new DomainError("not_found", "file not found");
    const p = join(this.dir, name);
    if (!existsSync(p)) throw new DomainError("not_found", "file not found");
    const data = readFileSync(p);
    return { data, mime: detectType(data)?.mime ?? "application/octet-stream" };
  }
}
