function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function withTimeout(promise, ms) {
  let timer;
  return Promise.race([
    promise,
    new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error("DM timeout")), ms);
    }),
  ]).finally(() => clearTimeout(timer));
}

const BLOCKED_DM_CODES = new Set([50007, 50278]);

/**
 * Concurrent DM queue with N parallel workers.
 *
 * Workers pull from a shared queue and each respect their own intervalMs
 * spacing, so effective throughput ~= concurrency / intervalMs DMs per second.
 *
 * Rate-limit (429) responses trigger per-worker back-off using the
 * Retry-After header from Discord.
 */
export class DmQueue {
  constructor(client, options = {}) {
    this.client = client;
    this.intervalMs = options.intervalMs ?? 250;
    this.concurrency = options.concurrency ?? 5;
    this.maxRetries = options.maxRetries ?? 3;
    this.cacheTtlMs = options.cacheTtlMs ?? 6 * 60 * 60 * 1000;

    /** @type {{ userId: string, payload: any, attempt: number }[]} */
    this.queue = [];
    this.activeWorkers = 0;
    this.userCache = new Map();

    // Stats
    this.sentCount = 0;
    this.failCount = 0;
    this.blockedCount = 0;
    this.outcomes = new Map();
    this.batchStartedAt = null;
    this.batchSize = 0;

    // Resolve waiters when the current batch finishes (set by flush())
    this._flushResolvers = [];
    // Interval for progress logging
    this._progressInterval = null;
  }

  /**
   * Add a DM to the queue. Workers are spawned automatically up to
   * `this.concurrency`.
   */
  enqueue(userId, payload) {
    this._ensureBatchInitialized(1);
    this.queue.push({ userId, payload, attempt: 0 });
    this._spawnWorkers();
  }

  /**
   * Enqueue multiple DMs at once, then start workers.
   * Preferred over calling enqueue() in a loop so that batch stats
   * reflect the true total and workers can divide work evenly.
   */
  enqueueBatch(items) {
    if (!items || items.length === 0) return;
    this._ensureBatchInitialized(items.length);
    for (const { userId, payload } of items) {
      this.queue.push({ userId, payload, attempt: 0 });
    }
    this._spawnWorkers();
  }

  /**
   * Returns a promise that resolves once the queue is fully drained
   * and all workers have exited, providing per-user delivery outcomes.
   */
  flush() {
    if (this.queue.length === 0 && this.activeWorkers === 0) {
      return Promise.resolve({
        sent: this.sentCount,
        failed: this.failCount,
        blocked: this.blockedCount,
        outcomes: new Map(this.outcomes),
      });
    }
    return new Promise((resolve) => {
      this._flushResolvers.push(resolve);
    });
  }

  _ensureBatchInitialized(addedCount) {
    if (this.batchStartedAt === null) {
      this.batchStartedAt = Date.now();
      this.batchSize = addedCount;
      this.sentCount = 0;
      this.failCount = 0;
      this.blockedCount = 0;
      this.outcomes = new Map();
      console.log(
        `[DM] Batch starting: total=${this.batchSize} workers=${Math.min(this.concurrency, this.batchSize)}`,
      );
      this._progressInterval = setInterval(() => this._logProgress(), 5000);
    } else {
      this.batchSize += addedCount;
    }
  }

  /** Spawn workers up to the concurrency cap. */
  _spawnWorkers() {
    while (this.activeWorkers < this.concurrency && this.queue.length > 0) {
      this.activeWorkers += 1;
      void this._worker();
    }
  }

  /** Single worker loop - pulls items until the queue is empty. */
  async _worker() {
    try {
      while (this.queue.length > 0) {
        const item = this.queue.shift();
        if (!item) break;
        try {
          await this._send(item);
        } catch (error) {
          this.failCount += 1;
          this.outcomes.set(item.userId, "failed");
          console.warn(
            `[DM] Unexpected error: user=${item.userId} error=${error?.message ?? error}`,
          );
        }
        await sleep(this.intervalMs);
      }
    } finally {
      this.activeWorkers -= 1;
      if (this.activeWorkers === 0) {
        this._finishBatch();
      }
    }
  }

