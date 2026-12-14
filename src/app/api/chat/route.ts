import { trackChat } from "@/lib/analytics";
import { appendConversationEntry } from "@/lib/conversations";
import { streamText } from "ai";
import { getBulleModel } from "@/lib/ai";
import { buildSystemPrompt } from "@/lib/context";
import {
  corsHeaders,
  jsonWithCors,
  optionsResponse,
  rateLimitResponse,
} from "@/lib/cors";
import { LIMITS } from "@/lib/env";
import {
  getSiteIndexSummary,
  searchSiteKnowledge,
} from "@/lib/index/service";
import { extractHost } from "@/lib/index/store";
import { trackOpsError } from "@/lib/ops-errors";
import { consumeSiteQuota } from "@/lib/quotas";
import {
  checkChatRateLimit,
  getRequestClientId,
} from "@/lib/rate-limit";
import { getSiteByKey, isDomainAllowed } from "@/lib/sites";
import { encodeSourcesHeader, extractResponseSources } from "@/lib/sources";
import { dispatchWebhook } from "@/lib/webhooks";
import { chatRequestSchema } from "@/lib/validation";

export const maxDuration = 60;

export async function OPTIONS(req: Request) {
  const origin = req.headers.get("origin");
  const siteKey = req.headers.get("x-bulle-site-key") ?? "";
  if (!origin || !siteKey) {
    return optionsResponse(origin, false);
  }
  const site = await getSiteByKey(siteKey);
  const allowed = site ? isDomainAllowed(site, origin) : false;
  return optionsResponse(origin, allowed);
}

export async function POST(req: Request) {
  const startedAt = Date.now();
  const origin = req.headers.get("origin");
  let siteKey = "";

  try {
    const raw = await req.json();
    const parsed = chatRequestSchema.safeParse(raw);
    if (!parsed.success) {
      return jsonWithCors(
        { error: "Données invalides", details: parsed.error.flatten() },
        { status: 400, origin, allowed: Boolean(origin) }
      );
    }

    siteKey =
      parsed.data.siteKey ?? req.headers.get("x-bulle-site-key") ?? "";
    const { pageContext, messages, sessionId } = parsed.data;

    if (!siteKey) {
      return jsonWithCors(
        { error: "Clé de site manquante" },
        { status: 400, origin, allowed: false }
      );
    }

    const site = await getSiteByKey(siteKey);
    if (!site) {
      return jsonWithCors(
        { error: "Site non reconnu" },
        { status: 404, origin, allowed: false }
      );
    }

    if (!isDomainAllowed(site, origin)) {
      return jsonWithCors(
        { error: "Domaine non autorisé pour ce site" },
        { status: 403, origin, allowed: false }
      );
    }

    const clientId = getRequestClientId(req, siteKey);
    const rateLimit = await checkChatRateLimit(clientId);
    if (!rateLimit.allowed) {
      void trackOpsError(siteKey, {
        route: "chat",
        status: 429,
        message: "Rate limit minute",
        host: extractHost(pageContext?.url ?? origin ?? "") ?? undefined,
      });
      return rateLimitResponse(origin, rateLimit.retryAfterSec ?? 60, true);
    }

    const quota = await consumeSiteQuota(site, "chat");
    if (!quota.allowed) {
      void trackOpsError(siteKey, {
        route: "chat",
        status: 429,
        message: quota.reason ?? "Quota journalier",
        host: extractHost(pageContext?.url ?? origin ?? "") ?? undefined,
      });
      return jsonWithCors(
        { error: quota.reason ?? "Quota atteint" },
        {
          status: 429,
          origin,
          allowed: true,
          headers: {
            "Retry-After": String(quota.retryAfterSec ?? 3600),
          },
        }
      );
    }

    const lastUserMessage = [...messages]
      .reverse()
      .find((m) => m.role === "user");

    const pageUrl = pageContext?.url ?? origin ?? "";
    const host = extractHost(pageUrl) ?? undefined;
    const effectiveSessionId =
      sessionId ?? `anon-${clientId.replace(/[^a-zA-Z0-9:_-]/g, "").slice(0, 64)}`;

    const knowledgeChunks = lastUserMessage
      ? await searchSiteKnowledge(siteKey, lastUserMessage.content, pageUrl)
      : [];

    const indexSummary = await getSiteIndexSummary(siteKey, pageUrl);

    const system = buildSystemPrompt(
      site,
      pageContext ?? {
        url: origin ?? "",
        title: site.name,
        headings: [],
        content: "",
      },
      knowledgeChunks,
      indexSummary ?? undefined
    );

    const sources = extractResponseSources(knowledgeChunks, 3);

    if (lastUserMessage && site.logConversations) {
      void appendConversationEntry(
        siteKey,
        effectiveSessionId,
        {
          role: "user",
          content: lastUserMessage.content,
          at: new Date().toISOString(),
        },
        { host, pageUrl }
      );
    }

    const result = streamText({
      model: getBulleModel(),
      system,
      messages: messages.map((m) => ({
        role: m.role,
        content: m.content,
      })),
      // Coupe-circuit coût : évite une réponse anormalement longue (boucle du
      // modèle, prompt abusif...) qui gonflerait la facture Mistral.
      maxOutputTokens: LIMITS.maxOutputTokens,
      onFinish: ({ text, usage }) => {
        if (lastUserMessage) {
          void trackChat(siteKey, {
            host,
            messageLength: lastUserMessage.content.length,
            latencyMs: Date.now() - startedAt,
            inputTokens: usage?.inputTokens,
            outputTokens: usage?.outputTokens,
            chunksUsed: knowledgeChunks.length,
          });
        }
        if (!site.logConversations || !text) return;
        void appendConversationEntry(
          siteKey,
          effectiveSessionId,
          {
            role: "assistant",
            content: text,
            at: new Date().toISOString(),
          },
          { host, pageUrl }
        );
        void dispatchWebhook(site, {
          type: "chat.completed",
          sessionId: effectiveSessionId,
          host,
          pageUrl,
          lastUserMessage: lastUserMessage?.content,
          assistantPreview: text.slice(0, 500),
        });
      },
    });

    if (lastUserMessage) {
      void dispatchWebhook(site, {
        type: "chat.started",
        sessionId: effectiveSessionId,
        host,
        pageUrl,
        message: lastUserMessage.content,
      });
    }

    const responseHeaders: Record<string, string> = {
      ...corsHeaders(origin, true),
    };
    if (sources.length > 0) {
      responseHeaders["X-Bulle-Sources"] = encodeSourcesHeader(sources);
    }

    return result.toTextStreamResponse({
      headers: responseHeaders,
    });
  } catch (error) {
    console.error("[Bulle chat]", error);
    if (siteKey) {
      void trackOpsError(siteKey, {
        route: "chat",
        status: 500,
        message:
          error instanceof Error ? error.message : "Erreur chat inconnue",
        host: extractHost(origin ?? "") ?? undefined,
      });
    }
    return jsonWithCors(
      { error: "Erreur lors du traitement de la conversation" },
      { status: 500, origin, allowed: Boolean(origin) }
    );
  }
}
