"use client";

import { useState } from "react";

const COLOR_PRESETS = [
  { label: "Bleu", value: "#2563eb" },
  { label: "Émeraude", value: "#0f766e" },
  { label: "Indigo", value: "#4f46e5" },
  { label: "Terracotta", value: "#c2410c" },
  { label: "Ardoise", value: "#0f172a" },
] as const;

interface HomePlaygroundProps {
  baseUrl: string;
  widgetPath: string;
  siteKey: string;
}

/** Interactive configurator: live widget preview + 1-click snippet copy. */
export function HomePlayground({
  baseUrl,
  widgetPath,
  siteKey,
}: HomePlaygroundProps) {
  const [primaryColor, setPrimaryColor] = useState<string>("#2563eb");
  const [welcomeMessage, setWelcomeMessage] = useState<string>(
    "Bonjour ! Posez-moi une question sur ce site."
  );
  const [copied, setCopied] = useState(false);

  const snippet = `<script
  src="${baseUrl}${widgetPath}"
  data-site-key="${siteKey}"
  data-api="${baseUrl}"
  data-primary-color="${primaryColor}"
  defer
></script>`;

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(snippet);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      /* Clipboard may be restricted in non-secure contexts */
    }
  }

  return (
    <div className="grid gap-8 lg:grid-cols-12 lg:items-start">
      <div className="space-y-5 lg:col-span-7">
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--background)] p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="text-sm font-semibold">Couleur du thème</span>
            <div className="flex items-center gap-2">
              {COLOR_PRESETS.map((preset) => {
                const active = primaryColor.toLowerCase() === preset.value;
                return (
                  <button
                    key={preset.value}
                    type="button"
                    aria-label={`Couleur ${preset.label}`}
                    onClick={() => setPrimaryColor(preset.value)}
                    className={`h-7 w-7 rounded-full border-2 transition ${
                      active
                        ? "scale-110 border-slate-900 ring-2 ring-slate-900/15"
                        : "border-white shadow-sm hover:scale-105"
                    }`}
                    style={{ backgroundColor: preset.value }}
                  />
                );
              })}
              <input
                type="color"
                aria-label="Couleur personnalisée"
                value={primaryColor}
                onChange={(e) => setPrimaryColor(e.target.value)}
                className="h-7 w-7 cursor-pointer rounded-full border border-[var(--border)] bg-white p-0.5"
              />
            </div>
          </div>

          <div className="mt-4">
            <label
              htmlFor="bulle-welcome-input"
              className="block text-sm font-semibold"
            >
              Message d&apos;accueil
            </label>
            <input
              id="bulle-welcome-input"
              type="text"
              value={welcomeMessage}
              onChange={(e) => setWelcomeMessage(e.target.value)}
              maxLength={140}
              className="mt-2 w-full rounded-xl border border-[var(--border)] bg-white px-3.5 py-2 text-sm text-slate-900 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-500/15"
            />
          </div>
        </div>

        <div className="overflow-hidden rounded-2xl border border-slate-800 bg-[#0f172a] shadow-sm">
          <div className="flex items-center justify-between border-b border-slate-800 px-4 py-2.5">
            <span className="text-xs font-medium text-slate-400">
              index.html — avant &lt;/body&gt;
            </span>
            <button
              type="button"
              onClick={handleCopy}
              className="rounded-lg border border-slate-700 bg-slate-800/80 px-3 py-1 text-xs font-medium text-slate-100 transition hover:bg-slate-700"
            >
              {copied ? "Copié ✓" : "Copier le snippet"}
            </button>
          </div>
          <pre className="overflow-x-auto p-5 text-xs leading-relaxed text-slate-200 sm:text-sm">
            <code>{snippet}</code>
          </pre>
        </div>
      </div>

      <div className="lg:col-span-5">
        <div
          className="overflow-hidden rounded-2xl border border-[var(--border)] bg-white shadow-lg shadow-slate-900/5"
          aria-label="Aperçu du widget Bulle"
        >
          <div
            className="flex items-center justify-between px-4 py-3.5 text-white transition-colors"
            style={{ backgroundColor: primaryColor }}
          >
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-full bg-white/20 text-sm font-bold">
                B
              </div>
              <div>
                <p className="text-sm font-semibold leading-tight">Bulle</p>
                <p className="text-[11px] text-white/80">
                  En ligne · RAG hybride
                </p>
              </div>
            </div>
            <span className="rounded-full bg-white/15 px-2 py-0.5 text-[10px] font-medium">
              Aperçu live
            </span>
          </div>

          <div className="space-y-3 bg-slate-50/70 p-4 text-sm">
            <div className="max-w-[88%] rounded-2xl rounded-tl-sm border border-slate-200/80 bg-white px-3.5 py-2.5 text-slate-700 shadow-xs">
              {welcomeMessage || "Bonjour ! Comment puis-je vous aider ?"}
            </div>
            <div className="flex justify-end">
              <div
                className="max-w-[82%] rounded-2xl rounded-tr-sm px-3.5 py-2.5 text-white shadow-xs transition-colors"
                style={{ backgroundColor: primaryColor }}
              >
                Comment fonctionne l&apos;indexation ?
              </div>
            </div>
            <div className="max-w-[92%] rounded-2xl rounded-tl-sm border border-slate-200/80 bg-white px-3.5 py-2.5 text-slate-700 shadow-xs">
              <p>
                Bulle parcourt automatiquement votre sitemap, combine recherche
                sémantique + mots-clés et s&apos;appuie sur la page courante
                sans rien inventer.
              </p>
              <span className="mt-2 inline-block rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                Source : /#architecture
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 border-t border-[var(--border)] bg-white px-3.5 py-2.5">
            <div className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs text-slate-400">
              Posez votre question…
            </div>
            <span
              className="rounded-xl px-3 py-1.5 text-xs font-semibold text-white transition-colors"
              style={{ backgroundColor: primaryColor }}
            >
              Envoyer
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

