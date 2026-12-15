import { DomainError } from "./errors.ts";

/** Keyset cursor over (created_at, id), newest first. Stable when new rows arrive. */
export interface Cursor {
  createdAt: string;
  id: string;
}

export interface Page<T> {
  items: T[];
  next: string | null;
}

export function encodeCursor(c: Cursor): string {
  return Buffer.from(`${c.createdAt}|${c.id}`, "utf8").toString("base64url");
}

export function decodeCursor(s: string | null | undefined): Cursor | null {
  if (!s) return null;
  const raw = Buffer.from(s, "base64url").toString("utf8");
  const i = raw.indexOf("|");
  if (i <= 0 || i === raw.length - 1) throw new DomainError("invalid", "bad cursor");
  return { createdAt: raw.slice(0, i), id: raw.slice(i + 1) };
}

export function clampLimit(n: number | undefined, def = 20, max = 100): number {
  if (n === undefined || !Number.isFinite(n)) return def;
  return Math.max(1, Math.min(max, Math.floor(n)));
}
