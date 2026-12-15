import { now } from "../clock.ts";
import { DomainError } from "../errors.ts";

/**
 * Token bucket per key (an IP or a user). `capacity` requests at once, refilled
 * at `perMinute`. In memory: one process. A shared store (Redis) replaces the
 * Map when the app runs on more than one machine.
 */
export class RateLimiter {
  private buckets = new Map<string, { tokens: number; at: number }>();
  capacity: number;
  perMinute: number;

  constructor(capacity: number, perMinute: number) {
    this.capacity = capacity;
    this.perMinute = perMinute;
  }

  take(key: string): void {
    const t = now().getTime();
    const b = this.buckets.get(key) ?? { tokens: this.capacity, at: t };
    b.tokens = Math.min(this.capacity, b.tokens + ((t - b.at) / 60_000) * this.perMinute);
    b.at = t;
    if (b.tokens < 1) {
      this.buckets.set(key, b);
      throw new DomainError("rate_limited", "slow down, try again in a minute");
    }
    b.tokens -= 1;
    this.buckets.set(key, b);
    if (this.buckets.size > 50_000) this.sweep(t);
  }

  private sweep(t: number): void {
    for (const [k, b] of this.buckets) if (t - b.at > 10 * 60_000) this.buckets.delete(k);
  }
}
