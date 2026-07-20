import { getDailyUsageCounts, consumeDailyQuota, secondsUntilUtcMidnight } from "@/lib/usage";
import type { SiteConfig } from "@/lib/types";

export async function getSiteUsageToday(siteKey: string): Promise<{
  chatsToday: number;
  syncsToday: number;
}> {
  return getDailyUsageCounts(siteKey);
}

/** Vérifie sans consommer (admin / overview). */
export async function checkSiteQuotas(
  site: SiteConfig,
  type: "chat" | "sync"
): Promise<{ allowed: boolean; reason?: string; retryAfterSec?: number }> {
  const quotas = site.quotas;
  if (!quotas) return { allowed: true };

  const max =
    type === "chat" ? quotas.maxChatsPerDay : quotas.maxSyncsPerDay;
  if (!max) return { allowed: true };

  const usage = await getDailyUsageCounts(site.siteKey);
  const count = type === "chat" ? usage.chatsToday : usage.syncsToday;
  if (count >= max) {
    return {
      allowed: false,
      reason:
        type === "chat"
          ? "Quota journalier de conversations atteint"
          : "Quota journalier de synchronisations atteint",
      retryAfterSec: secondsUntilUtcMidnight(),
    };
  }
  return { allowed: true };
}

/**
 * Réserve une unité de quota (incrément atomique best-effort).
 * À appeler avant le travail coûteux (chat / sync).
 */
export async function consumeSiteQuota(
  site: SiteConfig,
  type: "chat" | "sync"
): Promise<{ allowed: boolean; reason?: string; retryAfterSec?: number }> {
  const quotas = site.quotas;
  if (!quotas) return { allowed: true };

  const max =
    type === "chat" ? quotas.maxChatsPerDay : quotas.maxSyncsPerDay;
  if (!max) return { allowed: true };

  const result = await consumeDailyQuota(site.siteKey, type, max);
  if (!result.allowed) {
    return {
      allowed: false,
      reason:
        type === "chat"
          ? "Quota journalier de conversations atteint"
          : "Quota journalier de synchronisations atteint",
      retryAfterSec: secondsUntilUtcMidnight(),
    };
  }
  return { allowed: true };
}

export interface SiteAlert {
  level: "warn" | "critical";
  code: "quota_chat" | "quota_sync";
  message: string;
}

export function buildSiteAlerts(
  quotas: SiteConfig["quotas"] | null | undefined,
  chatsToday: number,
  syncsToday: number
): SiteAlert[] {
  const alerts: SiteAlert[] = [];

  const chatMax = quotas?.maxChatsPerDay;
  if (chatMax && chatMax > 0) {
    const ratio = chatsToday / chatMax;
    if (ratio >= 1) {
      alerts.push({
        level: "critical",
        code: "quota_chat",
        message: `Quota conversations atteint (${chatsToday}/${chatMax} aujourd'hui)`,
      });
    } else if (ratio >= 0.8) {
      alerts.push({
        level: "warn",
        code: "quota_chat",
        message: `Quota conversations bientôt atteint (${chatsToday}/${chatMax})`,
      });
    }
  }

  const syncMax = quotas?.maxSyncsPerDay;
  if (syncMax && syncMax > 0) {
    const ratio = syncsToday / syncMax;
    if (ratio >= 1) {
      alerts.push({
        level: "critical",
        code: "quota_sync",
        message: `Quota syncs atteint (${syncsToday}/${syncMax} aujourd'hui)`,
      });
    } else if (ratio >= 0.8) {
      alerts.push({
        level: "warn",
        code: "quota_sync",
        message: `Quota syncs bientôt atteint (${syncsToday}/${syncMax})`,
      });
    }
  }

  return alerts;
}
