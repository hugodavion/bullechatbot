import { randomBytes } from "crypto";
import { deleteJson, listJsonIds, loadJson, saveJson } from "@/lib/storage/json-store";

const EVENTS_PREFIX = "bulle-analytics-events";
const MAX_EVENTS = 200;

// Indicative Mistral Small blended pricing in EUR per 1M tokens
const INPUT_EUR_PER_MILLION = 0.1;
const OUTPUT_EUR_PER_MILLION = 0.3;

export interface AnalyticsEvent {
  type: "chat" | "index_sync" | "feedback";
  timestamp: string;
  host?: string;
  messageLength?: number;
  pageCount?: number;
  latencyMs?: number;
  inputTokens?: number;
  outputTokens?: number;
  chunksUsed?: number;
  rating?: "up" | "down";
  pageUrl?: string;
  messagePreview?: string;
}

export interface ObservabilityMetrics {
  avgLatencyMs: number | null;
  p95LatencyMs: number | null;
  totalInputTokens: number;
  totalOutputTokens: number;
  estimatedCostEur: number;
  feedbackUp: number;
  feedbackDown: number;
  satisfactionRate: number | null;
}

export interface SiteAnalytics {
  siteKey: string;
  totalChats: number;
  totalSyncs: number;
  lastChatAt?: string;
  lastSyncAt?: string;
  observability: ObservabilityMetrics;
  events: AnalyticsEvent[];
}

function eventId(): string {
  return `${Date.now()}-${randomBytes(4).toString("hex")}`;
}

async function listSiteEventIds(siteKey: string): Promise<string[]> {
  const prefix = `${EVENTS_PREFIX}/${siteKey}`;
  const ids = await listJsonIds(prefix);
  return ids.sort();
}

/** Pure aggregation of latency, token usage, estimated cost, and feedback votes. */
export function computeObservability(
  events: AnalyticsEvent[]
): ObservabilityMetrics {
  const latencies = events
    .filter((e) => e.type === "chat" && typeof e.latencyMs === "number" && e.latencyMs >= 0)
    .map((e) => e.latencyMs as number)
    .sort((a, b) => a - b);

  const avgLatencyMs =
    latencies.length > 0
      ? Math.round(latencies.reduce((sum, v) => sum + v, 0) / latencies.length)
      : null;

  const p95LatencyMs =
    latencies.length > 0
      ? latencies[Math.min(latencies.length - 1, Math.floor(latencies.length * 0.95))]
      : null;

  let totalInputTokens = 0;
  let totalOutputTokens = 0;
  let feedbackUp = 0;
  let feedbackDown = 0;

  for (const e of events) {
    if (e.type === "chat") {
      if (typeof e.inputTokens === "number" && e.inputTokens > 0) {
        totalInputTokens += e.inputTokens;
      }
      if (typeof e.outputTokens === "number" && e.outputTokens > 0) {
        totalOutputTokens += e.outputTokens;
      }
    } else if (e.type === "feedback") {
      if (e.rating === "up") feedbackUp += 1;
      else if (e.rating === "down") feedbackDown += 1;
    }
  }

  const rawCost =
    (totalInputTokens / 1_000_000) * INPUT_EUR_PER_MILLION +
    (totalOutputTokens / 1_000_000) * OUTPUT_EUR_PER_MILLION;
  const estimatedCostEur = Math.round(rawCost * 10000) / 10000;

  const totalVotes = feedbackUp + feedbackDown;
  const satisfactionRate =
    totalVotes > 0 ? Math.round((feedbackUp / totalVotes) * 100) : null;

  return {
    avgLatencyMs,
    p95LatencyMs,
    totalInputTokens,
    totalOutputTokens,
    estimatedCostEur,
    feedbackUp,
    feedbackDown,
    satisfactionRate,
  };
}

