import { deleteSiteAnalytics } from "@/lib/analytics";
import { deleteConversationLogs } from "@/lib/conversations";
import { deleteIndexesForSite } from "@/lib/index/store";
import { deleteJson, listJsonIds } from "@/lib/storage/json-store";

async function deletePrefix(prefix: string): Promise<number> {
  const ids = await listJsonIds(prefix);
  await Promise.all(ids.map((id) => deleteJson(prefix, id)));
  return ids.length;
}

/** Nettoie analytics, index, conversations, ops-errors et usage d'un site. */
export async function cascadeDeleteSiteData(siteKey: string): Promise<{
  analytics: boolean;
  conversations: number;
  indexes: number;
  opsErrors: number;
  usage: number;
}> {
  await deleteSiteAnalytics(siteKey);
  const conversations = await deleteConversationLogs(siteKey);
  const indexes = await deleteIndexesForSite(siteKey);
  const opsErrors = await deletePrefix(`bulle-ops-errors/${siteKey}`);
  const usage = await deletePrefix(`bulle-usage/${siteKey}`);

  return {
    analytics: true,
    conversations,
    indexes,
    opsErrors,
    usage,
  };
}
