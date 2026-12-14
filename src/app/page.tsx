import Script from "next/script";
import pkg from "../../package.json";
import {
  getBullePublicUrl,
  getDemoSiteKey,
  getWidgetScriptPath,
} from "@/lib/demo";
import {
  DemoPromptChips,
  HomePlayground,
  TryWidgetButton,
} from "@/components/HomePlayground";

const baseUrl = getBullePublicUrl();

const PIPELINE_STEPS = [
  {
    step: "01",
    title: "Crawl & Schema.org",
    desc: "Découverte du sitemap, extraction propre du HTML et des données structurées JSON-LD.",
  },
  {
    step: "02",
    title: "Indexation hybride",
    desc: "Découpage en chunks + fusion des scores embeddings vectoriels et recherche par mots-clés.",
  },
  {
    step: "03",
    title: "Contexte de la page",
    desc: "Boost automatique du contenu affiché sous les yeux du visiteur et suggestions contextuelles.",
  },
  {
    step: "04",
    title: "Streaming & garde-fous",
    desc: "Réponses streamées (AI SDK v6, Mistral / Ollama) avec quotas journaliers et anti-hallucination.",
  },
] as const;

const METRICS = [
  { value: "< 30 Ko", label: "Widget JS vanilla (0 dépendance)" },
  { value: "Hybride", label: "Embeddings + mots-clés + page" },
  { value: "EU (cdg1)", label: "Déployé à Paris · RGPD" },
  { value: "v" + pkg.version, label: "Tests unitaires & E2E Playwright" },
] as const;

