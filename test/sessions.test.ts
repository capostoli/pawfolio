import { test } from "node:test";
import assert from "node:assert/strict";
import { openDb } from "../src/db.ts";
import { authenticate, changePassword, login, logout, register } from "../src/auth/sessions.ts";
import { advanceClock, setClock } from "../src/clock.ts";

const dave = { email: "dave@x.io", handle: "dave", displayName: "Dave", password: "buck-is-a-good-boy" };

test("register, authenticate, log out", () => {
  const db = openDb();
  const s = register(db, dave);
  assert.equal(authenticate(db, s.token).handle, "dave");
  const stored = db.prepare("SELECT token_hash FROM sessions").get() as { token_hash: string };
  assert.notEqual(stored.token_hash, s.token);
  logout(db, s.token);
  assert.throws(() => authenticate(db, s.token), /expired/);
  assert.throws(() => authenticate(db, null), /sign in/);
});

test("login checks the password; unknown email gets the same error", () => {
  const db = openDb();
  register(db, dave);
  assert.equal(login(db, " DAVE@x.io ", dave.password).profile.handle, "dave");
  assert.throws(() => login(db, dave.email, "wrong-password!"), /wrong email or password/);
  assert.throws(() => login(db, "nobody@x.io", "whatever-pass"), /wrong email or password/);
});

test("sessions expire after 30 days", (t) => {
  t.after(() => setClock(null));
  setClock(new Date("2026-01-01T00:00:00Z"));
  const db = openDb();
  const s = register(db, dave);
  advanceClock(29 * 86_400_000);
  authenticate(db, s.token);
  advanceClock(2 * 86_400_000);
  assert.throws(() => authenticate(db, s.token), /expired/);
});

test("changing the password signs out other devices", () => {
  const db = openDb();
  const phone = register(db, dave);
  const laptop = login(db, dave.email, dave.password);
  changePassword(db, phone.profile.account_id!, dave.password, "a-new-long-password", laptop.token);
  assert.throws(() => authenticate(db, phone.token), /expired/);
  assert.equal(authenticate(db, laptop.token).handle, "dave");
  assert.equal(login(db, dave.email, "a-new-long-password").profile.handle, "dave");
});

test("five wrong passwords lock the email for 15 minutes", (t) => {
  t.after(() => setClock(null));
  setClock(new Date("2026-01-01T00:00:00Z"));
  const db = openDb();
  register(db, dave);
  for (let i = 0; i < 5; i++) assert.throws(() => login(db, dave.email, "wrong-password!"), /wrong/);
  assert.throws(() => login(db, dave.email, dave.password), /too many attempts/);
  advanceClock(16 * 60_000);
  assert.equal(login(db, dave.email, dave.password).profile.handle, "dave");
});