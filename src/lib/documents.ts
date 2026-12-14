import { randomBytes } from "crypto";
import { enrichChunksWithEmbeddings } from "@/lib/index/embeddings";
import {
  deleteJson,
  listJsonIds,
  loadJson,
  saveJson,
} from "@/lib/storage/json-store";
import type { ContentChunk } from "@/lib/types";

const DOCS_PREFIX = "bulle-documents";
export const MAX_DOCUMENT_BYTES = 2 * 1024 * 1024; // 2 MB
export const MAX_DOCUMENT_CHARS = 100_000;
const CHUNK_SIZE = 900;
const CHUNK_OVERLAP = 120;

export interface SiteDocument {
  id: string;
  siteKey: string;
  title: string;
  filename?: string;
  sourceUrl?: string;
  mimeType: string;
  charCount: number;
  chunkCount: number;
  createdAt: string;
  chunks: ContentChunk[];
}

export type SiteDocumentSummary = Omit<SiteDocument, "chunks">;

/** Split plain/Markdown text into overlapping RAG chunks compatible with hybrid search. */
export function splitDocumentIntoChunks(
  docId: string,
  title: string,
  rawText: string,
  sourceUrl?: string
): ContentChunk[] {
  const cleaned = rawText
    .replace(/\r\n/g, "\n")
    .replace(/\u0000/g, "")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
    .slice(0, MAX_DOCUMENT_CHARS);

  if (!cleaned) return [];

  const safeUrl =
    sourceUrl && /^https?:\/\//i.test(sourceUrl)
      ? sourceUrl.trim()
      : `doc://${docId}`;
  const safeTitle = title.trim().slice(0, 120) || "Document";

  const chunks: ContentChunk[] = [];
  let start = 0;
  let index = 0;

  while (start < cleaned.length) {
    let end = Math.min(cleaned.length, start + CHUNK_SIZE);
    if (end < cleaned.length) {
      const breakAt = Math.max(
        cleaned.lastIndexOf("\n\n", end),
        cleaned.lastIndexOf(". ", end)
      );
      if (breakAt > start + CHUNK_SIZE * 0.5) {
        end = breakAt + 1;
      }
    }

    const slice = cleaned.slice(start, end).trim();
    if (slice.length >= 20 || chunks.length === 0) {
      chunks.push({
        id: `doc:${docId}:${index}`,
        url: safeUrl,
        title: safeTitle,
        text: slice,
      });
      index += 1;
    }

    if (end >= cleaned.length) break;
    start = Math.max(start + 1, end - CHUNK_OVERLAP);
  }

  return chunks;
}

/** Extract readable UTF-8 text from an uploaded Markdown, TXT, or PDF buffer. */
export async function extractDocumentText(
  buffer: Buffer,
  filename: string,
  mimeType: string
): Promise<string> {
  if (buffer.byteLength > MAX_DOCUMENT_BYTES) {
    throw new Error("Fichier trop volumineux (max 2 Mo)");
  }

  const lower = filename.toLowerCase();
  const isPdf = mimeType === "application/pdf" || lower.endsWith(".pdf");
  const isText =
    mimeType.startsWith("text/") ||
    lower.endsWith(".md") ||
    lower.endsWith(".markdown") ||
    lower.endsWith(".txt");

  if (!isPdf && !isText) {
    throw new Error("Format non supporté (acceptés : .md, .txt, .pdf)");
  }

  if (isPdf) {
    const { extractText } = await import("unpdf");
    const result = await extractText(new Uint8Array(buffer), {
      mergePages: true,
    });
    const text = Array.isArray(result.text)
      ? result.text.join("\n\n")
      : String(result.text ?? "");
    return text.trim();
  }

  return buffer.toString("utf-8").trim();
}

/** Persist a custom document for a site, computing embeddings when configured. */
export async function addSiteDocument(
  siteKey: string,
  input: {
    title: string;
    content: string;
    filename?: string;
    sourceUrl?: string;
    mimeType?: string;
  }
): Promise<SiteDocumentSummary> {
  const id = `${Date.now()}-${randomBytes(4).toString("hex")}`;
  const rawChunks = splitDocumentIntoChunks(
    id,
    input.title,
    input.content,
    input.sourceUrl
  );

  if (rawChunks.length === 0) {
    throw new Error("Le document ne contient aucun texte exploitable");
  }

  const chunks = await enrichChunksWithEmbeddings(rawChunks);
  const doc: SiteDocument = {
    id,
    siteKey,
    title: input.title.trim().slice(0, 120) || "Document",
    filename: input.filename,
    sourceUrl:
      input.sourceUrl && /^https?:\/\//i.test(input.sourceUrl)
        ? input.sourceUrl.trim()
        : undefined,
    mimeType: input.mimeType ?? "text/markdown",
    charCount: input.content.trim().length,
    chunkCount: chunks.length,
    createdAt: new Date().toISOString(),
    chunks,
  };

  await saveJson(`${DOCS_PREFIX}/${siteKey}`, id, doc);
  const { chunks: _chunks, ...summary } = doc;
  void _chunks;
  return summary;
}

/** List metadata for all uploaded documents of a site (without raw chunks). */
export async function listSiteDocuments(
  siteKey: string
): Promise<SiteDocumentSummary[]> {
  const prefix = `${DOCS_PREFIX}/${siteKey}`;
  const ids = await listJsonIds(prefix);
  const docs: SiteDocumentSummary[] = [];

  for (const id of ids) {
    const doc = await loadJson<SiteDocument>(prefix, id);
    if (!doc) continue;
    const { chunks: _chunks, ...summary } = doc;
    void _chunks;
    docs.push(summary);
  }

  return docs.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

/** Load all custom document chunks for a site to merge into hybrid RAG search. */
export async function getAllSiteDocumentChunks(
  siteKey: string
): Promise<ContentChunk[]> {
  const prefix = `${DOCS_PREFIX}/${siteKey}`;
  const ids = await listJsonIds(prefix);
  if (ids.length === 0) return [];

  const docs = await Promise.all(
    ids.map((id) => loadJson<SiteDocument>(prefix, id))
  );
  const chunks: ContentChunk[] = [];
  for (const doc of docs) {
    if (doc?.chunks?.length) {
      chunks.push(...doc.chunks);
    }
  }
  return chunks;
}

/** Delete an uploaded document from a site's custom knowledge base. */
export async function deleteSiteDocument(
  siteKey: string,
  docId: string
): Promise<void> {
  await deleteJson(`${DOCS_PREFIX}/${siteKey}`, docId);
}
