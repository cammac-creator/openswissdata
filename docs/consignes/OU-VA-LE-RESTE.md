# OpenSwissData : où est passé chaque morceau des anciennes consignes

Réécriture du 19.12.2026 (passage de tous les projets en « carte », choix de Claude-Alain du même jour, 20 h 33 : « On change pour tout les projets et pas seulement ces 2 »). Ancien fichier gardé : `docs/consignes/AGENTS-avant-20261219.md` (101 lignes), à un détail près : les numéros d'avant la réécriture de l'historique y sont masqués. Nouvelle carte : `AGENTS.md` (12 057 o, 86 lignes). Les sept règles par chemin `.claude/rules/*.md`, les agents `.claude/agents/`, la garde `.claude/hooks/` et `garde-fous.json` ne sont pas touchés (consigne du chantier, et F7). Faite sur la branche `claude/carte-20261219`, non fusionnée : la fusion sur main est RELU (relecteur) et revient au chef d'orchestre.

« A:n » = ligne de l'ancien fichier ; « carte » = section du nouveau.

## 1. Garde-fous et oublis de la contre-vérification (liste de contrôle)

| Point de la contre-vérification | Où il est |
|---|---|
| O16 : listes F2 et F7 à garder en texte (la garde ne tourne qu'en exécution non surveillée) | carte, « Carte des actions », listes complètes + ligne « La garde financière… ne tourne qu'aux exécutions non surveillées » |
| O25 : `prospect-requests.yml` décoché déposerait trois lettres | carte, « Limites propres » ; texte complet toujours dans `.claude/rules/exploitation.md:41` |
| O25 : domaine de client jamais dans le dépôt public | carte, « Règles dures », dernière ligne |
| O25 : alerte éprouvée seulement par `simuler_panne` | carte, « Limites propres » |
| O25 : passage réel manuel = F6 | carte, « Limites propres » : pour `refresh-sanctions.yml` et `refresh-douane.yml`, les deux tâches où `exploitation.md` le dit ; le tableau F1 à F8 reste mot pour mot |
| O28 : « Ne jamais modifier un contrat publié : ajouter une version » | carte, « Limites propres », première ligne ; texte complet `.claude/rules/argent-et-livraisons.md:45` |
| O28 : « Aucun renvoi automatique d'un mail déjà accepté » | carte, « Limites propres » ; `.claude/rules/argent-et-livraisons.md:40` |
| O23 : ne jamais remplacer la clé publique de signature ; base fictive pour les essais | carte, « Limites propres » (deux lignes) |
| O22 : ne pas remettre STATENT sans droits de redistribution | carte, « Limites propres » |
| O24 : historique réécrit, crochet `pre-push` ; « aucun ancien numéro dans un fichier public » (non tenu par le crochet) | carte, « Règles dures », deux premières lignes. L'ancien numéro de main, cité en A:99, n'est plus écrit dans la carte. |
| Constat 9 : « Un remboursement se fait à la main dans Stripe par lui » | carte, « Carte des actions », ligne des clés Stripe |
| Constat 7 : garde financière limitée aux exécutions non surveillées | dit en texte dans la carte ; le reste en section 4 |
| Contradiction 2 : réveillé (08.10) ou en veille (08.12) | carte, première ligne : veille propre, ses mots du 08.12 |
| Contradiction 5 : BOUTON par écrit ou par page de choix | carte : « se prépare par écrit dans la fiche… puis se pose sur une page de choix » (les deux se complètent, constat de la contre-vérification) |
| O37 : conditions FOSC avant le 14.01.2027 (F8) | carte, « Limites propres » |
| Oublis sur les réglages locaux | hors de cette modification, section 4 |

Texte que le code cite et que la carte garde : le titre « Carte des actions » et ses deux listes (`.claude/agents/relecteur.md:20`) ; F3 (`.railway/railway.ts:5`) ; le retrait de la voie STATENT du lot le 25.09 (`etl/shared/sources/products.ts:35`) ; « aucune donnée OFS tant que la clarification écrite n'a pas abouti » (`scripts/sync-datasets.ts:129`, `scripts/prospect-sources.ts:26,345`) ; `docs/internal/` ignoré par Git (`scripts/prospect-sources.ts:85`) ; les simulations (`README.md:85`). Aucun essai du dépôt ne lit `AGENTS.md` (`grep -rln AGENTS tests/` : rien) ; aucun outil ne lit les marqueurs `charte:osd.*` (grep sur `scripts/`, `tests/`, `.github/` et `~/.collaboration-agents/projets/openswissdata/outils/` : rien). Ils sont retirés.

## 2. Chaque bloc de l'ancien fichier

| A | Bloc | Où il va |
|---|---|---|
| 1-3 | Titre, ce qui se vend, dépôt public, Railway | carte, deuxième paragraphe (Classifications dites retirées de la vente, DECISIONS 05.11) |
| 5-6 | Plafond de 20 Ko, marqueurs de charte | supprimé : remplacé par le gabarit commun des cartes (200 lignes, 12 Ko au plus) |
| 8-11 | « Où est le reste » | carte, deuxième paragraphe et dernière section ; la fiche mémoire du 24.10 n'est plus citée (elle ignore la veille du 08.12) |
| 13-18 | Six règles dures | carte, « Règles dures », chacune avec sa raison |
| 19 | « Toute nouvelle piste passe par Radar » | carte, première ligne (le noyau du 19.12 ne la porte plus) |
| 21-30 | Index des règles par chemin (3 344 o) | carte, « Où lire avant de toucher », en racines de chemins ; la liste exacte reste dans l'en-tête `paths:` de chaque règle. La phrase pour Codex est gardée. |
| 33-43 | Table des rôles | carte, « Comment on travaille ici » (rédacteur unique, relecteur, explorateur, veilleurs sans IA) ; la ligne « courtier » (non construit) est supprimée |
| 45 | Codex en bac à sable, avec son récit | carte, une ligne ; le récit reste en A:45 |
| 46 | Action BOUTON par écrit ; remboursement à la main | carte, « Carte des actions » (avec la page de choix, règle plus récente) |
| 47 | Sortie « je ne sais pas » | supprimé : le noyau (« décide, dis-le ») le couvre |
| 48 | Ligne « tenté / échoué », section « Pièges actifs » | supprimé, lettre morte : `grep -c "Pièges actifs" ETAT.md` = 0 (contre-vérification, constat 9) ; seule la fiche d'état reste due (son choix du 19.12) |
| 49 | Modèles par rôle | supprimé : le noyau renvoie à `ROLES.md` et à la fiche des modèles |
| 53-60 | Carte des actions F1 à F8 | carte, mot pour mot |
| 62 | Données publiques sans personne (05.11) | carte, « Carte des actions », dernière ligne |
| 63 | Exception F4, lettres institutionnelles | carte, avec ses domaines ; le rythme de la part `demande-licence:` est supprimé car cette part est suspendue depuis le 05.11 |
| 64-65 | Chemins F2, tests F7 | carte, mot pour mot |
| 66 | Aucune clé Stripe sur le Mac, jamais de remboursement automatique | carte |
| 67 | Interprétation de F7 | carte |
| 68 | Exception F2 : supprimer `create-mcp-business-price.mjs` | supprimé, périmé : fichier effacé (`git log --diff-filter=D` : `ee57885`) |
| 71-77 | Pile et conventions | carte, « Pile », en trois lignes ; la langue est au noyau |
| 79 | « Sections gardées telles quelles » | supprimé (titre vide, trace de la migration du 02.10) |
| 81-83 | Souscriptions fermées ; héros mobile | carte, « Limites propres » et « Pièges » |
| 85-88 | Promesses publiques, droits des sources, STATENT | carte, « Limites propres » (panne de l'accueil, ventes, STATENT) ; la liste des outils anonymes se lit dans `README.md` et `src/mcp/oauth/verify.ts` ; la règle des FAQ FR/DE/EN va dans `.claude/rules/site-public.md` |
| 90-96 | Environnement et tests isolés | carte : Node, Railway, clé publique, base fictive, tests pendant le build, CI ; la commande `db:migrate` se lit dans `README.md` |
| 98-101 | Historique Git réécrit | carte, « Règles dures » ; le récit (cinq fichiers, ancien secret) reste en A:99 |

## 3. Périmé, avec la preuve

- « Réveillé à sa demande du 08.10.2026 » (ancien socle) : remplacé par la veille du 08.12 (`~/.collaboration-agents/projets/openswissdata/DECISIONS.md`, section du 08.12, q0 `veille`).
- `create-mcp-business-price.mjs` : effacé en `ee57885`.
- Section « Pièges actifs » : jamais créée (0 occurrence dans ETAT.md).

## 4. Hors de cette modification

Les réglages locaux (`.claude/`) et le raccourcissement des règles par chemin ne sont pas touchés : les suites proposées par l'audit sont transmises au chef d'orchestre du chantier.
