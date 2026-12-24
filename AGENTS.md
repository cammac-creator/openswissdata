# OpenSwissData

En veille propre depuis le 08.12.2026, son choix : « Une veille propre, dès maintenant » (plus aucune heure hors pannes ; le 31.01.2027, les trois signaux relus). Boutique : « La garder telle quelle ». Aucun travail neuf avant un signal ; une piste distincte passe par Radar (`~/radar`).

Ce que c'est : données publiques suisses (TARES, FINMA ; NOGA/NACE/ISIC retirées de la vente) vendues en fichiers signés, et un serveur MCP gratuit. Dépôt GitHub public, production Railway. État, décisions et journal : `~/.collaboration-agents/projets/openswissdata/` (ETAT.md, DECISIONS.md, JOURNAL.md). Preuves et rapports privés : `docs/internal/`, ignoré par Git, jamais publié ni cité dans un fichier public.

## Règles dures

- Ne jamais pousser une branche ou une copie créée avant le 29.09.2026 14 h 40 : l'historique a été réécrit ce jour-là pour retirer des contacts de prospection ; une vieille branche les remettrait. Tenu par le crochet `.git/hooks/pre-push` ; le relecteur le vérifie (`git merge-base --is-ancestor e304381 HEAD`). Repartir d'`origin/main` ou d'une copie neuve.
- Ne citer aucun ancien numéro de révision d'avant la réécriture dans un fichier public : GitHub les sert encore à qui les connaît. Aucun crochet ne le tient.
- Les commandes `etl:*` publient pour de vrai : jamais comme essai (README). Les essais passent par les simulations (`TARES_DRY_RUN=1`, workflows manuels qui démarrent en simulation).
- La référence du canari ne se réinitialise jamais seule.
- Rapprochement exact seulement ; ne jamais nommer ni lier une entrée de la liste d'alerte dans un texte public ; un OS (LEFin) n'est jamais une affiliation OAR. Raison : on parle de sociétés et de personnes réelles.
- Aucune donnée de client, preuve privée, domaine de client, nom de personne ni secret dans ce dépôt public.

<!-- Le relecteur (.claude/agents/relecteur.md) cite ce titre et ses deux listes : ne pas les renommer. -->
## Carte des actions et frontière de l'argent

Seuls les cas BOUTON sont à Claude-Alain. Hors de cette ligne, l'agent avance seul et prouve.