export async function trackChat(
  siteKey: string,
  options?: {
    host?: string;
    messageLength?: number;
    latencyMs?: number;
    inputTokens?: number;
    outputTokens?: number;
    chunksUsed?: number;
  }
): Promise<void> {
  try {
    const id = eventId();
    const event: AnalyticsEvent = {
      type: "chat",
      timestamp: new Date().toISOString(),
      host: options?.host,
      messageLength: options?.messageLength,
      latencyMs: options?.latencyMs,
      inputTokens: options?.inputTokens,
      outputTokens: options?.outputTokens,
      chunksUsed: options?.chunksUsed,
    };
    await saveJson(`${EVENTS_PREFIX}/${siteKey}`, id, event);
  } catch (error) {
    console.error("[Bulle analytics] chat:", error);
  }
}

export async function trackFeedback(
  siteKey: string,
  options: {
    rating: "up" | "down";
    host?: string;
    pageUrl?: string;
    messagePreview?: string;
  }
): Promise<void> {
  try {
    const id = eventId();
    const event: AnalyticsEvent = {
      type: "feedback",
      timestamp: new Date().toISOString(),
      rating: options.rating,
      host: options.host,
      pageUrl: options.pageUrl,
      messagePreview: options.messagePreview,
    };
    await saveJson(`${EVENTS_PREFIX}/${siteKey}`, id, event);
  } catch (error) {
    console.error("[Bulle analytics] feedback:", error);
  }
}

export async function trackIndexSync(
  siteKey: string,
  options?: { host?: string; pageCount?: number }
): Promise<void> {
  try {
    const id = eventId();
    const event: AnalyticsEvent = {
      type: "index_sync",
      timestamp: new Date().toISOString(),
      host: options?.host,
      pageCount: options?.pageCount,
    };
    await saveJson(`${EVENTS_PREFIX}/${siteKey}`, id, event);
  } catch (error) {
    console.error("[Bulle analytics] sync:", error);
  }
}

export async function getSiteAnalytics(
  siteKey: string
): Promise<SiteAnalytics> {
  const eventIds = await listSiteEventIds(siteKey);
  const recentIds = eventIds.slice(-MAX_EVENTS);

  const events: AnalyticsEvent[] = [];
  for (const id of recentIds) {
    const event = await loadJson<AnalyticsEvent>(
      `${EVENTS_PREFIX}/${siteKey}`,
      id
    );
    if (event) events.push(event);
  }

  const totalChats = events.filter((e) => e.type === "chat").length;
  const totalSyncs = events.filter((e) => e.type === "index_sync").length;
  const lastChatAt = [...events]
    .reverse()
    .find((e) => e.type === "chat")?.timestamp;
  const lastSyncAt = [...events]
    .reverse()
    .find((e) => e.type === "index_sync")?.timestamp;

  return {
    siteKey,
    totalChats,
    totalSyncs,
    lastChatAt,
    lastSyncAt,
    observability: computeObservability(events),
    events,
  };
}

export async function getAnalyticsSummary(
  siteKeys: string[]
): Promise<SiteAnalytics[]> {
  return Promise.all(siteKeys.map((key) => getSiteAnalytics(key)));
}

function startOfUtcDay(): string {
  const now = new Date();
  return new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())
  ).toISOString();
}

export function countTodayEvents(
  events: AnalyticsEvent[],
  type: "chat" | "index_sync"
): number {
  const dayStart = startOfUtcDay();
  return events.filter(
    (event) => event.timestamp >= dayStart && event.type === type
  ).length;
}

export async function getTodayUsage(siteKey: string): Promise<{
  chatsToday: number;
  syncsToday: number;
}> {
  const analytics = await getSiteAnalytics(siteKey);
  return {
    chatsToday: countTodayEvents(analytics.events, "chat"),
    syncsToday: countTodayEvents(analytics.events, "index_sync"),
  };
}

export async function deleteSiteAnalytics(siteKey: string): Promise<void> {
  const ids = await listSiteEventIds(siteKey);
  await Promise.all(
    ids.map((id) => deleteJson(`${EVENTS_PREFIX}/${siteKey}`, id))
  );
}
