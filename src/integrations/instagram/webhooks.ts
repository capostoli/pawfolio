import { createHmac, timingSafeEqual } from "node:crypto";
import { type DB } from "../../db.ts";
import { DomainError } from "../../errors.ts";
import { nowIso } from "../../clock.ts";

/**
 * Meta webhooks. Setup: Meta calls GET with hub.mode=subscribe, hub.verify_token
 * and hub.challenge; we echo the challenge when the token matches. Events: POST
 * with X-Hub-Signature-256 = "sha256=" + HMAC-SHA256(app secret, raw body).
 * Events are stored first and processed later, so a slow handler never makes
 * Meta retry.
 */
export function verifySubscription(query: URLSearchParams, verifyToken: string): string {
  if (query.get("hub.mode") !== "subscribe" || !verifyToken || query.get("hub.verify_token") !== verifyToken) {
    throw new DomainError("forbidden", "verification failed");
  }
  return query.get("hub.challenge") ?? "";
}

export function signatureValid(rawBody: Buffer, header: string | undefined, appSecret: string): boolean {
  if (!header?.startsWith("sha256=")) return false;
  const expected = Buffer.from(createHmac("sha256", appSecret).update(rawBody).digest("hex"), "utf8");
  const got = Buffer.from(header.slice(7), "utf8");
  return got.length === expected.length && timingSafeEqual(got, expected);
}

export function receiveEvent(db: DB, rawBody: Buffer, header: string | undefined, appSecret: string): void {
  if (!signatureValid(rawBody, header, appSecret)) throw new DomainError("forbidden", "bad signature");
  let payload: unknown;
  try {
    payload = JSON.parse(rawBody.toString("utf8"));
  } catch {
    throw new DomainError("invalid", "body is not JSON");
  }
  db.prepare("INSERT INTO webhook_events (provider, received_at, payload) VALUES ('instagram', ?, ?)").run(nowIso(), JSON.stringify(payload));
}

export function pendingEvents(db: DB, limit = 100): { id: number; payload: unknown }[] {
  return (db.prepare("SELECT id, payload FROM webhook_events WHERE processed_at IS NULL ORDER BY id LIMIT ?").all(limit) as { id: number; payload: string }[]).map(
    (r) => ({ id: Number(r.id), payload: JSON.parse(r.payload) }),
  );
}

export function markProcessed(db: DB, id: number): void {
  db.prepare("UPDATE webhook_events SET processed_at = ? WHERE id = ?").run(nowIso(), id);
}
