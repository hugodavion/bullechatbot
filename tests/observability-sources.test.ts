import assert from "node:assert/strict";
import { test } from "node:test";
import {
  decodeSourcesHeader,
  encodeSourcesHeader,
  extractResponseSources,
} from "../src/lib/sources";
import { computeObservability, type AnalyticsEvent } from "../src/lib/analytics";
import { mergeHybridScoresDetailed } from "../src/lib/index/search";
import type { ContentChunk } from "../src/lib/types";

const sampleChunks: ContentChunk[] = [
  {
    id: "c1",
    url: "https://example.com/tarifs/",
    title: "Tarifs & Forfaits",
    text: "Nos forfaits démarrent à 29 euros par mois.",
  },
  {
    id: "c2",
    url: "https://example.com/tarifs",
    title: "Tarifs (doublon sans slash)",
    text: "Deuxième passage sur la page tarifs.",
  },
  {
    id: "c3",
    url: "javascript:alert(1)",
    title: "XSS invalide",
    text: "Lien dangereux à rejeter.",
  },
  {
    id: "c4",
    url: "https://example.com/securite",
    title: "Sécurité & Confidentialité",
    text: "Toutes les données sont chiffrées.",
  },
  {
    id: "c5",
    url: "https://example.com/installation",
    title: "Installation du widget",
    text: "Collez une ligne de script.",
  },
  {
    id: "c6",
    url: "https://example.com/faq",
    title: "FAQ",
    text: "Questions fréquentes.",
  },
];

test("extractResponseSources deduplicates URLs, rejects unsafe protocols, and applies limit", () => {
  const sources = extractResponseSources(sampleChunks, 3);
  assert.equal(sources.length, 3);
  assert.deepEqual(
    sources.map((s) => s.url),
    [
      "https://example.com/tarifs/",
      "https://example.com/securite",
      "https://example.com/installation",
    ]
  );
  assert.equal(sources[0]?.title, "Tarifs & Forfaits");
});

test("encodeSourcesHeader and decodeSourcesHeader roundtrip UTF-8 French characters", () => {
  const original = [
    { title: "Sécurité & Données — Réponses", url: "https://example.com/securite" },
    { title: "Tarifs d'été", url: "https://example.com/tarifs" },
  ];
  const encoded = encodeSourcesHeader(original);
  // Header must remain pure ASCII base64
  assert.match(encoded, /^[A-Za-z0-9+/=]+$/);
  assert.deepEqual(decodeSourcesHeader(encoded), original);
  assert.deepEqual(decodeSourcesHeader(null), []);
  assert.deepEqual(decodeSourcesHeader("not-valid-base64!!!"), []);
});

test("computeObservability aggregates latency, tokens, cost, and satisfaction", () => {
  const events: AnalyticsEvent[] = [
    {
      type: "chat",
      timestamp: "2026-01-01T10:00:00Z",
      latencyMs: 400,
      inputTokens: 1000,
      outputTokens: 200,
      chunksUsed: 3,
    },
    {
      type: "chat",
      timestamp: "2026-01-01T10:01:00Z",
      latencyMs: 800,
      inputTokens: 2000,
      outputTokens: 300,
      chunksUsed: 4,
    },
    {
      type: "chat",
      timestamp: "2026-01-01T10:02:00Z",
      latencyMs: 1200,
      inputTokens: 1500,
      outputTokens: 500,
      chunksUsed: 2,
    },
    { type: "feedback", timestamp: "2026-01-01T10:03:00Z", rating: "up" },
    { type: "feedback", timestamp: "2026-01-01T10:04:00Z", rating: "up" },
    { type: "feedback", timestamp: "2026-01-01T10:05:00Z", rating: "down" },
  ];

  const metrics = computeObservability(events);
  assert.equal(metrics.avgLatencyMs, 800);
  assert.equal(metrics.p95LatencyMs, 1200);
  assert.equal(metrics.totalInputTokens, 4500);
  assert.equal(metrics.totalOutputTokens, 1000);
  assert.equal(metrics.estimatedCostEur, 0.0008);
  assert.equal(metrics.feedbackUp, 2);
  assert.equal(metrics.feedbackDown, 1);
  assert.equal(metrics.satisfactionRate, 67);
});

test("computeObservability returns null rates on empty history", () => {
  const metrics = computeObservability([]);
  assert.equal(metrics.avgLatencyMs, null);
  assert.equal(metrics.p95LatencyMs, null);
  assert.equal(metrics.totalInputTokens, 0);
  assert.equal(metrics.totalOutputTokens, 0);
  assert.equal(metrics.estimatedCostEur, 0);
  assert.equal(metrics.feedbackUp, 0);
  assert.equal(metrics.feedbackDown, 0);
  assert.equal(metrics.satisfactionRate, null);
});

test("mergeHybridScoresDetailed returns per-component score breakdown", () => {
  const chunks: ContentChunk[] = [
    {
      id: "a",
      url: "https://example.com/tarifs",
      title: "Tarifs",
      text: "Tarifs mensuels",
    },
    {
      id: "b",
      url: "https://example.com/contact",
      title: "Contact",
      text: "Nous contacter",
    },
  ];
  const emb = new Map<string, number>([
    ["a", 0.6],
    ["b", 0.8],
  ]);
  const kw = new Map<string, number>([["a", 10]]);

  const detailed = mergeHybridScoresDetailed(
    chunks,
    emb,
    kw,
    "https://example.com/tarifs",
    2
  );

  assert.equal(detailed.length, 2);
  assert.equal(detailed[0]?.chunk.id, "a");
  assert.ok(detailed[0]!.embeddingScore > 0);
  assert.ok(detailed[0]!.keywordScore > 0);
  assert.ok(detailed[0]!.pageBoost > 0);
  assert.ok(detailed[0]!.totalScore > detailed[1]!.totalScore);
});
