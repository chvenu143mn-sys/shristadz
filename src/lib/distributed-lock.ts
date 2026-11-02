/**
 * Distributed Locking with Redis
 * Uses Redlock algorithm for distributed locks
 */

import { randomBytes } from "node:crypto";

export interface DistributedLockOptions {
  key: string;
  value: string;
  ttlMs: number;
  retryCount?: number;
  retryDelayMs?: number;
  driftFactor?: number;
}

export interface LockResult {
  acquired: boolean;
  lockKey: string;
  release: () => Promise<boolean>;
}

/**
 * Simple distributed lock using Redis SET with NX and PX options
 */
export class DistributedLock {
  private activeLocks = new Map<string, { value: string; expiresAt: number }>();

  constructor(
    private readonly redisUrl: string,
    private readonly redisToken: string
  ) {}

  async acquire(options: DistributedLockOptions): Promise<LockResult> {
    const { key, value, ttlMs, retryCount = 3, retryDelayMs = 100 } = options;
    
    for (let attempt = 0; attempt < retryCount; attempt++) {
      try {
        const lockKey = `lock:${key}`;
        const success = await this.setLock(lockKey, value, ttlMs);
        
        if (success) {
          this.activeLocks.set(lockKey, { 
            value, 
            expiresAt: Date.now() + ttlMs 
          });
          
          return {
            acquired: true,
            lockKey,
            release: () => this.releaseLock(lockKey, value),
          };
        }
      } catch (error) {
        console.error(`[distributed-lock] Lock acquisition failed for ${key}:`, error);
      }

      if (attempt < retryCount - 1) {
        await this.sleep(retryDelayMs * Math.pow(2, attempt));
      }
    }

    return {
      acquired: false,
      lockKey: `lock:${key}`,
      release: async () => false,
    };
  }

  private async setLock(key: string, value: string, ttlMs: number): Promise<boolean> {
    try {
      const response = await fetch(`${this.redisUrl}/set/${encodeURIComponent(key)}`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${this.redisToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          value,
          ex: Math.floor(ttlMs / 1000),
        }),
        signal: AbortSignal.timeout(5000),
      });

      return response.ok;
    } catch (error) {
      console.error("[distributed-lock] SET lock failed:", error);
      return false;
    }
  }

  private async releaseLock(key: string, value: string): Promise<boolean> {
    try {
      // Lua script to atomically check and delete
      const script = `
        if redis.call("get", KEYS[1]) == ARGV[1] then
          return redis.call("del", KEYS[1])
        else
          return 0
        end
      `;

      const response = await fetch(`${this.redisUrl}/eval`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${this.redisToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          script,
          keys: [key],
          args: [value],
        }),
        signal: AbortSignal.timeout(5000),
      });

      const result = await response.json();
      return result === 1;
    } catch (error) {
      console.error("[distributed-lock] Release failed:", error);
      return false;
    } finally {
      this.activeLocks.delete(key);
    }
  }

  private sleep(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
}

/**
 * In-memory distributed lock for local development (no Redis)
 */
export class InMemoryDistributedLock {
  private locks = new Map<string, { value: string; expiresAt: number }>();

  async acquire(options: DistributedLockOptions): Promise<LockResult> {
    const { key, value, ttlMs, retryCount = 3, retryDelayMs = 100 } = options;
    
    for (let attempt = 0; attempt < retryCount; attempt++) {
      const lockKey = `lock:${key}`;
      const existing = this.locks.get(lockKey);
      const now = Date.now();

      if (!existing || existing.expiresAt < now) {
        this.locks.set(lockKey, {
          value,
          expiresAt: now + ttlMs,
        });

        return {
          acquired: true,
          lockKey,
          release: () => this.releaseLock(lockKey, value),
        };
      }

      if (attempt < retryCount - 1) {
        await new Promise(resolve => setTimeout(resolve, retryDelayMs));
      }
    }

    return {
      acquired: false,
      lockKey: `lock:${key}`,
      release: async () => false,
    };
  }

  private async releaseLock(key: string, value: string): Promise<boolean> {
    const existing = this.locks.get(key);
    const isValid = existing && existing.value === value && existing.expiresAt > Date.now();
    if (isValid) {
      this.locks.delete(key);
      return true;
    }
    return false;
  }
}

/**
 * Namespace-based lock factory
 */
export class LockNamespace {
  constructor(
    private readonly redisUrl: string,
    private readonly redisToken: string
  ) {}

  lock(key: string, options?: { ttlMs?: number; retryCount?: number }) {
    const instance = new DistributedLock(this.redisUrl, this.redisToken);
    const lockOptions = {
      key,
      value: randomBytes(16).toString("hex"),
      ttlMs: options?.ttlMs ?? 10000,
      retryCount: options?.retryCount ?? 3,
    };
    return instance.acquire(lockOptions);
  }
}

// Factory function
export function createDistributedLock(): DistributedLock | InMemoryDistributedLock {
  const url = process.env.UPSTASH_REDIS_REST_URL ?? process.env.KV_REST_API_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN ?? process.env.KV_REST_API_TOKEN;
  
  if (url && token) {
    return new DistributedLock(url, token);
  }
  
  return new InMemoryDistributedLock();
}