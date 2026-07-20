import { loadJson, saveJson } from "@/lib/storage/json-store";
import { hasDistributedRateLimit } from "@/lib/rate-limit";

const USAGE_PREFIX = "bulle-usage";

export interface DayUsage {
  chats: number;
  syncs: number;
  updatedAt: string;
}

export function utcDayKey(date = new Date()): string {
  return date.toISOString().slice(0, 10);
}

export function secondsUntilUtcMidnight(date = new Date()): number {
  const next = Date.UTC(
    date.getUTCFullYear(),
    date.getUTCMonth(),
    date.getUTCDate() + 1
  );
  return Math.max(1, Math.ceil((next - date.getTime()) / 1000));
}

function emptyUsage(): DayUsage {
  return { chats: 0, syncs: 0, updatedAt: new Date().toISOString() };
}

async function loadDayUsage(
  siteKey: string,
  day = utcDayKey()
): Promise<DayUsage> {
  const data = await loadJson<DayUsage>(`${USAGE_PREFIX}/${siteKey}`, day);
  if (!data) return emptyUsage();
  return {
    chats: Number(data.chats) || 0,
    syncs: Number(data.syncs) || 0,
    updatedAt: data.updatedAt || new Date().toISOString(),
  };
}

async function saveDayUsage(
  siteKey: string,
  day: string,
  usage: DayUsage
): Promise<void> {
  await saveJson(`${USAGE_PREFIX}/${siteKey}`, day, {
    ...usage,
    updatedAt: new Date().toISOString(),
  });
}

async function consumeWithRedis(
  siteKey: string,
  type: "chat" | "sync",
  max: number
): Promise<{ allowed: boolean; count: number }> {
  const { Redis } = await import("@upstash/redis");
  const redis = Redis.fromEnv();
  const day = utcDayKey();
  const key = `bulle:usage:${siteKey}:${day}:${type}`;
  const count = await redis.incr(key);
  if (count === 1) {
    await redis.expire(key, 60 * 60 * 48);
  }
  if (count > max) {
    await redis.decr(key);
    return { allowed: false, count: max };
  }
  return { allowed: true, count };
}

async function readRedisCount(
  siteKey: string,
  type: "chat" | "sync"
): Promise<number | null> {
  if (!hasDistributedRateLimit()) return null;
  try {
    const { Redis } = await import("@upstash/redis");
    const redis = Redis.fromEnv();
    const key = `bulle:usage:${siteKey}:${utcDayKey()}:${type}`;
    const value = await redis.get<number | string | null>(key);
    if (value == null) return 0;
    return Number(value) || 0;
  } catch {
    return null;
  }
}

/** Incrémente le compteur journalier si sous le plafond (anti-race). */
export async function consumeDailyQuota(
  siteKey: string,
  type: "chat" | "sync",
  max: number
): Promise<{ allowed: boolean; count: number }> {
  if (max <= 0) return { allowed: true, count: 0 };

  if (hasDistributedRateLimit()) {
    try {
      return await consumeWithRedis(siteKey, type, max);
    } catch (error) {
      console.error("[Bulle usage] redis fallback blob:", error);
    }
  }

  const day = utcDayKey();
  const field = type === "chat" ? "chats" : "syncs";

  for (let attempt = 0; attempt < 5; attempt++) {
    const usage = await loadDayUsage(siteKey, day);
    const current = usage[field];
    if (current >= max) {
      return { allowed: false, count: current };
    }
    const next: DayUsage = {
      ...usage,
      [field]: current + 1,
      updatedAt: new Date().toISOString(),
    };
    await saveDayUsage(siteKey, day, next);
    // Relecture rapide pour détecter une collision grossière
    const verify = await loadDayUsage(siteKey, day);
    if (verify[field] <= max) {
      return { allowed: true, count: verify[field] };
    }
  }

  return { allowed: false, count: max };
}

export async function getDailyUsageCounts(siteKey: string): Promise<{
  chatsToday: number;
  syncsToday: number;
}> {
  const redisChats = await readRedisCount(siteKey, "chat");
  const redisSyncs = await readRedisCount(siteKey, "sync");
  if (redisChats != null && redisSyncs != null) {
    return { chatsToday: redisChats, syncsToday: redisSyncs };
  }

  const usage = await loadDayUsage(siteKey);
  return { chatsToday: usage.chats, syncsToday: usage.syncs };
}
