function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function withTimeout(promise, ms) {
  return Promise.race([
    promise,
    new Promise((_, reject) => setTimeout(() => reject(new Error("DM timeout")), ms)),
  ]);
}

/**
 * Concurrent DM queue with N parallel workers.
 *
 * Workers pull from a shared queue and each respect their own intervalMs
 * spacing, so effective throughput ≈ concurrency / intervalMs DMs per second.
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
    this.batchStartedAt = null;
    this.batchSize = 0;

    // Resolve when the current batch finishes (set by flush())
    this._flushResolve = null;
    // Interval for progress logging
    this._progressInterval = null;
  }

  /**
   * Add a DM to the queue. Workers are spawned automatically up to
   * `this.concurrency`.
   */
  enqueue(userId, payload) {
    this.queue.push({ userId, payload, attempt: 0 });
    this._spawnWorkers();
  }

  /**
   * Enqueue multiple DMs at once, then start workers.
   * Preferred over calling enqueue() in a loop so that batch stats
   * reflect the true total and workers can divide work evenly.
   */
  enqueueBatch(items) {
    for (const { userId, payload } of items) {
      this.queue.push({ userId, payload, attempt: 0 });
    }
    this._spawnWorkers();
  }

  /**
   * Returns a promise that resolves once the queue is fully drained
   * and all workers have exited.  Useful for callers that want to
   * know when the batch is done (e.g. for logging).
   */
  flush() {
    if (this.queue.length === 0 && this.activeWorkers === 0) {
      return Promise.resolve();
    }
    return new Promise((resolve) => {
      this._flushResolve = resolve;
    });
  }

  /** Spawn workers up to the concurrency cap. */
  _spawnWorkers() {
    while (this.activeWorkers < this.concurrency && this.queue.length > 0) {
      this.activeWorkers += 1;
      if (this.batchStartedAt === null) {
        this.batchStartedAt = Date.now();
        this.batchSize = this.queue.length;
        this.sentCount = 0;
        this.failCount = 0;
        this.blockedCount = 0;
        console.log(
          `[DM] Batch starting: total=${this.batchSize} workers=${Math.min(this.concurrency, this.batchSize)}`,
        );
        // Log progress every 5 seconds while the batch is running
        this._progressInterval = setInterval(() => this._logProgress(), 5000);
      }
      void this._worker();
    }
  }

  /** Single worker loop – pulls items until the queue is empty. */
  async _worker() {
    try {
      while (this.queue.length > 0) {
        const item = this.queue.shift();
        if (!item) break; // race guard
        try {
          await this._send(item);
        } catch (error) {
          // Catch-all so the worker never dies unexpectedly
          this.failCount += 1;
          console.warn(
            `[DM] Unexpected error: user=${item.userId} error=${error?.message ?? error}`,
          );
        }
        await sleep(this.intervalMs);
      }
    } finally {
      this.activeWorkers -= 1;
      // When last worker exits, finalize batch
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
      console.warn(
        `[DM] Resolve failed: user=${item.userId} error=${error?.message ?? error}`,
      );
      return;
    }
    try {
      await withTimeout(user.send(item.payload), 10_000);
      this.sentCount += 1;
    } catch (error) {
      // Handle Discord rate-limit errors.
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

      // Retry transient errors (5xx, network)
      const isTransient =
        error?.status >= 500 ||
        error?.code === "ECONNRESET" ||
        error?.code === "ETIMEDOUT";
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

      // 50007 = Cannot send messages to this user (DMs disabled / no mutual server)
      if (error?.code === 50007) {
        this.blockedCount += 1;
      } else {
        this.failCount += 1;
        console.warn(
          `[DM] Failed: user=${item.userId} code=${error?.code ?? "?"} error=${error?.message ?? error}`,
        );
      }
    }
  }

  _logProgress() {
    if (this.batchStartedAt === null) return;
    const elapsed = ((Date.now() - this.batchStartedAt) / 1000).toFixed(1);
    const done = this.sentCount + this.failCount + this.blockedCount;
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
    this.batchStartedAt = null;
    if (this._flushResolve) {
      this._flushResolve();
      this._flushResolve = null;
    }
  }

  async resolveUser(userId) {
    const now = Date.now();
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
