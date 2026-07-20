import assert from "node:assert/strict";
import { test } from "node:test";
import { cosineSimilarity } from "../src/lib/index/embeddings.ts";
import {
  mergeHybridScores,
  pageRelevanceBoost,
  searchChunksByKeywords,
} from "../src/lib/index/search.ts";
import { secondsUntilUtcMidnight, utcDayKey } from "../src/lib/usage.ts";
import type { ContentChunk } from "../src/lib/types.ts";

const chunks: ContentChunk[] = [
  {
    id: "1",
    url: "https://example.com/tarifs",
    title: "Tarifs et forfaits",
    text: "Nos forfaits démarrent à 29 euros par mois pour les petites équipes.",
  },
  {
    id: "2",
    url: "https://example.com/contact",
    title: "Contact",
    text: "Écrivez-nous à contact@example.com pour toute question commerciale.",
  },
  {
    id: "3",
    url: "https://example.com/tarifs/pro",
    title: "Offre Pro",
    text: "L'offre Pro inclut le support prioritaire.",
  },
];

test("searchChunksByKeywords trouve les tarifs", () => {
  const results = searchChunksByKeywords(chunks, "forfaits 29 euros", 2);
  assert.equal(results[0]?.id, "1");
});

test("searchChunksByKeywords retourne une liste vide sans correspondance", () => {
  const results = searchChunksByKeywords(chunks, "xyz abc qqq", 2);
  assert.equal(results.length, 0);
});

test("cosineSimilarity renvoie 1 pour des vecteurs identiques", () => {
  const vector = [0.2, 0.5, 0.9];
  assert.equal(cosineSimilarity(vector, vector), 1);
});

test("pageRelevanceBoost favorise la page courante", () => {
  assert.ok(
    pageRelevanceBoost(
      "https://example.com/tarifs",
      "https://example.com/tarifs"
    ) > pageRelevanceBoost("https://example.com/contact", "https://example.com/tarifs")
  );
});

test("mergeHybridScores combine embeddings, keywords et page", () => {
  const emb = new Map<string, number>([
    ["2", 0.9],
    ["1", 0.5],
  ]);
  const kw = new Map<string, number>([
    ["1", 1],
    ["3", 0.4],
  ]);
  const results = mergeHybridScores(
    chunks,
    emb,
    kw,
    "https://example.com/tarifs",
    3
  );
  assert.equal(results[0]?.id, "1");
});

test("utcDayKey format ISO date", () => {
  assert.match(utcDayKey(new Date("2026-07-20T23:00:00.000Z")), /^\d{4}-\d{2}-\d{2}$/);
});

test("secondsUntilUtcMidnight est positif", () => {
  assert.ok(secondsUntilUtcMidnight() > 0);
});
