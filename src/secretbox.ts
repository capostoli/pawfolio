import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { DomainError } from "./errors.ts";

/**
 * AES-256-GCM for secrets at rest (Instagram access tokens). The key comes from
 * PAWFOLIO_SECRET_KEY. Format: v1.<iv>.<tag>.<ciphertext>, base64url parts.
 */
export class SecretBox {
  private key: Buffer;

  constructor(secret: string) {
    if (!secret || secret.length < 32) throw new Error("PAWFOLIO_SECRET_KEY must have at least 32 characters");
    this.key = createHash("sha256").update(secret).digest();
  }

  seal(plain: string): string {
    const iv = randomBytes(12);
    const c = createCipheriv("aes-256-gcm", this.key, iv);
    const data = Buffer.concat([c.update(plain, "utf8"), c.final()]);
    return ["v1", iv, c.getAuthTag(), data].map((p) => (typeof p === "string" ? p : p.toString("base64url"))).join(".");
  }

  open(sealed: string): string {
    const parts = sealed.split(".");
    if (parts.length !== 4 || parts[0] !== "v1") throw new DomainError("invalid", "unreadable secret");
    const [iv, tag, data] = parts.slice(1).map((p) => Buffer.from(p, "base64url"));
    try {
      const d = createDecipheriv("aes-256-gcm", this.key, iv);
      d.setAuthTag(tag);
      return Buffer.concat([d.update(data), d.final()]).toString("utf8");
    } catch {
      throw new DomainError("invalid", "unreadable secret");
    }
  }
}
