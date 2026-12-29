/** For the time that an answer takes, and for clocks that do not agree */
const MARGIN_MS = 1000;

/**
 * Keeps the requests to the trade site under the limits that it announces in
 * each answer, so it never has to refuse one.
 */
export class RequestLimit {
  /** Until the first answer says the real ones */
  private rules = [{ max: 1, windowMs: 5000 }];
  /** When each request was made, the oldest first */
  private sent: number[] = [];
  private blockedUntil = 0;

  /** Milliseconds until the next request can be made */
  delay(now = Date.now()): number {
    const waits = this.rules.map(({ max, windowMs }) => {
      const recent = this.sent.filter((at) => at > now - windowMs);
      return recent.length < max
        ? 0
        : recent[recent.length - max] + windowMs - now;
    });
    return Math.max(0, this.blockedUntil - now, ...waits);
  }

  use(now = Date.now()) {
    const longest = Math.max(...this.rules.map((rule) => rule.windowMs));
    this.sent = this.sent.filter((at) => at > now - longest);
    this.sent.push(now);
  }

  update(status: number, headers: Headers, now = Date.now()) {
    const retryAfter = Number(headers.get("retry-after"));
    if (status === 429) this.block(now, retryAfter || 60);

    const names = headers.get("x-rate-limit-rules")?.split(",") ?? [];
    const read = (suffix: string) =>
      names.flatMap((name) =>
        (headers.get(`x-rate-limit-${name.trim()}${suffix}`) ?? "")
          .split(",")
          .filter(Boolean)
          .map((rule) => rule.split(":").map(Number)),
      );
    const rules = read("");
    if (!rules.length) return;
    this.rules = rules.map(([max, seconds]) => ({
      max,
      windowMs: seconds * 1000 + MARGIN_MS,
    }));
    // The site also counts what was done on its page, or before a restart.
    read("-state").forEach(([count, , blockedFor], i) => {
      const { windowMs } = this.rules[i];
      const known = this.sent.filter((at) => at > now - windowMs).length;
      for (let k = known; k < count; k++) this.sent.push(now);
      if (blockedFor > 0) this.block(now, blockedFor);
    });
  }

  private block(now: number, seconds: number) {
    this.blockedUntil = Math.max(this.blockedUntil, now + seconds * 1000);
  }
}
