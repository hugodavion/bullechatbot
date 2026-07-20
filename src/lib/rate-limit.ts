import { LIMITS } from "@/lib/env";

interface Bucket {
  count: number;
  resetAt: number;
}

const buckets = new Map<string, Bucket>();

// Un limiteur Upstash par nom (chat, sync, admin-login...), créé une seule fois
// et réutilisé — évite de recréer un client Redis à chaque requête.
const distributedLimiters = new Map<
  string,
  import("@upstash/ratelimit").Ratelimit | null
>();

function pruneExpired(now: number) {
  if (buckets.size < 5000) return;
  for (const [key, bucket] of buckets) {
    if (now > bucket.resetAt) buckets.delete(key);
  }
}

export function hasDistributedRateLimit(): boolean {
  return Boolean(
    process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN
  );
}

function hasUpstash(): boolean {
  return hasDistributedRateLimit();
}

async function getDistributedLimiter(
  name: string,
  limit: number,
  windowMs: number
) {
  if (distributedLimiters.has(name)) return distributedLimiters.get(name)!;
  if (!hasUpstash()) {
    distributedLimiters.set(name, null);
    return null;
  }
  const { Ratelimit } = await import("@upstash/ratelimit");
  const { Redis } = await import("@upstash/redis");
  const limiter = new Ratelimit({
    redis: Redis.fromEnv(),
    limiter: Ratelimit.slidingWindow(
      limit,
      `${Math.ceil(windowMs / 1000)} s`
    ),
    prefix: `bulle:${name}`,
  });
  distributedLimiters.set(name, limiter);
  return limiter;
}

export function getRequestClientId(req: Request, siteKey: string): string {
  const forwarded = req.headers.get("x-forwarded-for");
  const ip = forwarded?.split(",")[0]?.trim() ?? "unknown";
  return `${siteKey}:${ip}`;
}

function checkRateLimitMemory(
  key: string,
  limit: number,
  windowMs: number
): { allowed: boolean; retryAfterSec?: number } {
  const now = Date.now();
  pruneExpired(now);

  const bucket = buckets.get(key);
  if (!bucket || now > bucket.resetAt) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return { allowed: true };
  }

  if (bucket.count >= limit) {
    return {
      allowed: false,
      retryAfterSec: Math.max(1, Math.ceil((bucket.resetAt - now) / 1000)),
    };
  }

  bucket.count += 1;
  return { allowed: true };
}

async function checkRateLimitDistributed(
  limiter: import("@upstash/ratelimit").Ratelimit,
  key: string
): Promise<{ allowed: boolean; retryAfterSec?: number }> {
  const result = await limiter.limit(key);
  if (result.success) return { allowed: true };
  return {
    allowed: false,
    retryAfterSec: Math.max(
      1,
      Math.ceil((result.reset - Date.now()) / 1000)
    ),
  };
}

let warnedMemoryFallback = false;
function warnMemoryFallbackOnce() {
  if (warnedMemoryFallback || hasUpstash()) return;
  if (process.env.NODE_ENV === "production") {
    console.warn(
      "[Bulle] UPSTASH_REDIS_REST_* absent — rate limit mémoire par instance (non partagé entre instances Vercel)"
    );
  }
  warnedMemoryFallback = true;
}

export async function checkChatRateLimit(clientId: string) {
  const limiter = await getDistributedLimiter(
    "chat",
    LIMITS.chatRateLimit,
    LIMITS.chatRateWindowMs
  );
  if (limiter) return checkRateLimitDistributed(limiter, clientId);
  warnMemoryFallbackOnce();
  return checkRateLimitMemory(
    `chat:${clientId}`,
    LIMITS.chatRateLimit,
    LIMITS.chatRateWindowMs
  );
}

export async function checkSyncRateLimit(clientId: string) {
  const limiter = await getDistributedLimiter(
    "sync",
    LIMITS.syncRateLimit,
    LIMITS.syncRateWindowMs
  );
  if (limiter) return checkRateLimitDistributed(limiter, clientId);
  warnMemoryFallbackOnce();
  return checkRateLimitMemory(
    `sync:${clientId}`,
    LIMITS.syncRateLimit,
    LIMITS.syncRateWindowMs
  );
}

export async function checkAdminLoginRateLimit(clientId: string) {
  const limiter = await getDistributedLimiter(
    "admin-login",
    LIMITS.adminLoginRateLimit,
    LIMITS.adminLoginRateWindowMs
  );
  if (limiter) return checkRateLimitDistributed(limiter, clientId);
  warnMemoryFallbackOnce();
  return checkRateLimitMemory(
    `admin-login:${clientId}`,
    LIMITS.adminLoginRateLimit,
    LIMITS.adminLoginRateWindowMs
  );
}

// Sync helper for tests
export function checkRateLimit(
  key: string,
  limit: number,
  windowMs: number
): { allowed: boolean; retryAfterSec?: number } {
  return checkRateLimitMemory(key, limit, windowMs);
}
