import { createHash } from "node:crypto";

const MAX_ATTEMPTS = 10;
const WINDOW_MS = 15 * 60 * 1000;

/** Limits login attempts per username. Expects usernames in lower case. */
export class LoginLimiter {
  readonly #windows = new Map<string, { endsAt: number; attempts: number }>();

  /**
   * Counts an attempt. If the limit is already reached, counts nothing and
   * returns the seconds until the window ends. Call this before the password
   * is verified, so that parallel attempts cannot pass the limit.
   */
  countAttempt(username: string): number | undefined {
    const now = Date.now();
    this.#deleteExpired(now);
    const key = toKey(username);
    const window = this.#windows.get(key);
    if (!window) {
      this.#windows.set(key, { endsAt: now + WINDOW_MS, attempts: 1 });
      return undefined;
    }
    if (window.attempts >= MAX_ATTEMPTS) {
      return Math.ceil((window.endsAt - now) / 1000);
    }
    window.attempts += 1;
    return undefined;
  }

  /** Forgets the attempts of a username. Call this after a successful login. */
  reset(username: string): void {
    this.#windows.delete(toKey(username));
  }

  #deleteExpired(now: number): void {
    for (const [key, { endsAt }] of this.#windows) {
      if (endsAt <= now) {
        this.#windows.delete(key);
      }
    }
  }
}

/** Has a fixed size, so that long made-up usernames do not fill the memory. */
function toKey(username: string): string {
  return createHash("sha256").update(username).digest("base64");
}
