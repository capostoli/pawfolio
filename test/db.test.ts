import { test } from "node:test";
import assert from "node:assert/strict";
import { openDb, transaction } from "../src/db.ts";

test("transactions nest and roll back as a unit", () => {
  const db = openDb();
  db.exec("CREATE TABLE t (x INTEGER)");
  transaction(db, () => {
    db.exec("INSERT INTO t VALUES (1)");
    assert.throws(() =>
      transaction(db, () => {
        db.exec("INSERT INTO t VALUES (2)");
        throw new Error("inner");
      }),
    );
  });
  assert.deepEqual((db.prepare("SELECT x FROM t").all() as { x: number }[]).map((r) => r.x), [1]);
  assert.throws(() =>
    transaction(db, () => {
      transaction(db, () => db.exec("INSERT INTO t VALUES (3)"));
      throw new Error("outer");
    }),
  );
  assert.deepEqual((db.prepare("SELECT x FROM t").all() as { x: number }[]).map((r) => r.x), [1]);
});
