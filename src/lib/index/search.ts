import type { ContentChunk } from "@/lib/types";
import { cosineSimilarity, embedQuery } from "./embeddings";

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length > 2);
}

function normalizeUrlPath(url: string): string {
  try {
    const parsed = new URL(url);
    return `${parsed.origin}${parsed.pathname}`.replace(/\/$/, "").toLowerCase();
  } catch {
    return url.replace(/\/$/, "").toLowerCase();
  }
}

/** Bonus si le chunk correspond à la page où se trouve le visiteur. */
export function pageRelevanceBoost(
  chunkUrl: string,
  pageUrl?: string
): number {
  if (!pageUrl) return 0;
  const chunkPath = normalizeUrlPath(chunkUrl);
  const pagePath = normalizeUrlPath(pageUrl);
  if (!chunkPath || !pagePath) return 0;
  if (chunkPath === pagePath) return 0.35;
  if (chunkPath.startsWith(pagePath) || pagePath.startsWith(chunkPath)) {
    return 0.15;
  }
  return 0;
}

export function searchChunksByKeywords(
  chunks: ContentChunk[],
  query: string,
  limit = 6
): ContentChunk[] {
  const queryTokens = tokenize(query);
  if (queryTokens.length === 0) return chunks.slice(0, limit);

  const scored = chunks.map((chunk) => {
    const titleTokens = tokenize(chunk.title);
    const textTokens = tokenize(chunk.text);
    const allTokens = new Set([...titleTokens, ...textTokens]);

    let score = 0;
    for (const token of queryTokens) {
      if (chunk.title.toLowerCase().includes(token)) score += 4;
      if (chunk.text.toLowerCase().includes(token)) score += 2;
      if (allTokens.has(token)) score += 1;
    }

    return { chunk, score };
  });

  return scored
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((item) => item.chunk);
}

function scoreChunksByKeywords(
  chunks: ContentChunk[],
  query: string
): Map<string, number> {
  const queryTokens = tokenize(query);
  const scores = new Map<string, number>();
  if (queryTokens.length === 0) return scores;

  let max = 0;
  for (const chunk of chunks) {
    const titleTokens = tokenize(chunk.title);
    const textTokens = tokenize(chunk.text);
    const allTokens = new Set([...titleTokens, ...textTokens]);
    let score = 0;
    for (const token of queryTokens) {
      if (chunk.title.toLowerCase().includes(token)) score += 4;
      if (chunk.text.toLowerCase().includes(token)) score += 2;
      if (allTokens.has(token)) score += 1;
    }
    if (score > 0) {
      scores.set(chunk.id, score);
      if (score > max) max = score;
    }
  }

  if (max > 0) {
    for (const [id, score] of scores) {
      scores.set(id, score / max);
    }
  }
  return scores;
}

function scoreChunksByEmbeddings(
  chunks: ContentChunk[],
  queryEmbedding: number[]
): Map<string, number> {
  const scores = new Map<string, number>();
  for (const chunk of chunks) {
    if (!chunk.embedding?.length) continue;
    const score = cosineSimilarity(queryEmbedding, chunk.embedding);
    if (score > 0.2) scores.set(chunk.id, score);
  }
  return scores;
}

export interface ScoredChunk {
  chunk: ContentChunk;
  totalScore: number;
  embeddingScore: number;
  keywordScore: number;
  pageBoost: number;
}

/**
 * Fusion hybride détaillée (scores par composante) pour l'inspecteur RAG.
 */
export function mergeHybridScoresDetailed(
  chunks: ContentChunk[],
  embeddingScores: Map<string, number>,
  keywordScores: Map<string, number>,
  pageUrl?: string,
  limit = 6
): ScoredChunk[] {
  const byId = new Map(chunks.map((chunk) => [chunk.id, chunk]));
  const ids = new Set([...embeddingScores.keys(), ...keywordScores.keys()]);

  return [...ids]
    .map((id) => {
      const chunk = byId.get(id);
      if (!chunk) return null;
      const emb = embeddingScores.get(id) ?? 0;
      const kw = keywordScores.get(id) ?? 0;
      const hasEmb = embeddingScores.has(id);
      const hasKw = keywordScores.has(id);
      let base: number;
      if (hasEmb && hasKw) base = 0.65 * emb + 0.35 * kw;
      else if (hasEmb) base = emb;
      else base = kw;
      const boost = pageRelevanceBoost(chunk.url, pageUrl);
      const totalScore = base + boost;
      return {
        chunk,
        totalScore: Math.round(totalScore * 1000) / 1000,
        embeddingScore: Math.round(emb * 1000) / 1000,
        keywordScore: Math.round(kw * 1000) / 1000,
        pageBoost: Math.round(boost * 1000) / 1000,
      };
    })
    .filter((item): item is ScoredChunk => Boolean(item && item.totalScore > 0))
    .sort((a, b) => b.totalScore - a.totalScore)
    .slice(0, limit);
}

/**
 * Fusion hybride embeddings + mots-clés (moyenne pondérée) + boost page courante.
 */
export function mergeHybridScores(
  chunks: ContentChunk[],
  embeddingScores: Map<string, number>,
  keywordScores: Map<string, number>,
  pageUrl?: string,
  limit = 6
): ContentChunk[] {
  return mergeHybridScoresDetailed(
    chunks,
    embeddingScores,
    keywordScores,
    pageUrl,
    limit
  ).map((item) => item.chunk);
}

export async function searchChunksDetailed(
  chunks: ContentChunk[],
  query: string,
  limit = 6,
  options?: { pageUrl?: string }
): Promise<ScoredChunk[]> {
  if (chunks.length === 0) return [];

  const keywordScores = scoreChunksByKeywords(chunks, query);
  let embeddingScores = new Map<string, number>();

  const hasEmbeddings = chunks.some((c) => c.embedding?.length);
  if (hasEmbeddings) {
    const queryEmbedding = await embedQuery(query);
    if (queryEmbedding) {
      embeddingScores = scoreChunksByEmbeddings(chunks, queryEmbedding);
    }
  }

  if (embeddingScores.size === 0 && keywordScores.size === 0) {
    return [];
  }

  return mergeHybridScoresDetailed(
    chunks,
    embeddingScores,
    keywordScores,
    options?.pageUrl,
    limit
  );
}

export async function searchChunks(
  chunks: ContentChunk[],
  query: string,
  limit = 6,
  options?: { pageUrl?: string }
): Promise<ContentChunk[]> {
  const results = await searchChunksDetailed(chunks, query, limit, options);
  return results.map((item) => item.chunk);
}