declare global {
  interface Window {
    Bulle?: {
      open: () => void;
      ask: (question: string) => void;
    };
  }
}

const DEMO_PROMPTS = [
  "Comment fonctionne le RAG hybride ?",
  "Comment intégrer Bulle sur mon site ?",
  "Quelles protections contre les abus existent ?",
] as const;

/** Hero button that opens the real floating Bulle widget on the page. */
export function TryWidgetButton() {
  function openWidget() {
    if (window.Bulle?.open) {
      window.Bulle.open();
      return;
    }
    const directToggle = document.querySelector<HTMLButtonElement>(
      ".bulle-toggle"
    );
    if (directToggle) {
      directToggle.click();
      return;
    }
    for (const el of Array.from(document.querySelectorAll("*"))) {
      if (el.shadowRoot) {
        const btn =
          el.shadowRoot.querySelector<HTMLButtonElement>(".bulle-toggle");
        if (btn) {
          btn.click();
          return;
        }
      }
    }
    document
      .getElementById("playground")
      ?.scrollIntoView({ behavior: "smooth" });
  }

  return (
    <button
      type="button"
      onClick={openWidget}
      className="cursor-pointer rounded-xl bg-[var(--accent)] px-5 py-3 text-sm font-semibold text-white shadow-sm shadow-blue-600/20 transition hover:bg-blue-700"
    >
      Essayer Bulle en direct
    </button>
  );
}

/** One-click demo questions in the hero that open the live widget and ask immediately. */
export function DemoPromptChips() {
  function askDemo(question: string) {
    if (window.Bulle?.ask) {
      window.Bulle.ask(question);
      return;
    }
    document
      .getElementById("playground")
      ?.scrollIntoView({ behavior: "smooth" });
  }

  return (
    <div className="mt-5 flex flex-wrap items-center gap-2">
      <span className="text-xs font-medium text-[var(--muted)]">
        Tester en 1 clic :
      </span>
      {DEMO_PROMPTS.map((q) => (
        <button
          key={q}
          type="button"
          onClick={() => askDemo(q)}
          className="cursor-pointer rounded-full border border-blue-200/80 bg-white/90 px-3 py-1 text-xs font-medium text-slate-700 transition hover:border-blue-400 hover:text-[var(--accent)]"
        >
          {q}
        </button>
      ))}
    </div>
  );
}
