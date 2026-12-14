import { requireAdmin } from "@/lib/auth";
import { inspectSiteKnowledge } from "@/lib/index/service";
import { getSiteByKey } from "@/lib/sites";
import { adminInspectRagSchema } from "@/lib/validation";

export async function POST(req: Request) {
  const denied = requireAdmin(req);
  if (denied) return denied;

  try {
    const raw = await req.json();
    const parsed = adminInspectRagSchema.safeParse(raw);
    if (!parsed.success) {
      return Response.json(
        { error: "Paramètres invalides", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const site = await getSiteByKey(parsed.data.siteKey);
    if (!site) {
      return Response.json({ error: "Site non reconnu" }, { status: 404 });
    }

    const result = await inspectSiteKnowledge(
      site.siteKey,
      parsed.data.query,
      {
        pageUrl: parsed.data.pageUrl || site.baseUrl,
        limit: parsed.data.limit ?? 6,
      }
    );

    return Response.json(result);
  } catch (error) {
    console.error("[Bulle inspect-rag]", error);
    return Response.json(
      { error: "Erreur lors de l'inspection RAG" },
      { status: 500 }
    );
  }
}