export default async function Home() {
  const siteKey = await getDemoSiteKey();
  const widgetPath = getWidgetScriptPath();

  return (
    <main className="min-h-screen">
      <header className="sticky top-0 z-30 border-b border-[var(--border)] bg-white/85 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--accent)] text-base font-bold text-white shadow-xs">
              B
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-base font-bold tracking-tight">Bulle</h1>
                <span className="rounded-full bg-[var(--accent-light)] px-2 py-0.5 text-[11px] font-semibold text-[var(--accent)]">
                  v{pkg.version}
                </span>
              </div>
              <p className="text-xs text-[var(--muted)]">
                Assistant IA embarquable
              </p>
            </div>
          </div>

          <nav className="flex items-center gap-5 text-sm">
            <a
              href="#playground"
              className="hidden text-[var(--muted)] transition hover:text-[var(--foreground)] sm:inline"
            >
              Playground
            </a>
            <a
              href="#architecture"
              className="hidden text-[var(--muted)] transition hover:text-[var(--foreground)] sm:inline"
            >
              Architecture
            </a>
            <a
              href="/admin"
              className="text-[var(--muted)] transition hover:text-[var(--foreground)]"
            >
              Administration
            </a>
            <a
              href="https://github.com/hugodavion/bullechatbot"
              target="_blank"
              rel="noreferrer"
              className="rounded-lg border border-[var(--border)] bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
            >
              GitHub
            </a>
          </nav>
        </div>
      </header>

      <section className="hero-surface border-b border-[var(--border)]">
        <div className="mx-auto max-w-6xl px-6 py-20 sm:py-24">
          <div className="max-w-3xl">
            <div className="inline-flex items-center gap-2 rounded-full border border-blue-200/80 bg-white/90 px-3 py-1 text-xs font-semibold text-[var(--accent)] shadow-2xs">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
              RAG hybride · Multi-LLM (Mistral / Ollama) · Next.js 15
            </div>

            <h2 className="mt-5 text-4xl font-extrabold leading-[1.12] tracking-tight text-slate-900 sm:text-5xl">
              Un assistant IA qui connaît vraiment votre site.
            </h2>
            <p className="mt-5 max-w-2xl text-base leading-relaxed text-[var(--muted)] sm:text-lg">
              Ajoutez Bulle en une balise{" "}
              <code className="rounded bg-slate-200/70 px-1.5 py-0.5 text-sm text-slate-800">
                &lt;script&gt;
              </code>
              . Il crawle vos pages, construit un index hybride et répond en
              streaming aux visiteurs avec des garde-fous anti-invention.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-3">
              <TryWidgetButton />
              <a
                href="#playground"
                className="rounded-xl border border-[var(--border)] bg-white px-5 py-3 text-sm font-semibold text-slate-800 transition hover:bg-slate-50"
              >
                Configurer &amp; copier le snippet
              </a>
            </div>
            <DemoPromptChips />
          </div>

          <div className="mt-14 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {METRICS.map((m) => (
              <div
                key={m.label}
                className="rounded-2xl border border-[var(--border)] bg-white/90 p-5 shadow-2xs"
              >
                <p className="text-xl font-extrabold tracking-tight text-slate-900">
                  {m.value}
                </p>
                <p className="mt-1 text-xs font-medium text-[var(--muted)]">
                  {m.label}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section id="playground" className="bg-white py-20">
        <div className="mx-auto max-w-6xl px-6">
          <div className="mb-10 max-w-2xl">
            <p className="text-xs font-bold uppercase tracking-wider text-[var(--accent)]">
              Intégration en 30 secondes
            </p>
            <h2 className="mt-2 text-2xl font-bold tracking-tight sm:text-3xl">
              Personnalisez et copiez votre snippet
            </h2>
            <p className="mt-2 text-sm text-[var(--muted)] sm:text-base">
              Testez les couleurs et le message d&apos;accueil en direct, puis
              collez la balise avant{" "}
              <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs text-slate-800">
                &lt;/body&gt;
              </code>
              .
            </p>
          </div>

          <HomePlayground
            baseUrl={baseUrl}
            widgetPath={widgetPath}
            siteKey={siteKey}
          />
        </div>
      </section>

      <section
        id="architecture"
        className="border-t border-[var(--border)] bg-[var(--background)] py-20"
      >
        <div className="mx-auto max-w-6xl px-6">
          <div className="mb-10 max-w-2xl">
            <p className="text-xs font-bold uppercase tracking-wider text-[var(--accent)]">
              Sous le capot
            </p>
            <h2 className="mt-2 text-2xl font-bold tracking-tight sm:text-3xl">
              Un pipeline RAG pensé pour la production
            </h2>
          </div>

          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {PIPELINE_STEPS.map((item) => (
              <div
                key={item.step}
                className="rounded-2xl border border-[var(--border)] bg-white p-6 shadow-2xs"
              >
                <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--accent-light)] font-mono text-xs font-bold text-[var(--accent)]">
                  {item.step}
                </span>
                <h3 className="mt-4 text-base font-bold">{item.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-[var(--muted)]">
                  {item.desc}
                </p>
              </div>
            ))}
          </div>

          <div className="mt-10 grid gap-6 lg:grid-cols-2">
            <div className="rounded-2xl border border-[var(--border)] bg-white p-6">
              <h3 className="text-base font-bold">API d&apos;enregistrement</h3>
              <p className="mt-1.5 text-sm text-[var(--muted)]">
                Provisionnez un site par API pour générer sa clé dédiée et
                restreindre son domaine autorisé.
              </p>
              <pre className="mt-4 overflow-x-auto rounded-xl border border-slate-200 bg-slate-950 p-4 text-xs leading-relaxed text-slate-200">
                <code>{`POST ${baseUrl}/api/sites
Authorization: Bearer <BULLE_ADMIN_SECRET>
{
  "name": "Mon site",
  "domain": "monsite.fr",
  "welcomeMessage": "Bonjour !",
  "primaryColor": "#2563eb"
}`}</code>
              </pre>
            </div>

            <div className="rounded-2xl border border-[var(--border)] bg-white p-6">
              <h3 className="text-base font-bold">Sécurité &amp; exploitation</h3>
              <p className="mt-1.5 text-sm text-[var(--muted)]">
                Conçu pour être hébergé en multi-tenant avec maîtrise des coûts
                et supervision simple.
              </p>
              <ul className="mt-4 space-y-2.5 text-sm text-slate-700">
                <li>
                  • <strong>CORS strict par domaine</strong> et proxy
                  same-origin optionnel
                </li>
                <li>
                  • <strong>Rate-limiting Upstash Redis</strong> + quotas
                  journaliers par site
                </li>
                <li>
                  • <strong>Webhooks signés HMAC</strong> et réindexation cron
                  automatique
                </li>
                <li>
                  • <strong>Monitoring</strong> via{" "}
                  <a
                    href="/api/health"
                    className="font-mono text-xs text-[var(--accent)] underline"
                  >
                    GET /api/health
                  </a>{" "}
                  et en-têtes CSP / HSTS stricts
                </li>
              </ul>
            </div>
          </div>
        </div>
      </section>

      <footer className="border-t border-[var(--border)] bg-white py-8">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-6 text-xs text-[var(--muted)]">
          <p>Bulle v{pkg.version} — Assistant IA embarquable</p>
          <div className="flex items-center gap-5">
            <a href="/admin" className="hover:text-[var(--foreground)]">
              Administration
            </a>
            <a href="/api/health" className="hover:text-[var(--foreground)]">
              API Health
            </a>
            <a
              href="https://github.com/hugodavion/bullechatbot"
              target="_blank"
              rel="noreferrer"
              className="hover:text-[var(--foreground)]"
            >
              GitHub
            </a>
          </div>
        </div>
      </footer>

      <Script
        src={widgetPath}
        data-site-key={siteKey}
        strategy="lazyOnload"
      />
    </main>
  );
}
