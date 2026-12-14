import { trackFeedback } from "@/lib/analytics";
import {
  jsonWithCors,
  optionsResponse,
  rateLimitResponse,
} from "@/lib/cors";
import { extractHost } from "@/lib/index/store";
import {
  checkChatRateLimit,
  getRequestClientId,
} from "@/lib/rate-limit";
import { getSiteByKey, isDomainAllowed } from "@/lib/sites";
import { feedbackRequestSchema } from "@/lib/validation";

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
  const origin = req.headers.get("origin");

  try {
    const raw = await req.json();
    const parsed = feedbackRequestSchema.safeParse(raw);
    if (!parsed.success) {
      return jsonWithCors(
        { error: "Données invalides", details: parsed.error.flatten() },
        { status: 400, origin, allowed: Boolean(origin) }
      );
    }

    const siteKey =
      parsed.data.siteKey ?? req.headers.get("x-bulle-site-key") ?? "";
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

    const clientId = getRequestClientId(req, `${siteKey}:feedback`);
    const rateLimit = await checkChatRateLimit(clientId);
    if (!rateLimit.allowed) {
      return rateLimitResponse(origin, rateLimit.retryAfterSec ?? 60, true);
    }

    const pageUrl = parsed.data.pageUrl ?? origin ?? "";
    await trackFeedback(siteKey, {
      rating: parsed.data.rating,
      host: extractHost(pageUrl) ?? undefined,
      pageUrl: pageUrl || undefined,
      messagePreview: parsed.data.messagePreview?.slice(0, 200),
    });

    return jsonWithCors({ ok: true }, { status: 200, origin, allowed: true });
  } catch (error) {
    console.error("[Bulle feedback]", error);
    return jsonWithCors(
      { error: "Erreur lors de l'enregistrement du retour." },
      { status: 500, origin, allowed: true }
    );
  }
}
