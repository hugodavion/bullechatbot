"use client";

import { useCallback, useEffect, useState } from "react";

interface SiteOption {
  siteKey: string;
  name: string;
}

interface DocumentSummary {
  id: string;
  title: string;
  filename?: string;
  sourceUrl?: string;
  mimeType: string;
  charCount: number;
  chunkCount: number;
  createdAt: string;
}

/** Admin panel to upload Markdown/TXT/PDF files or paste custom knowledge into a site's RAG index. */
export function DocumentManager({ sites }: { sites: SiteOption[] }) {
  const [siteKey, setSiteKey] = useState(sites[0]?.siteKey ?? "");
  const [documents, setDocuments] = useState<DocumentSummary[]>([]);
  const [loadingList, setLoadingList] = useState(false);
  const [title, setTitle] = useState("");
  const [sourceUrl, setSourceUrl] = useState("");
  const [content, setContent] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadDocuments = useCallback(async (key: string) => {
    if (!key) return;
    setLoadingList(true);
    try {
      const res = await fetch(
        `/api/admin/documents?siteKey=${encodeURIComponent(key)}`,
        { credentials: "include" }
      );
      if (res.ok) {
        const data = await res.json();
        setDocuments(Array.isArray(data.documents) ? data.documents : []);
      }
    } finally {
      setLoadingList(false);
    }
  }, []);

  useEffect(() => {
    if (!siteKey && sites[0]?.siteKey) {
      setSiteKey(sites[0].siteKey);
    }
  }, [siteKey, sites]);

  useEffect(() => {
    if (siteKey) {
      void loadDocuments(siteKey);
    }
  }, [siteKey, loadDocuments]);

  if (sites.length === 0) return null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!siteKey) return;
    setSubmitting(true);
    setError(null);
    setMessage(null);

    try {
      let res: Response;
      if (file) {
        const form = new FormData();
        form.append("siteKey", siteKey);
        if (title.trim()) form.append("title", title.trim());
        if (sourceUrl.trim()) form.append("sourceUrl", sourceUrl.trim());
        form.append("file", file);
        res = await fetch("/api/admin/documents", {
          method: "POST",
          credentials: "include",
          body: form,
        });
      } else {
        res = await fetch("/api/admin/documents", {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            siteKey,
            title: title.trim(),
            content: content.trim(),
            sourceUrl: sourceUrl.trim() || undefined,
          }),
        });
      }

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || `Erreur HTTP ${res.status}`);
        return;
      }

      setTitle("");
      setSourceUrl("");
      setContent("");
      setFile(null);
      setMessage(
        `Document « ${data.document?.title} » indexé (${data.document?.chunkCount} chunks).`
      );
      await loadDocuments(siteKey);
    } catch {
      setError("Impossible d'envoyer le document.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDelete(id: string) {
    setError(null);
    const res = await fetch(
      `/api/admin/documents?siteKey=${encodeURIComponent(siteKey)}&id=${encodeURIComponent(id)}`,
      { method: "DELETE", credentials: "include" }
    );
    if (res.ok) {
      setDocuments((prev) => prev.filter((d) => d.id !== id));
    } else {
      setError("Suppression impossible.");
    }
  }

  return (
    <section className="mt-8 rounded-2xl border border-[var(--border)] bg-white p-6">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h2 className="text-lg font-bold tracking-tight">
            Base de connaissances — Documents (Markdown / TXT / PDF)
          </h2>
          <p className="mt-1 text-xs text-[var(--muted)]">
            Ajoutez des fiches produit, FAQ ou PDF en complément du crawl web.
            Les documents sont conservés lors des réindexations automatiques.
          </p>
        </div>
        <select
          value={siteKey}
          onChange={(e) => setSiteKey(e.target.value)}
          className="rounded-lg border border-[var(--border)] bg-white px-3 py-1.5 text-sm"
        >
          {sites.map((s) => (
            <option key={s.siteKey} value={s.siteKey}>
              {s.name}
            </option>
          ))}
        </select>
      </div>

      <form onSubmit={handleSubmit} className="mt-4 space-y-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Titre (ex. Grille tarifaire 2026)"
            className="rounded-lg border border-[var(--border)] bg-white px-3 py-2 text-sm"
          />
          <input
            type="url"
            value={sourceUrl}
            onChange={(e) => setSourceUrl(e.target.value)}
            placeholder="URL de citation optionnelle (https://…)"
            className="rounded-lg border border-[var(--border)] bg-white px-3 py-2 text-sm"
          />
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <input
            type="file"
            accept=".md,.markdown,.txt,.pdf,text/markdown,text/plain,application/pdf"
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
            className="text-xs text-[var(--muted)] file:mr-3 file:rounded-lg file:border file:border-[var(--border)] file:bg-slate-50 file:px-3 file:py-1.5 file:text-xs file:font-medium file:text-slate-700"
          />
          {file && (
            <button
              type="button"
              onClick={() => setFile(null)}
              className="text-xs text-red-600 underline"
            >
              Retirer le fichier
            </button>
          )}
        </div>

        {!file && (
          <textarea
            value={content}
            onChange={(e) => setContent(e.target.value)}
            rows={4}
            placeholder="Ou collez directement du texte / Markdown ici…"
            className="w-full rounded-lg border border-[var(--border)] bg-white px-3 py-2 text-sm"
          />
        )}

        <div className="flex items-center gap-3">
          <button
            type="submit"
            disabled={submitting || (!file && (!title.trim() || !content.trim()))}
            className="rounded-lg bg-[var(--accent)] px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
          >
            {submitting ? "Indexation…" : "Ajouter au RAG"}
          </button>
          {message && <span className="text-xs text-emerald-700">{message}</span>}
          {error && <span className="text-xs text-red-700">{error}</span>}
        </div>
      </form>

      <div className="mt-5">
        {loadingList ? (
          <p className="text-xs text-[var(--muted)]">Chargement des documents…</p>
        ) : documents.length === 0 ? (
          <p className="text-xs text-[var(--muted)]">
            Aucun document personnalisé pour ce site.
          </p>
        ) : (
          <ul className="divide-y divide-[var(--border)] rounded-xl border border-[var(--border)]">
            {documents.map((doc) => (
              <li
                key={doc.id}
                className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-xs"
              >
                <div>
                  <span className="font-semibold text-slate-900">
                    {doc.title}
                  </span>
                  <span className="ml-2 text-[var(--muted)]">
                    {doc.chunkCount} chunk{doc.chunkCount > 1 ? "s" : ""} ·{" "}
                    {doc.charCount.toLocaleString("fr-FR")} car.
                    {doc.filename ? ` · ${doc.filename}` : ""}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => handleDelete(doc.id)}
                  className="rounded border border-red-200 px-2.5 py-1 text-red-700 hover:bg-red-50"
                >
                  Supprimer
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
