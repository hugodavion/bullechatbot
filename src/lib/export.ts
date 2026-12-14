import type { AnalyticsEvent, SiteAnalytics } from "@/lib/analytics";
import type { ConversationLog } from "@/lib/types";

const UTF8_BOM = "\uFEFF";

/**
 * Escape a value for RFC 4180 CSV and neutralize spreadsheet formula injection
 * (cells starting with =, +, -, @, tab, or CR).
 */
export function escapeCsvCell(value: unknown): string {
  if (value === null || value === undefined) return "";
  let str = String(value);
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/** Build a UTF-8 BOM CSV of user thumbs up/down feedback events. */
export function buildFeedbackCsv(
  siteKey: string,
  events: AnalyticsEvent[]
): string {
  const header = [
    "timestamp",
    "siteKey",
    "rating",
    "host",
    "pageUrl",
    "messagePreview",
  ].join(",");

  const rows = events
    .filter((e) => e.type === "feedback")
    .map((e) =>
      [
        e.timestamp,
        siteKey,
        e.rating ?? "",
        e.host ?? "",
        e.pageUrl ?? "",
        e.messagePreview ?? "",
      ]
        .map(escapeCsvCell)
        .join(",")
    );

  return UTF8_BOM + [header, ...rows].join("\r\n") + "\r\n";
}

/** Build a UTF-8 BOM CSV flattening all logged conversation messages. */
export function buildConversationsCsv(
  siteKey: string,
  logs: ConversationLog[]
): string {
  const header = [
    "siteKey",
    "sessionId",
    "timestamp",
    "role",
    "host",
    "pageUrl",
    "content",
  ].join(",");

  const rows: string[] = [];
  for (const log of logs) {
    for (const entry of log.entries) {
      rows.push(
        [
          siteKey,
          log.sessionId,
          entry.at,
          entry.role,
          log.host ?? "",
          log.pageUrl ?? "",
          entry.content,
        ]
          .map(escapeCsvCell)
          .join(",")
      );
    }
  }

  return UTF8_BOM + [header, ...rows].join("\r\n") + "\r\n";
}

/** Build a full structured JSON export combining observability, feedbacks, and logs. */
export function buildAdminExportJson(
  siteKey: string,
  analytics: SiteAnalytics,
  logs: ConversationLog[]
) {
  return {
    exportedAt: new Date().toISOString(),
    siteKey,
    totalChats: analytics.totalChats,
    totalSyncs: analytics.totalSyncs,
    observability: analytics.observability,
    feedbacks: analytics.events.filter((e) => e.type === "feedback"),
    conversations: logs,
  };
}
