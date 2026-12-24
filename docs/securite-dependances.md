# Dépendances — contrôle du 25.09.2026

Le contrôle npm porte sur les graphes verrouillés de l’application, du site, de la passerelle `sdks/mcp-server` et du client `sdks/sdk-ts`. Ces quatre graphes ne remontent aucun avis au contrôle du 25.09.2026. Cela ne prouve ni l’absence de toute vulnérabilité ni la couverture du code métier, des lecteurs historiques `packages/` ou de Python.

- Serveur : Hono 4.13.9, adaptateur Node 1.19.17, Sentry 10.75.3 ; analyse des CSV avec csv-parse 7.0.3. Le correctif Hono concerne notamment la limite des corps de requête sans longueur annoncée. Les protections de session, d’origine et CSRF sont conservées.
- Excel : SheetJS 0.20.3 depuis sa distribution officielle, URL et intégrité verrouillées. `etl/shared/xlsx.ts` utilise la variante CommonJS recommandée pour Node, avec filesystem et encodages inclus. Ne pas revenir au paquet npm 0.18.5.
- Tests : Vitest 4.1.12 depuis le 22.10.2026 (4.1.11 auparavant) ; les constructeurs simulés restent de vrais constructeurs. Aucun scénario ni assertion retiré.
- Intégrations : SDK MCP officiel 1.30.1 et dépendances transitives actualisées ; Vitest 4 pour les deux paquets maintenus. Le délai de requête inclut désormais le corps de réponse. Échange MCP réel en mémoire et processus STDIO issu de l’archive installée vérifiés ; distributions ESM et CommonJS du client également.
- Site : Astro 7.3.5 en génération statique, sans serveur Astro en production. Les avis d’optimisation d’images et de rendu serveur ne prouvent donc pas une exploitation du service existant ; la mise à jour réduit néanmoins les dépendances signalées.
- Un seul moteur Transformers.js 3.8.1 pour recherche et traduction. L’ancien Xenova 2 et son ancien protobufjs sont retirés. Les requêtes sont traitées localement. Les index existants restent distincts des collectes de fichiers. Les caches de reprise exigent la révision du modèle et le moteur de calcul courants ; les anciens caches sont recalculés.
- Deux contraintes transitives explicites : sharp 0.35.5 depuis le 21.10.2026 (0.35.4 auparavant ; correctifs des décodeurs d’images) et esbuild 0.28.2 (serveur de développement). Pas d’entrée image dans nos parcours IA ; build, traduction et recherche doivent être revalidés lors de leur évolution. Retirer ces contraintes lorsque les paquets parents adoptent des versions corrigées compatibles.

## Mise à jour du 07.12.2026

Contrôle hebdomadaire rouge le 07.12 sur l'application seulement (passage 47906837699) ; site, `sdks/sdk-ts` et `sdks/mcp-server` verts. Deux avis levés, zéro restant :
- `tar` 7.5.22 → 8.1.5 par `overrides` (`^8.0.2`) : une vingtaine d'avis hauts sur toutes les versions 7 (contournement du confinement des liens symboliques, extraction synchrone bloquée, dont GHSA-25mm-r35j-6hgm et GHSA-7c32-79xj-j3jp). Seul `onnxruntime-node` 1.21.0 (sous Transformers.js) le déclare (`^7.0.1`) : la contrainte sort de sa plage. Son script d'installation fait `require('tar')` (qui passe avec tar 8), puis, seulement pour télécharger les binaires CUDA, `res.pipe(tar.t({...}))` : **cet appel est incompatible avec tar 8** (`t` y attend un fichier et rend une promesse). Il n'est jamais atteint : `.npmrc` pose `onnxruntime-node-install-cuda=skip` et le script sort avant le téléchargement (`process.exit(0)`). Garde statique : `tests/scripts/onnxruntime-cuda-saute.test.ts` rougit si la ligne de `.npmrc` disparaît tant que `overrides` force tar ; elle ne prouve pas que npm la transmet au script. Si npm 11 cesse de transmettre la clé de `.npmrc`, poser `ONNXRUNTIME_NODE_INSTALL_CUDA=skip` AVANT de passer à npm 11. Retirer la contrainte quand Transformers.js passera à un `onnxruntime-node` qui ne dépend plus de tar 7 (la 4.x tire déjà la 1.30).
- Lockfile seulement : `minimatch` 11.0.9 → 11.0.11 (GHSA-3924-r96c-gp9w, avis bas ; sous `glob` 14 contraint le 19.11), avec son `brace-expansion` imbriqué 5.0.13 → 5.1.4 ; `tar-fs` 2.1.4 → 2.1.6 (recalcul, dans sa plage `^2.0.0`) ; retrait des dépendances de tar 7 (`minizlib`, `yallist`, `@isaacs/fs-minipass`, `chownr` imbriqué), sans autre utilisateur.
- Preuves : sous Node 22.23.4 et npm 10.9.9, `npm ci` racine et `web/`, typage 0, suite complète 266 fichiers, `npm audit --audit-level=low` à 0 avis. Sur macOS, l'installation d'onnxruntime-node sort avant tout appel à tar : elle ne prouve que le chargement du module.

