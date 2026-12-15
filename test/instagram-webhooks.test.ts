import { test } from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { openDb } from "../src/db.ts";
import { markProcessed, pendingEvents, receiveEvent, signatureValid, verifySubscription } from "../src/integrations/instagram/webhooks.ts";

const secret = "app-secret";
const sign = (b: Buffer) => "sha256=" + createHmac("sha256", secret).update(b).digest("hex");

test("subscription handshake echoes the challenge only for our token", () => {
  const q = new URLSearchParams({ "hub.mode": "subscribe", "hub.verify_token": "vt", "hub.challenge": "1158201444" });
  assert.equal(verifySubscription(q, "vt"), "1158201444");
  assert.throws(() => verifySubscription(q, "other"), /verification failed/);
  assert.throws(() => verifySubscription(q, ""), /verification failed/);
});

test("signed events are stored; unsigned or altered ones are refused", () => {
  const db = openDb();
  const body = Buffer.from(JSON.stringify({ object: "instagram", entry: [{ id: "1784", changes: [] }] }));
  assert.equal(signatureValid(body, sign(body), secret), true);
  assert.equal(signatureValid(Buffer.from(body.toString() + " "), sign(body), secret), false);
  assert.throws(() => receiveEvent(db, body, undefined, secret), /bad signature/);
  receiveEvent(db, body, sign(body), secret);
  const [e] = pendingEvents(db);
  assert.deepEqual(e.payload, { object: "instagram", entry: [{ id: "1784", changes: [] }] });
  markProcessed(db, e.id);
  assert.deepEqual(pendingEvents(db), []);
});
