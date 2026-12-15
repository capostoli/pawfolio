/** One place for "now", so tests can fix time (birthdays, token expiry, feeds). */
let fixed: Date | null = null;

export function now(): Date {
  return fixed ? new Date(fixed.getTime()) : new Date();
}

export function nowIso(): string {
  return now().toISOString();
}

export function setClock(date: Date | null): void {
  fixed = date;
}

export function advanceClock(ms: number): void {
  fixed = new Date(now().getTime() + ms);
}
