import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { getSiteAnalytics } from "@/lib/analytics";
import { listConversationLogs } from "@/lib/conversations";
import { getSiteByKey } from "@/lib/sites";
import {
  buildAdminExportJson,
  buildConversationsCsv,
  buildFeedbackCsv,
} from "@/lib/export";

/** Admin-only export of site conversations and feedback in JSON or CSV format. */
export async function GET(request: NextRequest) {
  const unauthorized = await requireAdmin(request);
  if (unauthorized) return unauthorized;

  const { searchParams } = new URL(request.url);
  const siteKey = searchParams.get("siteKey")?.trim() ?? "";
  const format = (searchParams.get("format") ?? "json").toLowerCase();
  const scope = (searchParams.get("scope") ?? "all").toLowerCase();

  if (!siteKey) {
    return NextResponse.json(
      { error: "Paramètre siteKey requis" },
      { status: 400 }
    );
  }
  if (format !== "json" && format !== "csv") {
    return NextResponse.json(
      { error: "Format invalide (json ou csv)" },
      { status: 400 }
    );
  }

  const site = await getSiteByKey(siteKey);
  if (!site) {
    return NextResponse.json({ error: "Site inconnu" }, { status: 404 });
  }

  const safeSlug = siteKey.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 32) || "site";

  const [analytics, logs] = await Promise.all([
    getSiteAnalytics(siteKey),
    listConversationLogs(siteKey),
  ]);

  if (format === "csv") {
    const isFeedback = scope === "feedbacks";
    const csv = isFeedback
      ? buildFeedbackCsv(siteKey, analytics.events)
      : buildConversationsCsv(siteKey, logs);
    const filename = `bulle-${safeSlug}-${isFeedback ? "feedbacks" : "conversations"}.csv`;

    return new NextResponse(csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "no-store",
      },
    });
  }

  const payload = buildAdminExportJson(siteKey, analytics, logs);
  return new NextResponse(JSON.stringify(payload, null, 2), {
    status: 200,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="bulle-${safeSlug}-export.json"`,
      "Cache-Control": "no-store",
    },
  });
}