| Niveau | Actions d'OpenSwissData |
|---|---|
| AUTO (fait et prouvé, sans attendre) | lire le dépôt, la production en GET, GitHub, contact@ en lecture seule par le CRM ; tests, build, `evaluate-search`, simulations (`TARES_DRY_RUN=1`, workflows manuels en simulation) ; PR en brouillon dans ce dépôt ; fiche de chantier ; page privée de rapport ; retirer une tâche locale (launchd) qui ne sert plus, après preuve qu'aucun autre projet n'en dépend |
| RELU (relecteur, tests et jeux de référence verts avant la mise en ligne) | fusion sur main et publication Railway après CI verte ; texte public qui ne promet rien (guides, page de test sans prix) ; adoption d'une nouvelle empreinte du canari avec la comparaison collée ; migration additive avec sauvegarde préalable ; ajouter un cas, une promesse, une source au canari, une règle qui resserre |
| BOUTON (proposition écrite, Claude-Alain décide) | F1 toute écriture vers Stripe · F2 tout diff sur un chemin financier (liste ci-dessous) · F3 variable, plan ou service Railway, domaine, création de clé · F4 message à un client, prospect, OAR, association, autorité ou annuaire ; publication npm ou registre MCP, nouvelle version d'un paquet déjà publié comprise ; texte public qui promet un prix, un délai ou une conformité · F5 toute exécution sur clé API payante (budget du projet : 0) · F6 restauration, effacement manuel, réécriture d'historique, `etl:*` réel lancé à la main · F7 retirer ou assouplir un garde-fou (workflows, `.claude/`, hook, règle GitHub, jeux de référence, référence du canari, tests qui gardent l'argent) · F8 inscription payante, acceptation de conditions, partenariat |

- Un BOUTON se prépare par écrit dans la fiche de chantier (ce qui change, montant ou destinataire, avis), puis se pose sur une page de choix ; on exécute après sa réponse, notée dans la fiche, et on colle la preuve.
- F7 : ajouter un garde-fou qui resserre est RELU ; le retirer ou l'assouplir est BOUTON.
- Chemins F2 : `web/src/lib/offers.ts`, `src/db/seed.ts`, `web/src/components/PricingPage.astro`, `web/src/scripts/pricing.ts`, `web/src/pages/**/pricing.astro`, `src/mcp/oauth/quota.ts`, `src/mcp/oauth/scopes.ts`, `src/legal/**`, `web/src/content/legal*.ts`, `web/src/components/LegalPage.astro`, `web/src/pages/**/legal/**`, `web/src/lib/customer-care.ts`, `src/routes/checkout.ts`, `src/lib/checkout-*.ts`, `web/src/components/CheckoutNotice.astro`, `src/routes/stripe-webhook.ts`, `src/lib/stripe.ts`, `src/lib/stripe-financial.ts`, `src/lib/order-rights.ts`, `src/lib/order-legal.ts`, `src/lib/order-delivery.ts`, `src/lib/retention-rules.ts`.
- Tests qui gardent l'argent (F7) : `tests/routes/stripe-*`, `tests/routes/checkout*`, `tests/routes/delivery-contract.test.ts`, `tests/web/fiches-atlas.test.ts`, `tests/web/service-atlas.test.ts`, `tests/web/order-journey.test.ts`, `tests/lib/order-legal-version.test.ts`, `tests/etl/finma-coverage-promises.test.ts`, `tests/mcp/token-scope*`.
- La garde financière (`.claude/hooks/garde-financier.mjs`, par `--settings .claude/garde-fous.json`) ne tourne qu'aux exécutions non surveillées : en session ordinaire, F1 à F7 ne tiennent qu'à ce texte. Ces deux listes sont aussi dans la garde : les changer ensemble.
- Aucune clé Stripe sur le Mac ; tests, typage et build n'en ont pas besoin. Un essai local de paiement passe une clé de test éphémère à la commande, jamais écrite dans `.env`. L'application ne déclenche jamais de remboursement : un remboursement se fait à la main dans Stripe par lui.
- Exception à F4 (décisions des 06 et 08.10.2026) : les lettres institutionnelles de `/api/admin/letters` partent sans bouton, seulement vers `ALLOWED_RECIPIENT_DOMAINS` (`src/lib/letters.ts` : admin.ch, finma.ch, un.org, gleif.org, domaines cantonaux vérifiés ; jamais une commune, une entreprise publique ni un institut). La part `demande-licence:` est suspendue depuis le 05.11.2026. Tout autre message à un tiers reste BOUTON.
- Données publiques sans personne (05.11.2026, « Oui, comme IBANforge ») : récoltées et servies gratuitement, source citée, depuis le bucket privé, retirées sous 48 heures si le propriétaire le demande. Rien de cette zone dans le dépôt public ni un paquet ; rien de vendu sans son accord (F2).

## Limites propres

- Ne jamais modifier un contrat publié (`src/legal/terms-*.ts`) : ajouter une version et garder les anciennes routes et empreintes. Raison : un acheteur a accepté ce texte-là.
- Aucun renvoi automatique d'un mail de livraison déjà accepté : une livraison incertaine passe en vérification manuelle.
- `prospect-requests.yml` lancé à la main simulation décochée déposerait encore jusqu'à trois lettres : ne pas le lancer ainsi sans nouvelle décision (planification retirée le 05.11).
- Une alerte s'éprouve seulement par `simuler_panne`, jamais en dégradant la production.
- Un passage réel lancé à la main de `refresh-sanctions.yml` ou de `refresh-douane.yml` est F6 (`.claude/rules/exploitation.md`).
- Ne jamais remplacer, même un moment, `packages/schemas/openswissdata.pubkey.ed25519` : elle signe les fichiers vendus. Clés de test éphémères, passées à la signature, jamais dans l'environnement d'une collecte.
- Essais sur une base fictive, à un chemin distinct ; jamais restaurer une base par retour de code.
- STATENT (`statent_lookup`) reste retiré : pas de preuve de droits de redistribution (`docs/droits-des-sources.md`). Un client qui garde l'ancien scope n'est pas un motif pour la remettre.
- Aucune donnée de l'OFS (`bfs.admin.ch`) dans le catalogue tant que la clarification écrite n'a pas abouti. La réponse de l'OFS du 13.11 ne vaut que pour le registre IDE ; l'étendre aux autres objets est à lui. Les jeux citant l'OFS restent hors du dépôt public.
- Ventes : TARES et FINMA seuls ; Classifications et le lot (bundle) sont retirés de la vente depuis le 05.11 (pages en ligne sans prix, anciens achats gardent leurs droits). Aucun accès MCP payant n'est inclus dans un achat de fichiers. Souscriptions Pro/Business fermées : les rouvrir demande la livraison des abonnements, `MCP_SUBSCRIPTIONS_OPEN`, `/pricing` FR/DE/EN et les trois pages MCP dans le même chantier.
- Une panne de l'accueil affiche l'impossibilité de vérifier, jamais une ancienne date présentée comme actuelle.
- Conditions du portail des avis officiels (FOSC) à réaccepter avant le 14.01.2027 : F8, à lui ; sans son geste, la collecte s'arrête seule.
- IBANforge lit `/api/v1/finma/licences` chaque semaine : ne pas changer ses champs sans prévenir.

## Comment on travaille ici

- Un seul rédacteur à la fois (Claude ou Codex), dans sa copie `/Users/claude-alainmartin/openswissdata-<sujet>` partie de la main actuelle ; une petite PR par sujet, le test qui prouve, la preuve en ligne collée.
- Avant toute mise en ligne de niveau RELU : l'agent `relecteur` (`.claude/agents/relecteur.md`, contexte neuf, lecture seule) rend « accepté ». L'`explorateur` n'ouvre ni `docs/internal`, ni `.env`, ni `data/`.
- Codex sur ce projet : toujours `--sandbox workspace-write`, jamais `--dangerously-bypass-approvals-and-sandbox` ni `danger-full-access`. C'est une consigne, pas un verrou.
- Veilleurs (veille courrier, moniteur public, canari) : scripts sans IA ; aucune donnée de client vers Telegram.

## Pièges encore vrais

- Railway : réglage dans `.railway/railway.ts`. `railway config apply` supprime toute variable absente de `env` : ajouter d'abord `NOM: preserve()`, relire `railway config plan` (0 suppression), puis appliquer (F3). Jamais `railway config migrate --apply` (perd `watchPatterns`, renomme le service).
- Ne pas lancer les tests racine pendant `npm run build` : le build réinstalle Astro et peut faire disparaître son tsconfig. La CI exige des fichiers suivis inchangés après les tests.
- Node ≥ 22.12, et ≥ 22.23.4 pour construire le site. Sur dory, un shell non interactif prend Node 24, qui casse better-sqlite3 (chemin exact : fiche ETAT).
- La voie STATENT du `bundle` (`input.statent`) est du code mort depuis le 25.09.2026 ; le reste du lot sert encore les anciens achats.
- Héros sur mobile : colonnes `minmax(0,…)`, enfants `min-width:0` ; un `scrollWidth` correct peut cacher un texte tronqué.
- Un commit hors `watchPatterns` ne redéploie pas.

## Pile

TypeScript strict, Hono, Astro, better-sqlite3 (WAL), Stripe Checkout, Resend, R2. Vitest dans `tests/` (même arborescence que `src/`). Commits `feat:`/`fix:`/`chore:`/`docs:` ; pas de `any` sans raison ; erreurs par `HTTPException`, jamais de try/catch silencieux. Commandes : `README.md`.

## Où lire avant de toucher

Claude charge une règle seul quand il lit un fichier concerné, pas quand il en crée un : avant de créer un fichier, lire la règle de son thème. Codex lit le fichier avant de toucher ces chemins.

| Si tu touches | Lis d'abord (`.claude/rules/`) |
|---|---|
| commandes, livraisons, Stripe, caisse, `src/legal/**`, pages légales, `tests/routes/**` | `argent-et-livraisons.md` |
| CRM, admin, santé, traduction, `web/src/admin/**` | `bureau-et-crm.md` |
| conservation, nettoyage, sauvegardes, `src/db/**`, `src/index.ts`, `backup-db.yml`, `cleanup-expired.yml` | `conservation-et-sauvegarde.md` |
| `etl/**`, index de recherche, canari, promesses, `src/mcp/data/**`, `src/mcp/tools/**`, `refresh-*.yml` | `collectes-et-recherche.md` |
| OAuth, serveur MCP, comptes, sessions, `packages/**`, `sdks/**`, `server.json` | `mcp-et-comptes.md` |
| `web/**`, SEO, atlas, `tests/web/**` | `site-public.md` |
| `.github/workflows/**`, alertes, veille courrier, lettres, guichet | `exploitation.md` |

La liste exacte des chemins est dans l'en-tête `paths:` de chaque fichier. L'ancienne version de ces consignes (avec l'histoire) : `docs/consignes/AGENTS-avant-20261219.md` ; ce qu'elle est devenue : `docs/consignes/OU-VA-LE-RESTE.md`.
