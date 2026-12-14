# Bulle

[![CI](https://github.com/hugodavion/bullechatbot/actions/workflows/ci.yml/badge.svg)](https://github.com/hugodavion/bullechatbot/actions/workflows/ci.yml)

![bullechatbot.vercel.app](docs/screenshot.png)

Assistant IA embarquable pour sites web — widget JS + API Next.js.

| | |
|---|---|
| **URL production** | https://bullechatbot.vercel.app |
| **Dépôt GitHub** | [github.com/hugodavion/bullechatbot](https://github.com/hugodavion/bullechatbot) |
| **Notes techniques** | [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) |
| **Intégration client** | [docs/INTEGRATION.md](docs/INTEGRATION.md) |

Bulle tourne sur le **port 3001** en local pour éviter le conflit avec bulletonsite (3000).

## Stack & fonctionnalités

- **Next.js 15** (App Router) + TypeScript + Tailwind CSS 4
- **RAG hybride** : crawl sitemap + Schema.org JSON-LD, fusion embeddings (`mistral-embed`) + mots-clés + boost page courante
- **Ingestion de documents** : ajout de fichiers **Markdown, TXT et PDF** (ou texte collé) depuis `/admin`, conservés lors des réindexations web
- **Citations cliquables & feedback** : sources RAG transmises via `X-Bulle-Sources` et votes `👍 / 👎` par réponse (`POST /api/feedback`)
- **Widget embarquable** (`public/widget/bulle.js`, < 30 Ko, 0 dépendance) avec API `window.Bulle.open()` / `window.Bulle.ask()`
- **Tableau de bord `/admin`** : observabilité par site (latence moyenne/p95, tokens, coût EUR estimé, taux de satisfaction), **RAG Inspector** (« Tester une question » avec détail des scores), gestion des documents et **export JSON / CSV** (conversations & feedbacks)
- **Qualité & CI** : tests unitaires, tests E2E Playwright, benchmark RAG (`npm run eval`) et endpoint `/api/health`
- **Persistance Vercel Blob** (sites, index, documents, analytics, quotas) + **Upstash Redis** optionnel pour le rate-limit distribué

### Services en production

| Service | Requis | Rôle |
|---|---|---|
| Vercel | oui | Hébergement, API, cron hebdomadaire |
| Vercel Blob | oui | Config sites, index RAG, stats, quotas |
| Mistral | oui | Réponses IA + embeddings |
| Upstash Redis | non | Rate limit minute partagé entre instances (optionnel) |

Sans Upstash, le rate limit court terme (chat, sync, connexion admin) tourne en mémoire par instance — suffisant en trafic normal, mais non partagé entre plusieurs instances Vercel simultanées. Avec Upstash configuré, les trois limiteurs basculent automatiquement en mode distribué (Redis, fenêtre glissante). Les quotas journaliers (50 chats, 3 syncs par site) restent centralisés dans Blob dans tous les cas — c'est la barrière principale contre les coûts IA incontrôlés.

## Démarrage rapide

```bash
npm install
cp .env.example .env
npm run dev
```

→ http://localhost:3001

## Dev vs production

| Environnement | Provider | Pourquoi |
|---|---|---|
| **Local** (`npm run dev`) | `ollama` | Gratuit, sur la machine |
| **Vercel** (prod) | `mistral` | API Mistral directe, fiable |

Le widget sur un site client **n'exécute pas l'IA**. Il envoie les messages à l'API Bulle (Vercel), qui appelle Mistral :

```
Visiteur → widget JS → /api/chat (Vercel) → Mistral → stream
```

## Déployer sur Vercel

1. Variables sur Vercel :
   ```
   BULLE_PROVIDER=mistral
   BULLE_MODEL=mistral-small-latest
   MISTRAL_API_KEY=...
   BULLE_ADMIN_SECRET=...
   NEXT_PUBLIC_BULLE_URL=https://bullechatbot.vercel.app
   BLOB_READ_WRITE_TOKEN=...
   CRON_SECRET=...
   ```
2. Sur les sites clients :
   ```html
   <script
     src="https://bullechatbot.vercel.app/widget/bulle.js"
     data-site-key="bulle_..."
     data-api="https://bullechatbot.vercel.app"
     defer
   ></script>
   ```

Voir [DEPLOY.md](DEPLOY.md) pour le détail.

## Modèles IA

### Ollama (local)

```bash
ollama pull llama3.2
```

```env
BULLE_PROVIDER=ollama
BULLE_MODEL=llama3.2
```

### Mistral (production)

```env
BULLE_PROVIDER=mistral
BULLE_MODEL=mistral-small-latest
MISTRAL_API_KEY=...
```

Avec `MISTRAL_API_KEY`, Bulle indexe aussi les embeddings (`mistral-embed`) pour un RAG plus précis.

## Multi-sites

Chaque client a sa propre clé site. Création via l'API admin :

```bash
curl -X POST https://bullechatbot.vercel.app/api/sites \
  -H "Authorization: Bearer $BULLE_ADMIN_SECRET" \
  -H "Content-Type: application/json" \
  -d '{"name":"Mon client","domain":"monsite.fr"}'
```

Les sites sont persistés dans Vercel Blob. Tableau de bord : `/admin` (jauges de consommation, quotas, indexation, édition des sites).

## Intégration site externe

Snippet direct (dev ou sites sans proxy) :

```html
<script
  src="http://localhost:3001/widget/bulle.js"
  data-site-key="bulle_votre_cle"
  data-api="http://localhost:3001"
  defer
></script>
```

En production, préférer le **proxy same-origin** pour éviter les blocages adblock : voir [docs/INTEGRATION.md](docs/INTEGRATION.md).

Générer une clé : `npm run generate-site-key`

## Variables d'environnement

| Variable | Description |
|---|---|
| `BULLE_PROVIDER` | `ollama` ou `mistral` |
| `BULLE_MODEL` | Nom du modèle |
| `MISTRAL_API_KEY` | Clé API Mistral (chat + embeddings) |
| `BULLE_ADMIN_SECRET` | Secret pour créer des sites et accéder à `/admin` |
| `BLOB_READ_WRITE_TOKEN` | Persistance index, sites, analytics et quotas |
| `CRON_SECRET` | Protection du cron de re-indexation |
| `NEXT_PUBLIC_BULLE_URL` | URL publique du serveur Bulle |
| `BULLE_CRAWL_MAX_PAGES` | Limite de pages crawlées (défaut : 30) |
| `BULLE_DEFAULT_MAX_CHATS_PER_DAY` | Quota chats / jour des nouveaux sites (défaut : 50) |
| `BULLE_DEFAULT_MAX_SYNCS_PER_DAY` | Quota syncs / jour des nouveaux sites (défaut : 3) |
| `BULLE_MAX_OUTPUT_TOKENS` | Longueur max d'une réponse IA générée, coupe-circuit coût (défaut : 800) |
| `BULLE_MAX_MESSAGE_LENGTH` | Longueur max d'un message utilisateur (défaut : 2000) |
| `BULLE_MAX_CHAT_MESSAGES` | Nombre max de messages envoyés par requête chat (défaut : 20) |
| `BULLE_CHAT_RATE_LIMIT` / `BULLE_CHAT_RATE_WINDOW_MS` | Requêtes chat par IP et par fenêtre (défaut : 30 / 60000 ms) |
| `BULLE_SYNC_RATE_LIMIT` / `BULLE_SYNC_RATE_WINDOW_MS` | Requêtes de synchronisation par IP et par fenêtre (défaut : 5 / 3600000 ms) |
| `BULLE_ADMIN_LOGIN_RATE_LIMIT` / `BULLE_ADMIN_LOGIN_RATE_WINDOW_MS` | Tentatives de connexion admin par IP et par fenêtre (défaut : 5 / 900000 ms) |
| `UPSTASH_REDIS_REST_URL` | Rate limit / locks / quotas distribués entre instances Vercel (optionnel, recommandé en prod) |
| `UPSTASH_REDIS_REST_TOKEN` | Token Upstash associé |
| `BULLE_WEBHOOK_SECRET` | Secret HMAC des webhooks (`X-Bulle-Signature: v1=…`) ; sinon `BULLE_ADMIN_SECRET` |

## Scripts

```bash
npm run dev       # Next dev :3001
npm run build     # build widget versionné + Next.js production
npm run start     # serveur prod local
npm run lint      # ESLint
npm run test      # tests unitaires
npm run test:e2e  # tests E2E Playwright
npm run eval      # benchmark retrieval RAG (Hit@1, Hit@3, MRR)
```

## Contact

- Hugo Davion — [bulletonsite.com](https://bulletonsite.com)

## Licence

[GNU AGPL-3.0](LICENSE) — © 2026 Hugo Davion.
