export function cleanEnv(value: string | undefined): string | undefined {
  if (!value) return undefined;
  return value.replace(/[^\x20-\x7E]/g, "").trim();
}

export const LIMITS = {
  maxMessageLength: parseInt(process.env.BULLE_MAX_MESSAGE_LENGTH ?? "2000", 10),
  maxChatMessages: parseInt(process.env.BULLE_MAX_CHAT_MESSAGES ?? "20", 10),
  maxPageContentLength: parseInt(
    process.env.BULLE_MAX_PAGE_CONTENT ?? "8000",
    10
  ),
  chatRateLimit: parseInt(process.env.BULLE_CHAT_RATE_LIMIT ?? "30", 10),
  chatRateWindowMs: parseInt(
    process.env.BULLE_CHAT_RATE_WINDOW_MS ?? "60000",
    10
  ),
  syncRateLimit: parseInt(process.env.BULLE_SYNC_RATE_LIMIT ?? "5", 10),
  syncRateWindowMs: parseInt(
    process.env.BULLE_SYNC_RATE_WINDOW_MS ?? "3600000",
    10
  ),
  adminLoginRateLimit: parseInt(
    process.env.BULLE_ADMIN_LOGIN_RATE_LIMIT ?? "5",
    10
  ),
  adminLoginRateWindowMs: parseInt(
    process.env.BULLE_ADMIN_LOGIN_RATE_WINDOW_MS ?? "900000",
    10
  ),
  defaultMaxChatsPerDay: parseInt(
    process.env.BULLE_DEFAULT_MAX_CHATS_PER_DAY ?? "50",
    10
  ),
  defaultMaxSyncsPerDay: parseInt(
    process.env.BULLE_DEFAULT_MAX_SYNCS_PER_DAY ?? "3",
    10
  ),
  // Coupe-circuit coût : longueur max d'une réponse IA générée (tokens).
  maxOutputTokens: parseInt(
    process.env.BULLE_MAX_OUTPUT_TOKENS ?? "800",
    10
  ),
} as const;