## Mise à jour du 24.12.2026

Contrôles d'intégration rouges sur les deux kits (`npm audit --audit-level=low`) : deux avis parus depuis le dernier passage vert du 11.12, levés dans `sdks/mcp-server` et `sdks/sdk-ts`, zéro restant sur ces deux graphes.
- Les deux kits : `vite` 8.3.5 → 8.4.6 (GHSA-p4f5-76q4-ffq7, critique, serveur de développement exposé au réseau), dépendance de développement de Vitest ; suivent `rolldown`, `postcss` et `source-map-js`, sans version majeure.
- `sdks/mcp-server` : `hono` 4.13.18 → 4.13.28 (GHSA-fchq-xxfc-3c5m, faible, adaptateurs AWS Lambda non utilisés ici), sous `@modelcontextprotocol/sdk`.
- Lockfiles seulement, par `npm audit fix` : aucune déclaration changée, aucune nouvelle version de paquet publiée (le lockfile n'entre pas dans l'archive publiée).
- Non traités ici : les avis de l'application et du site. `semver`, `vite` et `css-what` sont relevés par le contrôle hebdomadaire du 21.12 ; `domutils`, `hono` et `postcss-selector-parser` sont parus le 22.12 et relevés par `npm audit` le 24.12. Leur correction change le code servi et demande la suite complète.
- Deux entrées optionnelles de développement s'ajoutent par kit, déclarées par `rolldown` et `vite` : `@rolldown/binding-wasm32-wasi` et `napi-windows-process-start-time`.
- Un `package-lock.json` de sous-dossier semble suffire à relancer un déploiement Railway (vu au 04.12.2026) : contrôler la santé du service après fusion.
- Preuves : sous Node 22.23.4, `npm ci`, typage, tests (12 et 22), construction, contenu du paquet verts et `npm audit --audit-level=low` à 0 avis pour chacun.

## Mise à jour du 04.12.2026

Contrôle de la PR #151 rouge sur `sdks/mcp-server` (`npm audit --audit-level=low`) : un avis critique paru depuis le dernier passage vert du 26.11, levé, zéro restant sur ce graphe.
- `sdks/mcp-server` : `cross-spawn` 7.0.6 → 7.1.2 dans le lockfile seulement, par `npm audit fix` (GHSA-ghv9-86vm-4v8m, injection de commande sous Windows au lancement d'un fichier batch ; GHSA-m6qr-m48x-3xhh, injection d'argument sous Windows), sous `@modelcontextprotocol/sdk` (plage `^7.0.5`). Aucune dépendance nouvelle, aucune déclaration changée, aucune nouvelle version du paquet publiée.
- Les trois autres graphes (application, site, `sdks/sdk-ts`) ne contiennent pas `cross-spawn`.
- Preuves : sous Node 22.23.4, paquet MCP : `npm ci`, typage, 12 tests, construction verts et `npm audit --audit-level=low` à 0 avis.

## Mise à jour du 19.11.2026

