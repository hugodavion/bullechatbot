import type { ContentChunk } from "@/lib/types";

export interface ResponseSource {
  title: string;
  url: string;
}

/**
 * Deduplicate RAG chunks into a compact list of safe http(s) page citations
 * to send back to the widget via the X-Bulle-Sources header.
 */
export function extractResponseSources(
  chunks: ContentChunk[],
  limit = 3
): ResponseSource[] {
  const seen = new Set<string>();
  const sources: ResponseSource[] = [];

  for (const chunk of chunks) {
    if (!chunk.url) continue;
    let safeUrl: string;
    try {
      const parsed = new URL(chunk.url);
      if (parsed.protocol !== "http:" && parsed.protocol !== "https:") continue;
      safeUrl = parsed.toString();
    } catch {
      continue;
    }

    const key = safeUrl.replace(/\/$/, "").toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);

    const title = (chunk.title || safeUrl).trim().slice(0, 80);
    sources.push({ title, url: safeUrl });
    if (sources.length >= limit) break;
  }

  return sources;
}

/** Encode citations as UTF-8 base64 so non-ASCII French titles stay HTTP-header safe. */
export function encodeSourcesHeader(sources: ResponseSource[]): string {
  return Buffer.from(JSON.stringify(sources), "utf-8").toString("base64");
}

/** Decode X-Bulle-Sources header back into citations. */
export function decodeSourcesHeader(header: string | null): ResponseSource[] {
  if (!header) return [];
  try {
    const json = Buffer.from(header, "base64").toString("utf-8");
    const parsed = JSON.parse(json);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is ResponseSource =>
        Boolean(
          item &&
            typeof item.title === "string" &&
            typeof item.url === "string"
        )
    );
  } catch {
    return [];
  }
}
