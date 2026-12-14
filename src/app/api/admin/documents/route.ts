import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { getSiteByKey } from "@/lib/sites";
import {
  addSiteDocument,
  deleteSiteDocument,
  extractDocumentText,
  listSiteDocuments,
} from "@/lib/documents";

/** List custom knowledge documents for a site. */
export async function GET(request: NextRequest) {
  const unauthorized = await requireAdmin(request);
  if (unauthorized) return unauthorized;

  const { searchParams } = new URL(request.url);
  const siteKey = searchParams.get("siteKey")?.trim() ?? "";
  if (!siteKey) {
    return NextResponse.json(
      { error: "Paramètre siteKey requis" },
      { status: 400 }
    );
  }

  const site = await getSiteByKey(siteKey);
  if (!site) {
    return NextResponse.json({ error: "Site inconnu" }, { status: 404 });
  }

  const documents = await listSiteDocuments(siteKey);
  return NextResponse.json({ documents });
}

/** Ingest a Markdown/TXT/PDF file or pasted text into a site's RAG knowledge base. */
export async function POST(request: NextRequest) {
  const unauthorized = await requireAdmin(request);
  if (unauthorized) return unauthorized;

  const contentType = request.headers.get("content-type") ?? "";

  try {
    let siteKey = "";
    let title = "";
    let content = "";
    let filename: string | undefined;
    let sourceUrl: string | undefined;
    let mimeType = "text/markdown";

    if (contentType.includes("multipart/form-data")) {
      const form = await request.formData();
      siteKey = String(form.get("siteKey") ?? "").trim();
      title = String(form.get("title") ?? "").trim();
      sourceUrl = String(form.get("sourceUrl") ?? "").trim() || undefined;
      const file = form.get("file");

      if (!(file instanceof File)) {
        return NextResponse.json(
          { error: "Fichier manquant (format .md, .txt ou .pdf)" },
          { status: 400 }
        );
      }

      filename = file.name;
      mimeType = file.type || "text/plain";
      if (!title) {
        title = file.name.replace(/\.[^.]+$/, "");
      }

      const buffer = Buffer.from(await file.arrayBuffer());
      content = await extractDocumentText(buffer, file.name, mimeType);
    } else {
      const body = await request.json().catch(() => null);
      if (!body || typeof body !== "object") {
        return NextResponse.json({ error: "Corps JSON invalide" }, { status: 400 });
      }
      siteKey = String(body.siteKey ?? "").trim();
      title = String(body.title ?? "").trim();
      content = String(body.content ?? "").trim();
      sourceUrl = String(body.sourceUrl ?? "").trim() || undefined;
      mimeType = "text/markdown";
    }

    if (!siteKey) {
      return NextResponse.json(
        { error: "Champ siteKey requis" },
        { status: 400 }
      );
    }

    const site = await getSiteByKey(siteKey);
    if (!site) {
      return NextResponse.json({ error: "Site inconnu" }, { status: 404 });
    }

    if (!title) {
      return NextResponse.json(
        { error: "Titre du document requis" },
        { status: 400 }
      );
    }

    const doc = await addSiteDocument(siteKey, {
      title,
      content,
      filename,
      sourceUrl,
      mimeType,
    });

    return NextResponse.json({ document: doc }, { status: 201 });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Erreur lors de l'ingestion";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

/** Delete a custom knowledge document. */
export async function DELETE(request: NextRequest) {
  const unauthorized = await requireAdmin(request);
  if (unauthorized) return unauthorized;

  const { searchParams } = new URL(request.url);
  const siteKey = searchParams.get("siteKey")?.trim() ?? "";
  const id = searchParams.get("id")?.trim() ?? "";

  if (!siteKey || !id) {
    return NextResponse.json(
      { error: "Paramètres siteKey et id requis" },
      { status: 400 }
    );
  }

  await deleteSiteDocument(siteKey, id);
  return NextResponse.json({ ok: true });
}
