import assert from "node:assert/strict";
import { test } from "node:test";
import {
  buildAdminExportJson,
  buildConversationsCsv,
  buildFeedbackCsv,
  escapeCsvCell,
} from "../src/lib/export";
import {
  extractDocumentText,
  MAX_DOCUMENT_BYTES,
  splitDocumentIntoChunks,
} from "../src/lib/documents";
import { evaluateRagRetrieval } from "../src/lib/index/eval";
import type { SiteAnalytics } from "../src/lib/analytics";
import type { ContentChunk, ConversationLog } from "../src/lib/types";

test("escapeCsvCell quotes commas/newlines and neutralizes spreadsheet formulas", () => {
  assert.equal(escapeCsvCell("plain"), "plain");
  assert.equal(escapeCsvCell('a, "b"'), '"a, ""b"""');
  assert.equal(escapeCsvCell("=SUM(A1:A2)"), "'=SUM(A1:A2)");
  assert.equal(escapeCsvCell("+cmd|'/C calc'!A0"), "'+cmd|'/C calc'!A0");
  assert.equal(escapeCsvCell(null), "");
});

test("buildFeedbackCsv, buildConversationsCsv, and buildAdminExportJson format data cleanly", () => {
  const analytics: SiteAnalytics = {
    siteKey: "site_demo",
    totalChats: 2,
    totalSyncs: 1,
    observability: {
      avgLatencyMs: 500,
      p95LatencyMs: 650,
      totalInputTokens: 1200,
      totalOutputTokens: 300,
      estimatedCostEur: 0.0002,
      feedbackUp: 1,
      feedbackDown: 0,
      satisfactionRate: 100,
    },
    events: [
      {
        type: "feedback",
        timestamp: "2026-01-01T10:00:00Z",
        rating: "up",
        host: "example.com",
        pageUrl: "https://example.com/tarifs",
        messagePreview: "Merci, très clair !",
      },
    ],
  };

  const logs: ConversationLog[] = [
    {
      siteKey: "site_demo",
      sessionId: "sess-1",
      host: "example.com",
      pageUrl: "https://example.com/tarifs",
      createdAt: "2026-01-01T10:00:00Z",
      updatedAt: "2026-01-01T10:01:00Z",
      entries: [
        { role: "user", content: "Quels sont vos tarifs ?", at: "2026-01-01T10:00:00Z" },
        { role: "assistant", content: "À partir de 29 €/mois.", at: "2026-01-01T10:00:05Z" },
      ],
    },
  ];

  const fbCsv = buildFeedbackCsv("site_demo", analytics.events);
  assert.ok(fbCsv.startsWith("\uFEFFtimestamp,siteKey,rating"));
  assert.ok(fbCsv.includes("up"));
  assert.ok(fbCsv.includes("Merci, très clair !"));

  const convCsv = buildConversationsCsv("site_demo", logs);
  assert.ok(convCsv.startsWith("\uFEFFsiteKey,sessionId,timestamp"));
  assert.ok(convCsv.includes("Quels sont vos tarifs ?"));

  const exported = buildAdminExportJson("site_demo", analytics, logs);
  assert.equal(exported.feedbacks.length, 1);
  assert.equal(exported.conversations.length, 1);
  assert.equal(exported.observability.satisfactionRate, 100);
});

test("splitDocumentIntoChunks splits long text with overlap and safe fallback URL", () => {
  const longText = Array.from(
    { length: 25 },
    (_, i) => `Paragraphe ${i + 1} sur la documentation technique de Bulle et son RAG hybride.`
  ).join("\n\n");

  const chunks = splitDocumentIntoChunks("doc1", "Guide Technique", longText);
  assert.ok(chunks.length >= 2);
  assert.equal(chunks[0]?.id, "doc:doc1:0");
  assert.equal(chunks[0]?.url, "doc://doc1");
  assert.equal(chunks[0]?.title, "Guide Technique");
  assert.deepEqual(splitDocumentIntoChunks("doc2", "Vide", "   "), []);
});

test("extractDocumentText reads Markdown/TXT and rejects unsupported types or oversized buffers", async () => {
  const md = await extractDocumentText(
    Buffer.from("# Bonjour\nTexte de test", "utf-8"),
    "faq.md",
    "text/markdown"
  );
  assert.equal(md, "# Bonjour\nTexte de test");

  await assert.rejects(
    () => extractDocumentText(Buffer.from("binary"), "archive.zip", "application/zip"),
    /Format non supporté/
  );

  await assert.rejects(
    () =>
      extractDocumentText(
        Buffer.alloc(MAX_DOCUMENT_BYTES + 1),
        "huge.txt",
        "text/plain"
      ),
    /trop volumineux/
  );
});

test("evaluateRagRetrieval computes Hit@1, Hit@K, and MRR accurately", async () => {
  const chunks: ContentChunk[] = [
    {
      id: "1",
      url: "https://example.com/tarifs",
      title: "Tarifs",
      text: "Forfait Starter gratuit et offre Pro à 29 euros par mois.",
    },
    {
      id: "2",
      url: "https://example.com/securite",
      title: "Sécurité",
      text: "Protection CORS stricte, rate-limiting Redis et webhooks signés HMAC.",
    },
  ];

  const summary = await evaluateRagRetrieval(
    chunks,
    [
      { id: "c1", query: "forfait starter 29 euros", expectedUrl: "https://example.com/tarifs" },
      { id: "c2", query: "protection CORS webhooks HMAC", expectedUrl: "https://example.com/securite" },
    ],
    3
  );

  assert.equal(summary.total, 2);
  assert.equal(summary.hitAt1, 1);
  assert.equal(summary.hitAtK, 1);
  assert.equal(summary.mrr, 1);
});
