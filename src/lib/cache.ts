import { RedisRESTStore } from "./rate-limit-store";

export interface CacheEntry<T> {
  data: T;
  expiresAt: number;
  tags: string[];
}

export interface CacheOptions {
  ttlSeconds: number;
  tags: string[];
  staleWhileRevalidate?: number;
}

const DEFAULT_TTL = 300; // 5 minutes
const MAX_CACHE_ENTRIES = 10000;

class LRUCache<T = unknown> {
  private cache = new Map<string, CacheEntry<T>>();
  private maxSize = MAX_CACHE_ENTRIES;

  get(key: string): T | null {
    const entry = this.cache.get(key);
    if (!entry) return null;
    
    if (Date.now() > entry.expiresAt) {
      this.cache.delete(key);
      return null;
    }
    
    return entry.data;
  }

  set(key: string, data: T, ttlSeconds: number, tags: string[] = []): void {
    const expiresAt = Date.now() + (ttlSeconds * 1000);
    
    if (this.cache.size >= this.maxSize) {
      const firstKey = this.cache.keys().next().value;
      if (firstKey !== undefined) {
        this.cache.delete(firstKey);
      }
    }
    
    this.cache.set(key, { data, expiresAt, tags });
  }

  del(key: string): void {
    this.cache.delete(key);
  }

  clear(): void {
    this.cache.clear();
  }

  getByTag(tag: string): string[] {
    const keys: string[] = [];
    for (const [key, entry] of this.cache) {
      if (entry.tags.includes(tag)) {
        keys.push(key);
      }
    }
    return keys;
  }

  deleteByTag(tag: string): void {
    const keys = this.getByTag(tag);
    for (const key of keys) {
      this.cache.delete(key);
    }
  }
}

class RedisCache {
  private memoryCache = new LRUCache<unknown>();
  private redisStore: RedisRESTStore | null = null;
  private useRedis = false;

  constructor() {
    const url = process.env.UPSTASH_REDIS_REST_URL ?? process.env.KV_REST_API_URL;
    const token = process.env.UPSTASH_REDIS_REST_TOKEN ?? process.env.KV_REST_API_TOKEN;
    
    if (url && token) {
      this.redisStore = new RedisRESTStore(url, token);
      this.useRedis = true;
    }
  }

  async get<T>(key: string): Promise<T | null> {
    // Try memory cache first
    const memoryValue = this.memoryCache.get(key) as T | null;
    if (memoryValue !== null) {
      return memoryValue;
    }

    // Try Redis if available
    if (this.redisStore && this.useRedis) {
      try {
        const res = await fetch(`${this.redisStore["url"]}/get/${encodeURIComponent(key)}`, {
          headers: {
            Authorization: `Bearer ${this.redisStore["token"]}`,
          },
          signal: AbortSignal.timeout(2500),
        });
        
        if (res.ok) {
          const entry = (await res.json()) as CacheEntry<T> | null;
          if (entry && Date.now() < entry.expiresAt) {
            // Back to memory cache for faster access
            this.memoryCache.set(key, entry.data, entry.expiresAt, entry.tags);
            return entry.data;
          }
        }
      } catch (error) {
        console.error(`[cache] Redis get failed for key ${key}:`, error);
      }
    }

    return null;
  }

  async set<T>(key: string, data: T, options: CacheOptions): Promise<void> {
    const entry: CacheEntry<T> = {
      data,
      expiresAt: Date.now() + (options.ttlSeconds * 1000),
      tags: options.tags,
    };

    // Always set in memory cache
    this.memoryCache.set(key, data, options.ttlSeconds, options.tags);

    // Set in Redis if available
    if (this.redisStore && this.useRedis) {
      try {
        const res = await fetch(`${this.redisStore["url"]}/set/${encodeURIComponent(key)}`, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${this.redisStore["token"]}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify(entry),
          signal: AbortSignal.timeout(2500),
        });

        if (!res.ok) {
          console.warn(`[cache] Redis set failed for key ${key}:`, res.status);
        }
      } catch (error) {
        console.error(`[cache] Redis set failed for key ${key}:`, error);
      }
    }
  }

  async del(key: string): Promise<void> {
    this.memoryCache.del(key);
    
    if (this.redisStore && this.useRedis) {
      try {
        await fetch(`${this.redisStore["url"]}/del/${encodeURIComponent(key)}`, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${this.redisStore["token"]}`,
          },
          signal: AbortSignal.timeout(2500),
        });
      } catch (error) {
        console.error(`[cache] Redis del failed for key ${key}:`, error);
      }
    }
  }

  async delByTag(tag: string): Promise<string[]> {
    const memoryKeys = [...this.memoryCache.getByTag(tag)];
    this.memoryCache.deleteByTag(tag);
    
    const allKeys: string[] = memoryKeys;
    
    if (this.redisStore && this.useRedis) {
      try {
        // For Redis, we'd need to scan and delete by tag
        // This is a simplified version - in production you'd use Redis tags
        console.warn(`[cache] Redis tag-based deletion not fully implemented for ${tag}`);
      } catch (error) {
        console.error(`[cache] Redis delByTag failed for ${tag}:`, error);
      }
    }
    
    for (const key of memoryKeys) {
      this.memoryCache.del(key);
    }
    
    return allKeys;
  }

  getMemoryStats(): { size: number; maxSize: number } {
    return { size: this.memoryCache["cache"].size, maxSize: this.memoryCache["maxSize"] };
  }
}

// Global cache instance
export const cache = new RedisCache();

// Cache keys namespace
export const CacheKey = {
  user: (userId: string) => `user:${userId}`,
  feed: (cursor: string) => `feed:${cursor}`,
  video: (videoId: string) => `video:${videoId}`,
  category: (categoryId: string) => `category:${categoryId}`,
  brand: (brandId: string) => `brand:${brandId}`,
  deal: (dealId: string) => `deal:${dealId}`,
  trending: (timeframe: string) => `trending:${timeframe}`,
};

// Tag namespaces
export const CacheTag = {
  USER: "user",
  VIDEO: "video",
  FEED: "feed",
  CATEGORY: "category",
  BRAND: "brand",
  DEAL: "deal",
  TRENDING: "trending",
};

// Helper functions
export async function cached<T>(
  key: string,
  fetcher: () => Promise<T>,
  options: CacheOptions
): Promise<T> {
  const cached = await cache.get<T>(key);
  if (cached !== null) {
    return cached as T;
  }

  const data = await fetcher();
  await cache.set(key, data, options);
  return data;
}

export async function revalidate<T>(
  key: string,
  fetcher: () => Promise<T>,
  options: CacheOptions
): Promise<T> {
  const data = await fetcher();
  await cache.set(key, data, options);
  return data;
}

export async function invalidateTag(tag: string): Promise<string[]> {
  return cache.delByTag(tag);
}

// Middleware cache helper
export function withCache<T>(key: string | ((...args: unknown[]) => string), ttlSeconds: number, tags: string[] = []) {
  return function (target: unknown, propertyKey: string, descriptor: PropertyDescriptor) {
    const originalMethod = descriptor.value;
    
    descriptor.value = async function (...args: unknown[]): Promise<T> {
      const cacheKey = typeof key === "function" ? key(...args) : key;
      
      const cached = await cache.get(cacheKey);
      if (cached !== null) {
        return cached as T;
      }

      const result = await originalMethod.apply(this, args);
      await cache.set(cacheKey, result, { ttlSeconds, tags });
      return result;
    };

    return descriptor;
  };
}