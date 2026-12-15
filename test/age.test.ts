import { test } from "node:test";
import assert from "node:assert/strict";
import { ageOn, isBirthday, parseBirthday } from "../src/services/age.ts";
import { setClock } from "../src/clock.ts";

test("age in years and months", () => {
  const on = new Date("2026-12-15T12:00:00Z");
  assert.deepEqual(ageOn("2020-06-15", on), { years: 6, months: 6 });
  assert.deepEqual(ageOn("2020-12-16", on), { years: 5, months: 11 });
  assert.deepEqual(ageOn("2026-12-01", on), { years: 0, months: 0 });
});

test("birthday validation", (t) => {
  t.after(() => setClock(null));
  setClock(new Date("2026-12-15T00:00:00Z"));
  assert.equal(parseBirthday("2020-02-29"), "2020-02-29");
  assert.throws(() => parseBirthday("2021-02-29"), /real date/);
  assert.throws(() => parseBirthday("2027-01-01"), /future/);
  assert.throws(() => parseBirthday("12/01/2020"), /YYYY-MM-DD/);
});

test("leap-day birthdays are celebrated on Feb 28 in common years", () => {
  assert.equal(isBirthday("2020-02-29", new Date("2025-02-28T10:00:00Z")), true);
  assert.equal(isBirthday("2020-02-29", new Date("2028-02-28T10:00:00Z")), false);
  assert.equal(isBirthday("2019-07-04", new Date("2026-07-04T10:00:00Z")), true);
});
