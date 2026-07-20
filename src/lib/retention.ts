import { listSites } from "@/lib/sites";
import { purgeOldConversations } from "@/lib/conversations";

/** Purge RGPD des conversations selon la rétention de chaque site. */
export async function purgeExpiredConversationsForAllSites(): Promise<{
  sites: number;
  purged: number;
}> {
  const sites = await listSites();
  let purged = 0;

  for (const site of sites) {
    if (!site.logConversations) continue;
    const retention = site.conversationRetentionDays ?? 30;
    purged += await purgeOldConversations(site.siteKey, retention);
  }

  return { sites: sites.length, purged };
}
