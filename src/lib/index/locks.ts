import { randomBytes } from "crypto";
import { hasDistributedRateLimit } from "@/lib/rate-limit";
import { loadJson, saveJson, deleteJson } from "@/lib/storage/json-store";

const memoryLocks = new Set<string>();
const LOCK_TTL_SEC = 120;
const LOCK_PREFIX = "bulle-index-locks";

interface BlobLock {
  owner: string;
  expiresAt: string;
}

function lockOwner(): string {
  return `${process.env.VERCEL_REGION ?? "local"}-${process.pid}-${randomBytes(4).toString("hex")}`;
}

async function acquireRedisLock(indexKey: string): Promise<boolean> {
  const { Redis } = await import("@upstash/redis");
  const redis = Redis.fromEnv();
  const key = `bulle:index-lock:${indexKey}`;
  const result = await redis.set(key, lockOwner(), {
    nx: true,
    ex: LOCK_TTL_SEC,
  });
  return result === "OK";
}

async function releaseRedisLock(indexKey: string): Promise<void> {
  const { Redis } = await import("@upstash/redis");
  const redis = Redis.fromEnv();
  await redis.del(`bulle:index-lock:${indexKey}`);
}

async function acquireBlobLock(indexKey: string): Promise<boolean> {
  const now = Date.now();
  const existing = await loadJson<BlobLock>(LOCK_PREFIX, indexKey);
  if (existing && new Date(existing.expiresAt).getTime() > now) {
    return false;
  }
  const owner = lockOwner();
  const lock: BlobLock = {
    owner,
    expiresAt: new Date(now + LOCK_TTL_SEC * 1000).toISOString(),
  };
  await saveJson(LOCK_PREFIX, indexKey, lock);
  const verify = await loadJson<BlobLock>(LOCK_PREFIX, indexKey);
  return verify?.owner === owner;
}

async function releaseBlobLock(indexKey: string): Promise<void> {
  await deleteJson(LOCK_PREFIX, indexKey);
}

/** Lock distribué (Upstash) ou Blob / mémoire en secours. */
export async function acquireIndexLock(indexKey: string): Promise<boolean> {
  if (memoryLocks.has(indexKey)) return false;

  if (hasDistributedRateLimit()) {
    try {
      const ok = await acquireRedisLock(indexKey);
      if (ok) memoryLocks.add(indexKey);
      return ok;
    } catch (error) {
      console.error("[Bulle index-lock] redis fallback:", error);
    }
  }

  try {
    const ok = await acquireBlobLock(indexKey);
    if (ok) memoryLocks.add(indexKey);
    return ok;
  } catch (error) {
    console.error("[Bulle index-lock] blob fallback memory:", error);
  }

  memoryLocks.add(indexKey);
  return true;
}

export async function releaseIndexLock(indexKey: string): Promise<void> {
  memoryLocks.delete(indexKey);

  if (hasDistributedRateLimit()) {
    try {
      await releaseRedisLock(indexKey);
      return;
    } catch (error) {
      console.error("[Bulle index-lock] redis release:", error);
    }
  }

  try {
    await releaseBlobLock(indexKey);
  } catch (error) {
    console.error("[Bulle index-lock] blob release:", error);
  }
}
