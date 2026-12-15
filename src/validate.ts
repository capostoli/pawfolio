import { DomainError } from "./errors.ts";

export function text(field: string, value: unknown, opts: { min?: number; max: number }): string {
  if (typeof value !== "string") throw new DomainError("invalid", `${field} must be text`);
  const v = value.trim();
  const min = opts.min ?? 0;
  if (v.length < min) throw new DomainError("invalid", `${field} must have at least ${min} characters`);
  if (v.length > opts.max) throw new DomainError("invalid", `${field} must have at most ${opts.max} characters`);
  return v;
}

export function optionalText(field: string, value: unknown, max: number): string | null {
  if (value === undefined || value === null || value === "") return null;
  return text(field, value, { max });
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function email(value: unknown): string {
  const v = text("email", value, { min: 3, max: 254 }).toLowerCase();
  if (!EMAIL_RE.test(v)) throw new DomainError("invalid", "email is not valid");
  return v;
}

const HANDLE_RE = /^[a-z0-9_]{3,30}$/i;

export function handle(value: unknown): string {
  const v = text("handle", value, { max: 30 });
  if (!HANDLE_RE.test(v)) throw new DomainError("invalid", "handle must be 3-30 letters, digits or underscores");
  return v;
}

export function oneOf<T extends string>(field: string, value: unknown, allowed: readonly T[]): T {
  if (typeof value !== "string" || !allowed.includes(value as T)) {
    throw new DomainError("invalid", `${field} must be one of: ${allowed.join(", ")}`);
  }
  return value as T;
}
