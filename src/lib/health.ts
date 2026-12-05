import pkg from "../../package.json";
import { cleanEnv } from "@/lib/env";

/** Public health summary without leaking any secret or credential. */
export function buildHealthPayload(env: NodeJS.ProcessEnv = process.env) {
  const hasMistral = Boolean(cleanEnv(env.MISTRAL_API_KEY));
  const hasOllama = Boolean(cleanEnv(env.OLLAMA_BASE_URL));
  const llmProvider = hasMistral
    ? "mistral"
    : hasOllama
      ? "ollama"
      : "unconfigured";

  return {
    status: "ok" as const,
    service: "bulle-chatbot",
    version: pkg.version,
    region: cleanEnv(env.VERCEL_REGION) ?? "local",
    checks: {
      llmProvider,
      redisConfigured: Boolean(
        cleanEnv(env.UPSTASH_REDIS_REST_URL) &&
          cleanEnv(env.UPSTASH_REDIS_REST_TOKEN)
      ),
      blobConfigured: Boolean(cleanEnv(env.BLOB_READ_WRITE_TOKEN)),
      adminAuthConfigured: Boolean(cleanEnv(env.BULLE_ADMIN_SECRET)),
    },
    timestamp: new Date().toISOString(),
  };
}