Contrôle hebdomadaire rouge depuis le 02.11 (application et site). Dix avis levés, zéro restant sur les quatre graphes :
- Application : `@hono/node-server` 1.19.17 → 2.1.9 (GHSA-rmxm-3fg6-px4f, `serveStatic` décode le chemin deux fois ; GHSA-jpvv-r467-5p4w, barre oblique inverse). La version 2 garde l'interface publique que nous utilisons (`serve`, `serveStatic`, `getConnInfo`) ; ses deux ruptures annoncées (fin de Node 18, retrait de l'adaptateur Vercel) ne nous concernent pas.
- Application : `overrides` `glob` ^14.0.6 (au lieu de 10.5.0 sous `archiver-utils` 5.0.2), qui amène `minimatch` 11.0.9. Lève GHSA-3g3m-2fjr-6pw4 et GHSA-g3hv-75wg-m249 et, par ricochet, les entrées `archiver`, `archiver-utils` et `zip-stream`. `archiver` reste en 7.0.1 : la 8.0.0 change l'interface (classes `ZipArchive`, plus d'export par défaut, pas de types fournis) et la chaîne d'écriture des ZIP vendus ; à traiter dans un lot dédié, avec comparaison des archives produites. `archiver-utils` ne charge `glob` que pour `file.expand`, que nos lots n'appellent pas ; chargement et `file.expand` vérifiés avec glob 14. Retirer cette contrainte au passage à archiver 8.
- Application, par `npm audit fix` : `qs` 6.16.0 → 6.17.1 (GHSA-6pq8-jhm2-2vcw, sous le client `stripe`) ; `@aws-sdk/xml-builder` 3.972.22 → 3.972.43, qui n'utilise plus `fast-xml-parser` (GHSA-474x-hrwr-fgx4).
- Site : Astro 7.3.5 → 7.4.13 (GHSA-mh32-jxcr-mh9f, GHSA-r3h5-4585-7x3w). Toutes les versions corrigées exigent Node 22.23.4 ou ultérieur : la CI et Railway y sont déjà (Railpack résout la dernière version 22, 22.23.4 relevé le 15.11) et `web/package.json` l'annonce. Sur un poste, construire le site avec Node 22.23.4.
- Installation : depuis le 18.11.2026, le script d'installation d'`onnxruntime-node` 1.21.0 recevait un 404 en téléchargeant ses binaires CUDA sur Linux x64 (le dépôt de l'éditeur ne répond plus) et `npm ci` échouait dans la CI et toutes les collectes. `.npmrc` pose le réglage documenté par le paquet, `onnxruntime-node-install-cuda=skip` : nos calculs tournent sur processeur, avec les binaires livrés dans le paquet npm. Ce réglage de projet est lu par npm 10 (Node 22) ; npm 11 annonce qu'une prochaine version majeure cessera de transmettre les clés inconnues de `.npmrc` : à ce moment, poser la variable `ONNXRUNTIME_NODE_INSTALL_CUDA=skip`.
- Lockfiles calculés et vérifiés sous npm 10.9.9 ; entrées @emnapi/core et @emnapi/runtime conservées dans le lock du site (1.11.3).
- Comportement changé par l'adaptateur 2 : le serveur de fichiers statiques ne répond plus qu'à GET et HEAD. `OPTIONS /admin` rendait le fichier du bureau avec sa politique stricte ; il rend désormais 404. Le test `tests/routes/admin-page-policy.test.ts` vérifie maintenant qu'aucune autre méthode (OPTIONS, POST, PUT, DELETE) ne reçoit ce fichier.
- Preuves : `npm audit --audit-level=low` à 0 avis sur les quatre graphes ; typage 0 ; construction complète sous Node 22.23.4 et npm 10.9.9 (11 672 pages, contrôles seo, polices et bureau verts) ; suite complète jugée par la CI de la PR (en local le 19.11, 259 fichiers sur 260 au premier passage, le seul échec étant le test OPTIONS ci-dessus, adapté depuis).

## Mise à jour du 15.11.2026

Avis apparus entre le 11 et le 15.11.2026 (CI des intégrations rouge sur une PR de documentation) :
- `sdks/mcp-server` : Hono 4.13.13 → 4.13.18 (cinq avis moyens sur les versions ≤ 4.13.15, dont GHSA-h7mg-cq63-vhpq et GHSA-4m76-xfj5-7975) et `@hono/node-server` 2.1.5 → 2.1.8 (GHSA-qv5m-9pm6-hqp3, GHSA-jpvv-r467-5p4w), par `npm audit fix` dans le lockfile seulement ; aucune nouvelle version du paquet publié.
- Application : Hono 4.13.13 → 4.13.18 (mêmes cinq avis ; version exacte dans `package.json`). L'adaptateur `@hono/node-server` 1.19.17 de l'application reste dans les avis ouverts du 01.11 (correction en 2.x, version majeure).
- Preuves : sous Node 22.23.3, paquet MCP : `npm ci`, typage, 12 tests, construction verts et `npm audit --audit-level=low` à 0 avis ; application : `npm ci`, typage 0, suite complète 259 fichiers (3 956 tests).

## Mise à jour du 01.11.2026

Avis GHSA-rmxm-3fg6-px4f (moyen, `serveStatic` de `@hono/node-server` 1.19.10 à 2.1.2 décode le chemin deux fois), apparu dans la CI des intégrations du 01.11 (paquet MCP) :
- `sdks/mcp-server` : `@hono/node-server` 2.1.1 → 2.1.5 dans le lockfile seulement (sous `@modelcontextprotocol/sdk` 1.32.1, plage `^1.19.9 || ^2.0.5`) ; aucune dépendance nouvelle, aucune nouvelle version du paquet publié.
- Reste ouvert : l'application (adaptateur 1.19.17, `serveStatic` dans `src/index.ts`) n'a de correction qu'en 2.x, version majeure ; s'y ajoutent `archiver` (correction en 8.0.0), `resend` (6.37.0) et `qs`, soit 12 avis (4 faibles, 8 moyens) relevés le 01.11. À traiter dans un chantier à part, avec la suite complète. Risque estimé faible pour l'adaptateur : la racine statique ne contient que le site public et la politique de la page du bureau se décide sur le fichier réellement servi (`src/lib/admin-page-policy.ts`).
- Preuves : sous Node 22.23.3 et npm 10.9.9, paquet MCP : `npm ci`, typage, 12 tests, construction, `npm pack --dry-run` verts et `npm audit --audit-level=low` à 0 avis.

## Mise à jour du 24.10.2026 (zod 4)

Application : `zod` 3.25.76 → 4.6.7 (plage `^4.6.7`), qui lève l'avis élevé GHSA-mrhx-c7xc-m3w5 : depuis 4.6.6, une collection qui dépasse son `.max()` est refusée par une seule erreur, sans valider ses éléments. Un seul changement de code : `z.record` à deux arguments dans la route des événements, sans changement de comportement. Les chemins financiers qui importent zod (`src/routes/checkout.ts`, `src/routes/stripe-webhook.ts`, `src/lib/stripe-financial.ts`) sont inchangés et leurs tests passent tels quels. Les messages d'erreur des outils MCP gardent leur préfixe `Invalid input:` mais adoptent le format de zod 4. La lecture des variables d'environnement de production donne le même résultat sous zod 3 et zod 4 (essai avec les noms réels et des valeurs factices). Preuves : `npm ci` puis `npm audit --audit-level=low` à 0 avis, typage 0, suite complète 233 fichiers (3 530 tests, dont 17 neufs), sous Node 22.23.3 et npm 10.9.9.

## Mise à jour du 24.10.2026

Avis apparus dans la CI des intégrations du 24.10 (paquet MCP), puis relevés sur les quatre lockfiles :
- `sdks/mcp-server` : `zod` 4.3.6 → 4.6.7 (avis élevé GHSA-mrhx-c7xc-m3w5, versions < 4.6.6 ; version épinglée dans `package.json`, seul changement de déclaration), `body-parser` 2.3.0 → 2.4.0 (élevé), `fast-uri` 3.1.8 → 3.1.9 (moyen) ; aucune nouvelle version du paquet publié.
- Site (`web`) : `undici` 8.11.2 → 8.12.3 (élevé) et `zod` 4.6.5 → 4.6.7, dans les plages déclarées ; `@emnapi/core` et `@emnapi/runtime` gardés dans le lockfile.
- Application : `mailparser` 3.9.28 → 3.12.4 et ses dépendances, dans la plage ^3.9.28, pour lever l'avis moyen sur `nodemailer` < 10.1.4 qu'il embarquait. `qs` 6.16.1 suit `body-parser` dans le paquet MCP sans corriger d'avis.
- **Levé le même jour par la migration vers zod 4 (section ci-dessus)** : `zod` 3 de l'application (plage ^3.23.0) n'avait aucune version corrigée. Corps bornés avant validation : 4 Kio (événements, paiement, connexion, confirmation de connexion), 16 Kio pour le CRM (administration), 16 Kio en OAuth, 64 Kio en MCP ; les autres routes d'administration ne lisent leur corps qu'après le contrôle du secret. La demande de téléchargement d'un client connecté (`/api/account/download-request`) n'a pas de plafond propre ; son schéma n'a aucune collection, donc l'avis ne la touche pas.
- Preuves : sous Node 22.23.3 et npm 10.9.9, `npm audit --audit-level=low` à 0 avis pour `sdks/mcp-server`, `sdks/sdk-ts` et `web` ; paquet MCP : typage, 12 tests, construction et `npm pack --dry-run` verts ; site : `npm ci` puis construction verte (11 672 pages) ; application : suite complète verte (230 fichiers, 3 513 tests).

## Mise à jour du 23.10.2026

Avis GHSA-rxp7-6hxx-x8q5 (moyen) sur `ip-address` ≤ 10.7.3, apparu dans la CI des intégrations du 23.10 (paquet MCP) :
- `ip-address` 10.7.2 → 10.7.4 dans le lockfile de l'application (sous `socks`, plage ^10.1.1) et dans celui de `sdks/mcp-server` (sous `express-rate-limit`, plage ^10.2.0). Aucune dépendance ni moteur Node changés entre les deux versions ; aucune nouvelle version du paquet publié.
- Preuves : `npm ci` puis `npm audit --audit-level=low` à 0 avis des deux côtés ; paquet MCP : typage, 12 tests et construction verts ; application : typage 0, suite complète 223 fichiers (3 400 tests), sous Node 22.23.3 et npm 10.9.9.

## Mise à jour du 22.10.2026

Les sept avis moyens restants (voir le 21.10) sont levés sans version majeure :
- Application : `overrides` `global-agent` ^4.1.3 (au lieu de 3.0.0 sous `onnxruntime-node` 1.21.0). La version 4 ne dépend plus de `roarr` ni de `sprintf-js` (avis GHSA-hp3w-g68c-fv3c, aucune version corrigée de `sprintf-js`). `onnxruntime-node` n'utilise `global-agent` que dans son script d'installation (`bootstrap()`, présent en 4.1.3 et vérifié). Transformers.js reste en 3.8.1 : modèle, révision, moteur et index de recherche inchangés.
- Site : `overrides` `postcss-selector-parser` ^7.1.7 sous `@tailwindcss/typography` (avis GHSA-rj75-hqrm-r3gf ; la dernière version 0.5.20 du greffon impose encore 6.0.10). Les 15 feuilles CSS construites sont identiques à l'octet près à celles de main.
- Lockfiles calculés par npm 11.6.2, installés et vérifiés par `npm ci` sous npm 10.9.9 ; entrées @emnapi/core et @emnapi/runtime conservées dans le lock du site.
- Preuves : `npm audit` 0 avis (application et site), typage 0, suite complète 218 fichiers (3 350 tests), `web:build` avec seo, polices et bureau verts, sous Node 22.23.3.

## Mise à jour du 21.10.2026

Avis apparus les 19 et 21.10.2026 (contrôle hebdomadaire rouge, puis CI des intégrations) :
- Application : Hono 4.13.9 → 4.13.13 (avis GHSA-5r4p-p66f-jhc7, le serveur utilise `serveStatic`) ; contrainte sharp 0.35.4 → 0.35.5 (dépendance de libvips corrigée) ; vite 8.3.5 et source-map-js 1.2.2 par `npm audit fix`, sans changement majeur.
- Site : sharp, vite, source-map-js et http-cache-semantics par `npm audit fix` ; entrées @emnapi/core et @emnapi/runtime conservées dans le lock.
- Intégrations : vite et hono dans les lockfiles des deux kits (même jour).
- Restent cinq avis moyens côté application, tous sous `@huggingface/transformers` 3.8.1 (global-agent, roarr, sprintf-js, onnxruntime-node) : leur correctif est la version majeure 4, qui demande de revalider modèle, index et recherche ensemble (même règle que pour une nouvelle révision de modèle). Et deux avis moyens côté site sous `@tailwindcss/typography` (outil de construction, rien n'est servi au navigateur). À traiter dans un lot dédié.
- Preuves : typage 0, suite complète 213 fichiers (3 312 tests), `web:build` avec seo, polices et bureau verts, construction complète du serveur réussie, sous Node 22.23.3 et npm 10.9.9.

## Modèle de recherche

Modèle `Xenova/paraphrase-multilingual-mpnet-base-v2`, révision figée `e5d116277351513fd260955ece953ecddde7046e`. Les quatre fichiers ont taille et SHA-256 dans `src/lib/embedding-model.ts`. La construction conserve les octets dans un cache distinct, vérifie les empreintes et refuse les téléchargements trop volumineux ou tronqués avant promotion du fichier temporaire. L’exécution ne télécharge rien et ne transmet aucun texte.

Pour les collectes qui génèrent explicitement des vecteurs : exécuter `npm run models:prepare:embedding` avant la collecte. La construction complète le fait également. Cache ignoré Git dans `dist/models/embedding/`, conservé par le nettoyage de build. Ne pas publier de nouveaux index à partir d’un modèle ou d’une révision différente sans revalider ensemble index et requêtes.

Comparaison locale sur six textes FR/DE/EN et les deux index existants : premier résultat identique et même ensemble de cinq premiers résultats dans les douze comparaisons. Les vecteurs ne sont pas rigoureusement identiques (cosinus minimal 0,9989). Cette vérification bornée ne prouve pas une invariance sur toute requête ni une qualité métier générale.

## Sources officielles

- [SheetJS Node](https://docs.sheetjs.com/docs/getting-started/installation/nodejs/)
- [Hono : corps de requêtes](https://github.com/honojs/hono/security/advisories/GHSA-9vqf-7f2p-gf9v)
- [csv-parse : prototypes](https://github.com/adaltas/node-csv/security/advisories/GHSA-8cw4-87c7-c6xx)
- [Vitest : serveur UI](https://github.com/vitest-dev/vitest/security/advisories/GHSA-5xrq-8626-4rwp)
- [Migration Astro 7](https://docs.astro.build/en/guides/upgrade-to/v7/)
- [Modèle public à la révision utilisée](https://huggingface.co/Xenova/paraphrase-multilingual-mpnet-base-v2/tree/e5d116277351513fd260955ece953ecddde7046e)

Les preuves détaillées de contrôle, mesures et essais sont dans le dossier privé du chantier. Aucun secret ou contenu de mail dans ce document.

## Contrôle récurrent

`dependency-audit.yml` examine les quatre lockfiles chaque lundi à 06 h 35 UTC et sur demande. Il consulte les avis npm sans installer ni exécuter les paquets, échoue dès un avis et conserve les rapports 14 jours. Aucune mise à jour forcée ni publication automatique de paquet. La CI des deux intégrations installe avec `npm ci`, vérifie les types, les tests, la compilation, le contenu du paquet et l’audit.

Pour le site, régénérer le lockfile depuis un dossier propre et vérifier également avec npm 10, utilisé par Node 22 sur Railway. Un succès npm 11/Mac ne prouve pas une installation npm 10/Linux : l’omission de dépendances WASM a bloqué un build le 25 septembre.

## Modèles de traduction

Les deux révisions de traduction restent inchangées : [m2m100 multilingue](https://huggingface.co/Xenova/m2m100_418M/tree/9c374f0b7aca709787cea97b047bfbbd1559d177) et [opus anglais–français](https://huggingface.co/Xenova/opus-mt-en-fr/tree/28726206f80896b90035bd99cccd5cc1e151f916). Leurs douze fichiers (753 087 762 octets) ont été comparés aux objets du dépôt officiel, par SHA-256 LFS pour les poids et par identifiant Git pour les petits fichiers. Les SHA-256 de tous les fichiers sont maintenant figés dans `translation-model.ts`.

Le même contrôle de cache sert à la recherche et à la traduction : taille et empreinte, écriture temporaire unique, refus d’un flux trop long, tronqué ou différent, promotion seulement après validation. Un cache de taille correcte mais altéré ne passe plus silencieusement. Une panne laisse l’ancien fichier en place mais fait échouer la préparation ; elle ne le déclare pas valide. Les textes de mails restent dans le processus local de traduction ; ces contrôles portent sur les fichiers publics du modèle, pas sur leur qualité linguistique.
