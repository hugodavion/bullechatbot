import { searchChunksDetailed } from "@/lib/index/search";
import type { ContentChunk } from "@/lib/types";

export interface RagEvalCase {
  id: string;
  query: string;
  expectedUrl: string;
  pageUrl?: string;
}

export interface RagEvalCaseResult {
  id: string;
  query: string;
  expectedUrl: string;
  rank: number | null;
  topUrl: string | null;
  topScore: number;
  latencyMs: number;
  passed: boolean;
}

export interface RagEvalSummary {
  total: number;
  hitAt1: number;
  hitAtK: number;
  mrr: number;
  avgLatencyMs: number;
  topK: number;
  results: RagEvalCaseResult[];
}

function normalizeUrl(url: string): string {
  return url.replace(/\/$/, "").toLowerCase();
}

/**
 * Evaluate hybrid RAG retrieval quality (Hit@1, Hit@K, MRR, latency)
 * against a labeled benchmark dataset.
 */
export async function evaluateRagRetrieval(
  chunks: ContentChunk[],
  cases: RagEvalCase[],
  topK = 3
): Promise<RagEvalSummary> {
  const results: RagEvalCaseResult[] = [];
  let hits1 = 0;
  let hitsK = 0;
  let reciprocalRankSum = 0;
  let totalLatency = 0;

  for (const item of cases) {
    const started = performance.now();
    const scored = await searchChunksDetailed(chunks, item.query, topK, {
      pageUrl: item.pageUrl,
    });
    const latencyMs = Math.round((performance.now() - started) * 100) / 100;
    totalLatency += latencyMs;

    const expected = normalizeUrl(item.expectedUrl);
    const idx = scored.findIndex((s) => normalizeUrl(s.chunk.url) === expected);
    const rank = idx === -1 ? null : idx + 1;

    if (rank === 1) hits1 += 1;
    if (rank !== null && rank <= topK) {
      hitsK += 1;
      reciprocalRankSum += 1 / rank;
    }

    results.push({
      id: item.id,
      query: item.query,
      expectedUrl: item.expectedUrl,
      rank,
      topUrl: scored[0]?.chunk.url ?? null,
      topScore: scored[0]?.totalScore ?? 0,
      latencyMs,
      passed: rank !== null && rank <= topK,
    });
  }

  const total = cases.length;
  return {
    total,
    hitAt1: total > 0 ? Math.round((hits1 / total) * 1000) / 1000 : 0,
    hitAtK: total > 0 ? Math.round((hitsK / total) * 1000) / 1000 : 0,
    mrr: total > 0 ? Math.round((reciprocalRankSum / total) * 1000) / 1000 : 0,
    avgLatencyMs: total > 0 ? Math.round((totalLatency / total) * 100) / 100 : 0,
    topK,
    results,
  };
}
