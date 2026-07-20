# Déploiement Vercel — Bulle

URL production : **https://bullechatbot.vercel.app**

## Autonomie (install and forget)

À l'installation du widget, Bulle :

1. **Explore le site** (robots.txt, sitemap, pages liées, jusqu'à 30 pages par défaut)
2. **Indexe le contenu** (stocké dans Vercel Blob, avec embeddings Mistral si configuré)
3. **Répond avec RAG** (page actuelle + extraits pertinents du site)
4. **Se met à jour** chaque semaine (cron dimanche 4h)

Aucune config métier requise. Un script + une clé site.

## Services

Stack minimale (suffisante pour la prod actuelle) :

| Service | Rôle |
|---|---|
| **Vercel** | Hébergement, fonctions serverless, cron |
| **Vercel Blob** | Sites, index RAG, analytics, quotas |
| **Mistral** | Chat + embeddings |

Aucun autre service n'est requis.

## Variables Vercel (production)

### Requises

| Variable | Valeur |
|---|---|
| `BULLE_PROVIDER` | `mistral` |
| `BULLE_MODEL` | `mistral-small-latest` |
| `MISTRAL_API_KEY` | clé API Mistral |
| `BULLE_ADMIN_SECRET` | secret pour l'admin et la création de sites |
| `NEXT_PUBLIC_BULLE_URL` | `https://bullechatbot.vercel.app` |
| `BLOB_READ_WRITE_TOKEN` | auto via intégration Vercel Blob |
| `CRON_SECRET` | secret pour le cron de re-indexation |

### Bootstrap initial (premier site, optionnel après création via API)

| Variable | Valeur |
|---|---|
| `BULLE_SITE_KEY` | clé du site principal |
| `BULLE_SITE_DOMAINS` | domaines autorisés, séparés par virgules |
| `BULLE_SITE_NAME` | nom initial |

### Optionnelles

| Variable | Défaut | Rôle |
|---|---|---|
| `BULLE_DEFAULT_MAX_CHATS_PER_DAY` | `50` | quota chats / jour pour les nouveaux sites |
| `BULLE_DEFAULT_MAX_SYNCS_PER_DAY` | `3` | quota syncs / jour pour les nouveaux sites |
| `BULLE_MAX_OUTPUT_TOKENS` | `800` | longueur max d'une réponse IA (coupe-circuit coût) |
| `BULLE_MAX_MESSAGE_LENGTH` | `2000` | longueur max d'un message utilisateur |
| `BULLE_MAX_CHAT_MESSAGES` | `20` | nombre max de messages par requête chat |
| `BULLE_CHAT_RATE_LIMIT` / `BULLE_CHAT_RATE_WINDOW_MS` | `30` / `60000` | requêtes chat / IP / fenêtre (ms) |
| `BULLE_SYNC_RATE_LIMIT` / `BULLE_SYNC_RATE_WINDOW_MS` | `5` / `3600000` | syncs / IP / fenêtre (ms) |
| `BULLE_ADMIN_LOGIN_RATE_LIMIT` / `BULLE_ADMIN_LOGIN_RATE_WINDOW_MS` | `5` / `900000` | tentatives de connexion admin / IP / fenêtre (ms) |
| `UPSTASH_REDIS_REST_URL` | — | rate limit + locks d'index + quotas distribués |
| `UPSTASH_REDIS_REST_TOKEN` | — | token Upstash |
| `BULLE_WEBHOOK_SECRET` | — | signature HMAC des webhooks (`X-Bulle-Signature`) ; défaut = `BULLE_ADMIN_SECRET` |

## Rate limiting et coûts IA

Bulle empile trois protections, actives par défaut :

1. **Rate limit court terme** (chat, sync, connexion admin) : en mémoire par instance serverless sans Upstash (30 chats/min, 5 syncs/h, 5 tentatives admin/15 min, par IP), ou en Redis partagé entre toutes les instances Vercel avec Upstash. Protège contre les rafales et le bruteforce admin.
2. **Quotas journaliers centralisés** dans Blob (50 chats, 3 syncs par site par défaut, configurables par site). C'est la barrière principale contre une facture IA qui dérape : une fois le quota atteint, l'API répond `429` avec un message clair (`Quota journalier de conversations atteint`) jusqu'au lendemain UTC.
3. **Longueur max de réponse** (`BULLE_MAX_OUTPUT_TOKENS`, 800 tokens par défaut) : coupe la génération même si un prompt abusif tente de faire produire une réponse anormalement longue.

Les trois sont indépendantes de la présence d'Upstash : sans Upstash, seul le rate limit court terme repasse en mémoire (non partagé entre instances) — les quotas journaliers et le plafond de tokens restent pleinement actifs.

### Upstash (optionnel)

À configurer si le trafic devient significatif et que le rate limit court terme doit être partagé entre toutes les instances Vercel (chat, sync **et** connexion admin) :

1. Créer une base Redis sur [upstash.com](https://upstash.com) (région proche de `cdg1`)
2. Ajouter `UPSTASH_REDIS_REST_URL` et `UPSTASH_REDIS_REST_TOKEN` sur Vercel
3. Redéployer

Sans Upstash, tout fonctionne normalement. L'admin affiche « mémoire par instance » dans la section Plateforme.

## Nouveau client

1. Créer le site via l'API (recommandé) :
   ```bash
   curl -X POST https://bullechatbot.vercel.app/api/sites \
     -H "Authorization: Bearer $BULLE_ADMIN_SECRET" \
     -H "Content-Type: application/json" \
     -d '{"name":"Client XYZ","domain":"client.fr"}'
   ```
2. Récupérer la `siteKey` dans la réponse
3. Donner le snippet au client (voir [INTEGRATION.md](INTEGRATION.md))

Les sites sont persistés automatiquement dans Blob. Plus besoin de redéployer pour chaque client.

## Greffer sur un site client

```html
<script
  src="https://bullechatbot.vercel.app/widget/bulle.js"
  data-site-key="bulle_..."
  data-api="https://bullechatbot.vercel.app"
  defer
></script>
```

Le widget déclenche automatiquement `/api/index/sync` au premier chargement.

## Tableau de bord

https://bullechatbot.vercel.app/admin

Connexion avec `BULLE_ADMIN_SECRET`. Affiche les sites, l'état d'indexation, les jauges de consommation, les alertes quota (80 % / 100 %), les erreurs API récentes et les statistiques cumulées.

## Commandes utiles

```bash
npm run generate-site-key    # nouvelle clé site (manuel)
npm run test                 # tests unitaires
npx vercel deploy --prod     # redéployer
npx vercel env ls            # voir les variables
```

## Forcer une re-indexation

Depuis le site client (widget ou curl avec `Origin` autorisé) :

```bash
curl -X POST https://bullechatbot.vercel.app/api/index/sync \
  -H "Content-Type: application/json" \
  -d '{"siteKey":"bulle_...","force":true}'
```

Depuis l'admin (sans contrainte d'origine) :

```bash
curl -X POST https://bullechatbot.vercel.app/api/admin/reindex \
  -H "Authorization: Bearer $BULLE_ADMIN_SECRET" \
  -H "Content-Type: application/json" \
  -d '{"siteKey":"bulle_...","force":true}'
```

## Sécurité

- `GET /api/sites` sans `siteKey` : réservé à l'admin (Bearer token)
- `GET /api/sites?siteKey=...` : config publique du widget (sans la clé)
- `POST/PATCH /api/sites` : admin uniquement
- Les clés API Mistral ne quittent jamais le serveur
