import { createHash, randomBytes } from "node:crypto";
import { type DB, transaction } from "../db.ts";
import { DomainError } from "../errors.ts";
import { now, nowIso } from "../clock.ts";
import { signUp, type Profile, type SignUpInput } from "../services/profiles.ts";
import { hashPassword, needsRehash, verifyPassword } from "./passwords.ts";

export const SESSION_DAYS = 30;

export interface Session {
  token: string;
  expiresAt: string;
  profile: Profile;
}

/** Only a hash of the token is stored, so a database leak does not leak live sessions. */
function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

function issue(db: DB, accountId: string, userAgent = ""): Session {
  const token = randomBytes(32).toString("base64url");
  const created = now();
  const expires = new Date(created.getTime() + SESSION_DAYS * 86_400_000).toISOString();
  db.prepare(
    "INSERT INTO sessions (token_hash, account_id, created_at, expires_at, last_seen_at, user_agent) VALUES (?, ?, ?, ?, ?, ?)",
  ).run(hashToken(token), accountId, created.toISOString(), expires, created.toISOString(), userAgent.slice(0, 200));
  return { token, expiresAt: expires, profile: humanOf(db, accountId) };
}

function humanOf(db: DB, accountId: string): Profile {
  return db.prepare("SELECT * FROM profiles WHERE account_id = ? AND kind = 'human'").get(accountId) as unknown as Profile;
}

export function register(db: DB, input: SignUpInput & { password: string }, userAgent = ""): Session {
  const hash = hashPassword(input.password);
  return transaction(db, () => {
    const profile = signUp(db, input);
    db.prepare("UPDATE accounts SET password_hash = ? WHERE id = ?").run(hash, profile.account_id);
    return issue(db, profile.account_id!, userAgent);
  });
}

// A fixed hash so unknown emails cost the same time as wrong passwords.
let dummyHash: string | null = null;

export const MAX_FAILURES = 5;
export const FAILURE_WINDOW_MIN = 15;

export function login(db: DB, email: string, password: string, userAgent = ""): Session {
  const key = String(email).trim().toLowerCase();
  const since = new Date(now().getTime() - FAILURE_WINDOW_MIN * 60_000).toISOString();
  db.prepare("DELETE FROM login_failures WHERE at < ?").run(since);
  const fails = Number((db.prepare("SELECT COUNT(*) AS n FROM login_failures WHERE email = ?").get(key) as { n: number }).n);
  if (fails >= MAX_FAILURES) {
    throw new DomainError("rate_limited", `too many attempts, try again in ${FAILURE_WINDOW_MIN} minutes`);
  }
  try {
    const session = checkCredentials(db, key, password, userAgent);
    db.prepare("DELETE FROM login_failures WHERE email = ?").run(key);
    return session;
  } catch (err) {
    if (err instanceof DomainError && err.code === "unauthorized") {
      db.prepare("INSERT INTO login_failures (email, at) VALUES (?, ?)").run(key, nowIso());
    }
    throw err;
  }
}

function checkCredentials(db: DB, email: string, password: string, userAgent: string): Session {
  const acct = db.prepare("SELECT id, password_hash FROM accounts WHERE email = ?").get(email) as
    | { id: string; password_hash: string | null }
    | undefined;
  if (!acct?.password_hash) {
    dummyHash ??= hashPassword("not-a-real-password");
    verifyPassword(String(password), dummyHash);
    throw new DomainError("unauthorized", "wrong email or password");
  }
  if (!verifyPassword(String(password), acct.password_hash)) throw new DomainError("unauthorized", "wrong email or password");
  if (needsRehash(acct.password_hash)) {
    db.prepare("UPDATE accounts SET password_hash = ? WHERE id = ?").run(hashPassword(String(password)), acct.id);
  }
  return issue(db, acct.id, userAgent);
}

/** Returns the signed-in human for a bearer token, or throws `unauthorized`. */
export function authenticate(db: DB, token: string | null | undefined): Profile {
  if (!token) throw new DomainError("unauthorized", "sign in first");
  const row = db.prepare("SELECT account_id, expires_at FROM sessions WHERE token_hash = ?").get(hashToken(token)) as
    | { account_id: string; expires_at: string }
    | undefined;
  if (!row || row.expires_at <= nowIso()) throw new DomainError("unauthorized", "session expired, sign in again");
  db.prepare("UPDATE sessions SET last_seen_at = ? WHERE token_hash = ?").run(nowIso(), hashToken(token));
  return humanOf(db, row.account_id);
}

export function logout(db: DB, token: string): void {
  db.prepare("DELETE FROM sessions WHERE token_hash = ?").run(hashToken(token));
}

/** Signs out every device, for "I lost my phone". */
export function logoutEverywhere(db: DB, accountId: string): void {
  db.prepare("DELETE FROM sessions WHERE account_id = ?").run(accountId);
}

export function changePassword(db: DB, accountId: string, oldPw: string, newPw: string, keepToken: string): void {
  const acct = db.prepare("SELECT password_hash FROM accounts WHERE id = ?").get(accountId) as { password_hash: string | null } | undefined;
  if (!acct?.password_hash || !verifyPassword(oldPw, acct.password_hash)) throw new DomainError("unauthorized", "wrong password");
  db.prepare("UPDATE accounts SET password_hash = ? WHERE id = ?").run(hashPassword(newPw), accountId);
  db.prepare("DELETE FROM sessions WHERE account_id = ? AND token_hash <> ?").run(accountId, hashToken(keepToken));
}

export interface SessionInfo {
  id: string;
  createdAt: string;
  lastSeenAt: string;
  userAgent: string;
  current: boolean;
}

/** Signed-in devices. The id is a prefix of the token hash: it cannot be used to sign in. */
export function listSessions(db: DB, accountId: string, currentToken: string | null): SessionInfo[] {
  const current = currentToken ? hashToken(currentToken) : "";
  const rows = db
    .prepare("SELECT token_hash, created_at, last_seen_at, user_agent FROM sessions WHERE account_id = ? AND expires_at > ? ORDER BY last_seen_at DESC")
    .all(accountId, nowIso()) as { token_hash: string; created_at: string; last_seen_at: string; user_agent: string }[];
  return rows.map((r) => ({
    id: r.token_hash.slice(0, 16),
    createdAt: r.created_at,
    lastSeenAt: r.last_seen_at,
    userAgent: r.user_agent,
    current: r.token_hash === current,
  }));
}

export function revokeSession(db: DB, accountId: string, id: string): void {
  if (!/^[0-9a-f]{16}$/.test(id)) throw new DomainError("not_found", "session not found");
  const res = db.prepare("DELETE FROM sessions WHERE account_id = ? AND substr(token_hash, 1, 16) = ?").run(accountId, id);
  if (res.changes === 0) throw new DomainError("not_found", "session not found");
}
