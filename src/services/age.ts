import { now } from "../clock.ts";
import { DomainError } from "../errors.ts";

export interface Age {
  years: number;
  months: number;
}

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

/** Parses YYYY-MM-DD and rejects impossible or future dates. */
export function parseBirthday(value: string): string {
  const m = DATE_RE.exec(value);
  if (!m) throw new DomainError("invalid", "birthday must be YYYY-MM-DD");
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const date = new Date(Date.UTC(y, mo - 1, d));
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== mo - 1 || date.getUTCDate() !== d) {
    throw new DomainError("invalid", "birthday is not a real date");
  }
  if (date.getTime() > now().getTime()) throw new DomainError("invalid", "birthday is in the future");
  return value;
}

/** Age in whole years and months, in UTC. */
export function ageOn(birthday: string, on: Date = now()): Age {
  const [y, m, d] = birthday.split("-").map(Number);
  let months = (on.getUTCFullYear() - y) * 12 + (on.getUTCMonth() + 1 - m);
  if (on.getUTCDate() < d) months -= 1;
  months = Math.max(0, months);
  return { years: Math.floor(months / 12), months: months % 12 };
}

/** True on the pet's birthday. Feb 29 birthdays count on Feb 28 in other years. */
export function isBirthday(birthday: string, on: Date = now()): boolean {
  const [, m, d] = birthday.split("-").map(Number);
  const om = on.getUTCMonth() + 1;
  const od = on.getUTCDate();
  if (m === om && d === od) return true;
  const leap = (yr: number) => (yr % 4 === 0 && yr % 100 !== 0) || yr % 400 === 0;
  return m === 2 && d === 29 && om === 2 && od === 28 && !leap(on.getUTCFullYear());
}