  async _send(item) {
    let user;
    try {
      user = await withTimeout(this.resolveUser(item.userId), 10_000);
    } catch (error) {
      this.failCount += 1;
      this.outcomes.set(item.userId, "failed");
      console.warn(
        `[DM] Resolve failed: user=${item.userId} error=${error?.message ?? error}`,
      );
      return;
    }
    try {
      await withTimeout(user.send(item.payload), 10_000);
      this.sentCount += 1;
      this.outcomes.set(item.userId, "sent");
    } catch (error) {
      const isRateLimit =
        error?.name === "RateLimitError" ||
        error?.constructor?.name === "RateLimitError" ||
        error?.status === 429;
      if (isRateLimit) {
        const retryAfterMs =
          error.timeToReset ??
          (error.retryAfter ? error.retryAfter * 1000 : 1000);
        console.warn(
          `[DM] Rate-limited: retryAfter=${retryAfterMs}ms pending=${this.queue.length}`,
        );
        await sleep(retryAfterMs);
        this.queue.push(item);
        return;
      }

      const isTransient =
        error?.status >= 500 ||
        error?.code === "ECONNRESET" ||
        error?.code === "ETIMEDOUT" ||
        error?.message === "DM timeout";
      if (isTransient && item.attempt < this.maxRetries) {
        item.attempt += 1;
        const backoff = this.intervalMs * Math.pow(2, item.attempt);
        console.warn(
          `[DM] Retrying: user=${item.userId} attempt=${item.attempt}/${this.maxRetries}`,
        );
        await sleep(backoff);
        this.queue.push(item);
        return;
      }

      if (BLOCKED_DM_CODES.has(error?.code)) {
        this.blockedCount += 1;
        this.outcomes.set(item.userId, "blocked");
      } else {
        this.failCount += 1;
        this.outcomes.set(item.userId, "failed");
        console.warn(
          `[DM] Failed: user=${item.userId} code=${error?.code ?? "?"} error=${error?.message ?? error}`,
        );
      }
    }
  }

  _logProgress() {
    if (this.batchStartedAt === null) return;
    const elapsed = ((Date.now() - this.batchStartedAt) / 1000).toFixed(1);
    const pending = this.queue.length;
    console.log(
      `[DM] Progress: sent=${this.sentCount} failed=${this.failCount} blocked=${this.blockedCount} pending=${pending} elapsed=${elapsed}s`,
    );
  }

  _finishBatch() {
    if (this._progressInterval) {
      clearInterval(this._progressInterval);
      this._progressInterval = null;
    }
    if (this.batchStartedAt === null) return;
    const elapsed = ((Date.now() - this.batchStartedAt) / 1000).toFixed(1);
    console.log(
      `[DM] Batch complete: sent=${this.sentCount} failed=${this.failCount} blocked=${this.blockedCount} total=${this.batchSize} elapsed=${elapsed}s`,
    );
    const result = {
      sent: this.sentCount,
      failed: this.failCount,
      blocked: this.blockedCount,
      outcomes: new Map(this.outcomes),
    };
    this.batchStartedAt = null;
    const resolvers = this._flushResolvers.splice(0);
    for (const resolve of resolvers) {
      resolve(result);
    }
  }

  async resolveUser(userId) {
    const now = Date.now();
    if (this.userCache.size > 500) {
      for (const [key, entry] of this.userCache.entries()) {
        if (now - entry.lastUsed >= this.cacheTtlMs) {
          this.userCache.delete(key);
        }
      }
    }

    const cached = this.userCache.get(userId);
    if (cached && now - cached.lastUsed < this.cacheTtlMs) {
      cached.lastUsed = now;
      return cached.user;
    }

    const fromDiscord = this.client.users.cache.get(userId);
    if (fromDiscord) {
      this.userCache.set(userId, { user: fromDiscord, lastUsed: now });
      return fromDiscord;
    }

    const fetched = await this.client.users.fetch(userId);
    this.userCache.set(userId, { user: fetched, lastUsed: now });
    return fetched;
  }
}
