export type RevocationFeed = {
  now: string;
  sessions: string[];
  users: { userId: string; minVersion: number }[];
};

/** In-memory copy of what the auth service has revoked. */
export class RevocationList {
  private revokedSessions = new Map<string, number>(); // sessionId -> when we learned it
  private minVersions = new Map<string, number>(); // userId -> lowest valid token version
  private lastUpdateAt = 0;

  apply(feed: RevocationFeed, receivedAt = Date.now()): void {
    for (const sessionId of feed.sessions) {
      this.revokedSessions.set(sessionId, receivedAt);
    }

    for (const { userId, minVersion } of feed.users) {
      const current = this.minVersions.get(userId) ?? 0;
      this.minVersions.set(userId, Math.max(current, minVersion));
    }

    this.lastUpdateAt = receivedAt;
  }

  isRevoked(sessionId: string, userId: string, tokenVersion: number): boolean {
    const minVersion = this.minVersions.get(userId) ?? 0;
    return this.revokedSessions.has(sessionId) || tokenVersion < minVersion;
  }

  /** True if we have not heard from the auth service recently. */
  isStale(maxAgeMs: number, now = Date.now()): boolean {
    return now - this.lastUpdateAt > maxAgeMs;
  }

  /** Tokens of a revoked session expire within minutes, so old entries can go. */
  prune(olderThanMs: number, now = Date.now()): void {
    for (const [sessionId, addedAt] of this.revokedSessions) {
      if (now - addedAt > olderThanMs) this.revokedSessions.delete(sessionId);
    }
  }
}
