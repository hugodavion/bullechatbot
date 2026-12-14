"use client";

import { useState } from "react";

interface InspectSiteOption {
  siteKey: string;
  name: string;
  baseUrl?: string;
}

interface RagChunkMatch {
  id: string;
  title: string;
  url: string;
  totalScore: number;
  embeddingScore: number;
  keywordScore: number;
  pageBoost: number;
  excerpt: string;
}

interface InspectResponse {
  indexed: boolean;
  indexedAt?: string;
  pageCount: number;
  chunkCount: number;
  hasEmbeddings: boolean;
  results: RagChunkMatch[];
}

/** Interactive RAG debugger in /admin: test a query and inspect chunk scores. */
export function RagInspector({ sites }: { sites: InspectSiteOption[] }) {
  const [siteKey, setSiteKey] = useState(sites[0]?.siteKey ?? "");
  const [query, setQuery] = useState("");
  const [pageUrl, setPageUrl] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<InspectResponse | null>(null);

  const selectedKey = siteKey || sites[0]?.siteKey || "";

  async function handleInspect(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedKey || !query.trim()) return;
    setLoading(true);
    setError(null);

    try {
      const res = await fetch("/api/admin/inspect-rag", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          siteKey: selectedKey,
          query: query.trim(),
          pageUrl: pageUrl.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Erreur d'inspection RAG");
        setResult(null);
      } else {
        setResult(data as InspectResponse);
      }
    } catch {
      setError("Erreur réseau lors de l'inspection RAG");
    } finally {
      setLoading(false);
    }
  }

  if (sites.length === 0) return null;

  return (
    <section className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-semibold">Inspecteur RAG</h2>
          <p className="mt-0.5 text-xs text-[var(--muted)]">
            Testez une question et visualisez les chunks remontés avec le détail
            des scores (embeddings, mots-clés, boost de page).
          </p>
        </div>
      </div>

      <form onSubmit={handleInspect} className="mt-4 grid gap-3 sm:grid-cols-12">
        <select
          aria-label="Site à inspecter"
          value={selectedKey}
          onChange={(e) => setSiteKey(e.target.value)}
          className="rounded-lg border border-[var(--border)] bg-white px-3 py-2 text-sm sm:col-span-3"
        >
          {sites.map((s) => (
            <option key={s.siteKey} value={s.siteKey}>
              {s.name}
            </option>
          ))}
        </select>

        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Ex. Quels sont vos tarifs ?"
          required
          className="rounded-lg border border-[var(--border)] bg-white px-3 py-2 text-sm sm:col-span-5"
        />

        <input
          type="url"
          value={pageUrl}
          onChange={(e) => setPageUrl(e.target.value)}
          placeholder="URL page courante (optionnel)"
          className="rounded-lg border border-[var(--border)] bg-white px-3 py-2 text-sm sm:col-span-2"
        />

        <button
          type="submit"
          disabled={loading}
          className="cursor-pointer rounded-lg bg-[var(--accent)] px-4 py-2 text-sm font-medium text-white transition hover:bg-blue-700 disabled:opacity-50 sm:col-span-2"
        >
          {loading ? "Analyse…" : "Tester"}
        </button>
      </form>

      {error && (
        <p className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">
          {error}
        </p>
      )}

      {result && (
        <div className="mt-4 space-y-3">
          <div className="flex flex-wrap gap-3 text-xs text-[var(--muted)]">
            <span>
              Index :{" "}
              <strong>{result.indexed ? "Actif" : "Non indexé"}</strong>
            </span>
            <span>· {result.pageCount} pages</span>
            <span>· {result.chunkCount} chunks</span>
            <span>
              · Embeddings :{" "}
              <strong>{result.hasEmbeddings ? "Oui" : "Non (mots-clés)"}</strong>
            </span>
            <span>· {result.results.length} résultat(s)</span>
          </div>

          {result.results.length === 0 ? (
            <p className="rounded-lg border border-[var(--border)] bg-slate-50 p-3 text-xs text-[var(--muted)]">
              Aucun chunk ne correspond à cette requête.
            </p>
          ) : (
            <ul className="space-y-2.5">
              {result.results.map((item) => (
                <li
                  key={item.id}
                  className="rounded-lg border border-[var(--border)] bg-slate-50/70 p-3 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <a
                      href={item.url}
                      target="_blank"
                      rel="noreferrer"
                      className="font-semibold text-[var(--accent)] hover:underline"
                    >
                      {item.title || item.url}
                    </a>
                    <div className="flex flex-wrap gap-1.5 font-mono text-[11px]">
                      <span className="rounded bg-blue-100 px-1.5 py-0.5 font-semibold text-blue-800">
                        score {item.totalScore.toFixed(3)}
                      </span>
                      <span className="rounded bg-slate-200/80 px-1.5 py-0.5 text-slate-700">
                        emb {item.embeddingScore.toFixed(2)}
                      </span>
                      <span className="rounded bg-slate-200/80 px-1.5 py-0.5 text-slate-700">
                        kw {item.keywordScore.toFixed(2)}
                      </span>
                      {item.pageBoost > 0 && (
                        <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-emerald-800">
                          +{item.pageBoost.toFixed(2)} page
                        </span>
                      )}
                    </div>
                  </div>
                  <p className="mt-1.5 leading-relaxed text-slate-600">
                    {item.excerpt}…
                  </p>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  );
}
