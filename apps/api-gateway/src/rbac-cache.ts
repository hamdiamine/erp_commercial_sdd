import { Redis } from "ioredis";

export interface CachedUserPermissions {
  is_active: boolean;
  permissions: string[];
}

export interface RbacCache {
  get(key: string): Promise<CachedUserPermissions | null>;
  set(key: string, value: CachedUserPermissions, ttlSeconds: number): Promise<void>;
  del(key: string): Promise<void>;
  disconnect?(): Promise<void>;
}

export function buildRbacCacheKey(tenantId: string, userId: string): string {
  return `perms:${tenantId}:${userId}`;
}

export class RedisRbacCache implements RbacCache {
  private readonly redis: Redis;

  constructor(redisUrl: string) {
    this.redis = new Redis(redisUrl, {
      lazyConnect: true,
      maxRetriesPerRequest: 2
    });
  }

  async get(key: string): Promise<CachedUserPermissions | null> {
    const raw = await this.redis.get(key);
    if (!raw) return null;
    try {
      const parsed = JSON.parse(raw) as unknown;
      if (
        typeof parsed === "object" &&
        parsed !== null &&
        "is_active" in parsed &&
        "permissions" in parsed &&
        typeof (parsed as { is_active: unknown }).is_active === "boolean" &&
        Array.isArray((parsed as { permissions: unknown }).permissions)
      ) {
        return {
          is_active: (parsed as { is_active: boolean }).is_active,
          permissions: (parsed as { permissions: unknown[] }).permissions.filter(
            (p): p is string => typeof p === "string"
          )
        };
      }
      return null;
    } catch {
      return null;
    }
  }

  async set(key: string, value: CachedUserPermissions, ttlSeconds: number): Promise<void> {
    await this.redis.set(key, JSON.stringify(value), "EX", ttlSeconds);
  }

  async del(key: string): Promise<void> {
    await this.redis.del(key);
  }

  async disconnect(): Promise<void> {
    await this.redis.quit();
  }
}

export class InMemoryRbacCache implements RbacCache {
  private readonly store = new Map<string, { value: CachedUserPermissions; expiresAt: number }>();

  async get(key: string): Promise<CachedUserPermissions | null> {
    const entry = this.store.get(key);
    if (!entry) return null;
    if (Date.now() >= entry.expiresAt) {
      this.store.delete(key);
      return null;
    }
    return entry.value;
  }

  async set(key: string, value: CachedUserPermissions, ttlSeconds: number): Promise<void> {
    this.store.set(key, {
      value,
      expiresAt: Date.now() + ttlSeconds * 1000
    });
  }

  async del(key: string): Promise<void> {
    this.store.delete(key);
  }

  has(key: string): boolean {
    const entry = this.store.get(key);
    if (!entry) return false;
    if (Date.now() >= entry.expiresAt) {
      this.store.delete(key);
      return false;
    }
    return true;
  }
}
