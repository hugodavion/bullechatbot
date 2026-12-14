import { evaluateRagRetrieval, type RagEvalCase } from "../src/lib/index/eval";
import type { ContentChunk } from "../src/lib/types";

const CORPUS: ContentChunk[] = [
  {
    id: "install-1",
    url: "https://bullechatbot.vercel.app/#playground",
    title: "Installation du widget Bulle",
    text: "Collez une seule balise script avant la fermeture du body avec data-site-key et data-api. Le widget JS vanilla pèse moins de 30 Ko sans dépendance.",
  },
  {
    id: "rag-1",
    url: "https://bullechatbot.vercel.app/#architecture",
    title: "Pipeline RAG hybride",
    text: "Bulle combine embeddings vectoriels mistral-embed, recherche par mots-clés normalisés et boost de la page courante pour éviter les hallucinations.",
  },
  {
    id: "proxy-1",
    url: "https://bullechatbot.vercel.app/docs/integration",
    title: "Proxy same-origin et bloqueurs de pub",
    text: "En production, configurez data-proxy same-origin pour relayer les requêtes via /api/bulle sur votre propre domaine et éviter les blocages adblock.",
  },
  {
    id: "security-1",
    url: "https://bullechatbot.vercel.app/docs/security",
    title: "Sécurité, CORS et quotas journaliers",
    text: "Chaque site dispose d'une clé dédiée avec restriction CORS par domaine, rate-limiting Upstash Redis, quotas journaliers et webhooks signés HMAC.",
  },
  {
    id: "ollama-1",
    url: "https://bullechatbot.vercel.app/docs/models",
    title: "Modèles IA Mistral et Ollama",
    text: "En développement local utilisez Ollama avec llama3.2 gratuitement. En production sur Vercel, Mistral Small assure des réponses rapides et hébergées en Europe.",
  },
  {
    id: "cron-1",
    url: "https://bullechatbot.vercel.app/docs/cron",
    title: "Réindexation automatique hebdomadaire",
    text: "Un cron Vercel protégé par CRON_SECRET réindexe automatiquement les sites périmés à partir de leur sitemap XML et des données Schema.org JSON-LD.",
  },
  {
    id: "docs-1",
    url: "doc://faq-tarifs",
    title: "Grille tarifaire et facturation",
    text: "Le forfait Starter est gratuit jusqu'à 50 messages par jour. L'offre Pro inclut la journalisation des conversations, l'export CSV et le support prioritaire.",
  },
  {
    id: "rgpd-1",
    url: "https://bullechatbot.vercel.app/docs/privacy",
    title: "Confidentialité et RGPD",
    text: "L'hébergement s'effectue en région Paris cdg1. Les conversations ne sont enregistrées que si l'option est activée, avec purge automatique selon la durée de rétention.",
  },
];

const CASES: RagEvalCase[] = [
  {
    id: "q1-install",
    query: "Comment installer le widget script sur mon site ?",
    expectedUrl: "https://bullechatbot.vercel.app/#playground",
  },
  {
    id: "q2-rag",
    query: "Comment fonctionne la recherche hybride embeddings et mots-clés ?",
    expectedUrl: "https://bullechatbot.vercel.app/#architecture",
  },
  {
    id: "q3-adblock",
    query: "Comment éviter les blocages adblock avec un proxy ?",
    expectedUrl: "https://bullechatbot.vercel.app/docs/integration",
  },
  {
    id: "q4-security",
    query: "Quelles protections CORS, rate-limiting et HMAC existent ?",
    expectedUrl: "https://bullechatbot.vercel.app/docs/security",
  },
  {
    id: "q5-ollama",
    query: "Peut-on utiliser Ollama en local gratuitement ?",
    expectedUrl: "https://bullechatbot.vercel.app/docs/models",
  },
  {
    id: "q6-cron",
    query: "Comment marche la réindexation automatique avec le sitemap ?",
    expectedUrl: "https://bullechatbot.vercel.app/docs/cron",
  },
  {
    id: "q7-custom-doc",
    query: "Qu'inclut l'offre Pro et l'export CSV ?",
    expectedUrl: "doc://faq-tarifs",
  },
  {
    id: "q8-rgpd",
    query: "Où sont hébergées les données et quelle est la politique RGPD ?",
    expectedUrl: "https://bullechatbot.vercel.app/docs/privacy",
  },
];

async function main() {
  const summary = await evaluateRagRetrieval(CORPUS, CASES, 3);

  console.log("\n=== Bulle RAG Retrieval Benchmark ===");
  for (const r of summary.results) {
    const status = r.passed ? "PASS" : "FAIL";
    const rankStr = r.rank ? `#${r.rank}` : "miss";
    console.log(
      `[${status}] ${r.id.padEnd(15)} rank=${rankStr.padEnd(4)} score=${r.topScore.toFixed(3)} (${r.latencyMs}ms)`
    );
  }

  console.log("-------------------------------------");
  console.log(
    `Hit@1: ${(summary.hitAt1 * 100).toFixed(1)}% | Hit@${summary.topK}: ${(summary.hitAtK * 100).toFixed(1)}% | MRR: ${summary.mrr.toFixed(3)} | Avg latency: ${summary.avgLatencyMs}ms`
  );

  if (summary.hitAtK < 0.9 || summary.mrr < 0.8) {
    console.error("Benchmark threshold not met (expected Hit@3 >= 90%, MRR >= 0.80).");
    process.exit(1);
  }
}

void main();
