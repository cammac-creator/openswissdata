// Sentry MUST be initialized before any other import that could throw,
// so the SDK can hook into the global handlers. The init is no-op if
// SENTRY_DSN is not set (dev, test, first deploy).
import { initSentry, captureException, flushSentry } from "./lib/sentry.js";
initSentry();

import { Hono } from "hono";
import { secureHeaders } from "hono/secure-headers";
import { compress } from "hono/compress";
import { serve } from "@hono/node-server";
import { serveStatic } from "@hono/node-server/serve-static";
import { existsSync } from "node:fs";
import { healthRoute } from "./routes/health.js";
import { catalogRoute } from "./routes/catalog.js";
import { adminRoute } from "./routes/admin.js";
import { adminCorrespondentRoute } from "./routes/admin-correspondent.js";
import { adminStatsRoute } from "./routes/admin-stats.js";
import { adminLettersRoute } from "./routes/admin-letters.js";
import { crmRoute } from "./routes/crm.js";
import { checkoutRoute } from "./routes/checkout.js";
import { stripeWebhookRoute } from "./routes/stripe-webhook.js";
import { authRoute } from "./routes/auth.js";
import { accountRoute } from "./routes/account.js";
import { downloadRoute, publicDownload } from "./routes/download.js";
import { eventsRoute } from "./routes/events.js";
import { announcementsRoute, settleAnnouncementDeliveries } from "./routes/announcements.js";
import { mcpRoute } from "./routes/mcp/index.js";
import { apiV1Route } from "./routes/api-v1.js";
import { trackApiRequest, trackPageView } from "./lib/track.js";
import { startMcpDataRefresh } from "./mcp/r2-refresh.js";
import { startSanctionsRefresh } from "./lib/sanctions.js";
import { startTariffHistoryRefresh } from "./lib/tariff-history.js";
import { loadEnv } from "./env.js";
import { startOrderDeliveryWorker } from "./lib/order-delivery.js";
import { startFinancialWorker } from "./lib/stripe-financial.js";
import { startDeliveryIncidentWorker } from './lib/delivery-incident-worker.js';
import { startCleanupWorker } from "./lib/cleanup-worker.js";
import { startMailWatch } from "./lib/mail-watch.js";
import { startLettersSender } from "./lib/letters-sender.js";
import { startRobotSante } from "./lib/robot-sante.js";
import { startWorkflowWatch } from "./lib/workflow-watch.js";
import { startFileCacheRelease } from "./lib/file-cache.js";
import { checkAdminEmailsAtStartup } from "./lib/controle-demarrage.js";
import { getDb } from "./lib/db.js";
import { reapplyErasures } from "./lib/erasure-registry.js";
import { reapplyAnnouncementErasures } from "./lib/announcement-erasures.js";
import { adminPagePolicy } from "./lib/admin-page-policy.js";
import { CHECKOUT_NOTICE_CSP, isCheckoutNotice } from './lib/checkout-notice.js';
import {LOGIN_CONFIRMATION_CSP} from './lib/login-confirmation-page.js';
import {ANNOUNCEMENT_PAGE_CSP} from './lib/announcement-page.js';
import { deliveryLocaleFromHeader, deliveryNoticePage } from './lib/delivery-page.js';
import {authorizationCsp} from './mcp/oauth/redirects.js';

// Adresses d'entrée MCP qu'un client peut recevoir : sur le sous-domaine (après réécriture ou non)
// et sur le site principal. Seules ces adresses répondent 405 à une ouverture de flux SSE.
const MCP_HOST_ENTRY_PATHS: ReadonlySet<string> = new Set(["/", "/jsonrpc", "/mcp", "/mcp/", "/mcp/jsonrpc"]);
const MCP_WWW_ENTRY_PATHS: ReadonlySet<string> = new Set(["/mcp", "/mcp/", "/mcp/jsonrpc"]);
const MCP_NO_SSE_MESSAGE = "This MCP endpoint speaks Streamable HTTP with JSON responses: send JSON-RPC messages with POST. No SSE stream is offered.";

export function createApp({webRoot="./web/dist"}:{webRoot?:string}={}) {
  const app = new Hono();
  const adminPolicy=adminPagePolicy(webRoot);
  app.use("*",adminPolicy.middleware);

  // Ces en-têtes s'appliquent après les réglages généraux, y compris aux redirections.
  app.use("*", async (c, next) => {
    await next();
    if (/^\/(?:mcp\/)?oauth\//.test(c.req.path)) c.header('Referrer-Policy', 'no-referrer');
    // Consentement payant (authorize.ts) : strict-origin garde l'origine du formulaire vérifiable, sans chemin ni demande.
    if (c.get('holderConsent') === true) c.header('Referrer-Policy', 'strict-origin');
    if (/^\/(?:mcp\/)?oauth\/authorize(?:\/decision)?$/.test(c.req.path)) {
      const destination = c.req.method === 'GET' && c.res.status === 200 && c.res.headers.get('content-type')?.includes('text/html') ? c.req.query('redirect_uri') : undefined;
      c.header('Content-Security-Policy', authorizationCsp(destination));
    }
    if (/^\/api\/auth\/(verify|confirm)$/.test(c.req.path)) c.header('Content-Security-Policy', LOGIN_CONFIRMATION_CSP);
    // Pages des liens « être prévenu » : style par empreinte, aucun script ; strict-origin garde l'Origin du bouton
    // (no-referrer l'enverrait à null) sans transmettre le chemin ni le jeton.
    if (/^\/api\/announcements\/(confirm|unsubscribe)$/.test(c.req.path)) {
      c.header('Content-Security-Policy', ANNOUNCEMENT_PAGE_CSP);
      c.header('Referrer-Policy', 'strict-origin');
    }
    if (isCheckoutNotice(c)) c.header('Content-Security-Policy', CHECKOUT_NOTICE_CSP);
    if (/^\/api\/(delivery|download|auth)\//.test(c.req.path)) c.header("Referrer-Policy", "no-referrer");
    // no-referrer transforme l'Origin d'un formulaire en null dans les navigateurs.
    // strict-origin garde une origine vérifiable sans transmettre le chemin ni le jeton.
    if (c.req.path === '/api/auth/verify' && ['GET','HEAD'].includes(c.req.method) && c.res.status === 200 && c.res.headers.get('content-type')?.includes('text/html')) c.header('Referrer-Policy', 'strict-origin');
    if (c.req.path.startsWith("/api/delivery/")) {
      c.header("Content-Security-Policy", "default-src 'none'; style-src 'unsafe-inline'; form-action 'self' https://*.r2.cloudflarestorage.com; frame-ancestors 'none'; base-uri 'none'");
    }
  });

  // --- Error handler — capture in Sentry, return 500 to client ---
  // Hooks before everything so even errors in the routing layer are caught.
  app.onError((err, c) => {
    captureException(err, {
      path: c.req.routePath,
      method: c.req.method,
    });
    console.error("[unhandled]", err);
    // Page de livraison : même statut et mêmes en-têtes, corps lisible sans message technique.
    if (c.req.path.startsWith("/api/delivery/")) return c.html(deliveryNoticePage(deliveryLocaleFromHeader(c.req.header("accept-language")), "error"), 500);
    return c.json({ error: "internal_server_error" }, 500);
  });

  // --- Security headers (HSTS, CSP, frame-ancestors, referrer-policy) ---
  // Applied globally before any route. Astro inline styles need 'unsafe-inline'
  // for now; tighten to nonce/hash if/when we audit individual pages.
  app.use(
    "*",
    secureHeaders({
      strictTransportSecurity: "max-age=15552000; includeSubDomains",
      xFrameOptions: "DENY",
      referrerPolicy: "strict-origin-when-cross-origin",
      xContentTypeOptions: "nosniff",
      contentSecurityPolicy: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'", "'unsafe-inline'", "https://plausible.io"],
        styleSrc: ["'self'", "'unsafe-inline'"],
        fontSrc: ["'self'", "data:"],
        imgSrc: ["'self'", "data:", "https:"],
        connectSrc: [
          "'self'",
          "https://plausible.io",
          "https://api.stripe.com",
          "https://*.r2.cloudflarestorage.com",
        ],
        frameAncestors: ["'none'"],
        formAction: ["'self'", "https://checkout.stripe.com"],
        baseUri: ["'self'"],
      },
      permissionsPolicy: {
        camera: [],
        microphone: [],
        geolocation: [],
        payment: ["self", "https://checkout.stripe.com"],
      },
    }),
  );

  // --- Gzip/deflate compression (post-secureHeaders, pre-routes) ---
  // Compresses HTML, CSS, JS, JSON, SVG, etc. above 1 KB. Static binary
  // assets (PNG, fonts) are skipped automatically based on Content-Type.
  // Uses native CompressionStream — works on Node ≥18.
  app.use("*", compress());

  // --- Cache-Control headers ---
  // Sets sensible cache policies depending on path:
  //   - /_astro/* (hashed assets): 1 year, immutable (Astro fingerprints filenames)
  //   - /favicon.* /og-default.png /samples/*: 1 year (rarely change)
  //   - /api/*, explicit MCP API endpoints: no-store (auth-bearing or dynamic)
  //   - Pages HTML : revalidation navigateur, 5 minutes au CDN, sans ancienne version de secours
  // Only set if the route handler did not set its own Cache-Control.
  // Note: `/mcp` and `/mcp/` are the Astro public docs page — only explicit
  // MCP API paths below get no-store.
  app.use("*", async (c, next) => {
    await next();
    if (c.res.headers.has("Cache-Control")) return;
    const path = new URL(c.req.url).pathname;
    const isMcpApi =
      path === "/mcp/jsonrpc" ||
      path === "/mcp/discovery" ||
      path === "/mcp/health" ||
      path.startsWith("/mcp/oauth/");
    if (path.startsWith("/api/") || path === "/admin" || path.startsWith("/admin/") || isMcpApi) {
      c.res.headers.set("Cache-Control", "no-store");
      return;
    }
    if (
      path.startsWith("/_astro/") ||
      (path.startsWith("/samples/") && path !== "/samples/finma-sample.csv") ||
      path === "/favicon.svg" ||
      path === "/favicon.ico" ||
      path === "/og-default.png" ||
      path === "/og-image.png"
    ) {
      c.res.headers.set("Cache-Control", "public, max-age=31536000, immutable");
      return;
    }
    // Static JSON data shipped by Astro pre-render (codes/search-index.json,
    // .well-known assets) — long cache because they only change on rebuild.
    if (
      path === "/codes/search-index.json" ||
      path.startsWith("/.well-known/")
    ) {
      c.res.headers.set(
        "Cache-Control",
        "public, max-age=604800, s-maxage=2592000, stale-while-revalidate=31536000",
      );
      return;
    }
    // Revalider la page pour éviter de montrer les anciennes promesses commerciales.
    c.res.headers.set(
      "Cache-Control",
      "public, max-age=0, s-maxage=300, must-revalidate",
    );
  });

  // --- Host-based routing for the dedicated MCP sub-domain ---
  //
  // When the request hits `mcp.openswissdata.com` we want the Hono router for
  // MCP to handle the URL at the root (so `/jsonrpc` not `/mcp/jsonrpc`).
  // Implemented by rewriting the request URL to prepend `/mcp` and letting
  // the `app.route("/mcp", mcpRoute)` mount handle the dispatch — keeping a
  // single mount point.
  app.use("*", async (c, next) => {
    const host = (c.req.header("host") ?? "").split(":")[0].toLowerCase();
    const isMcpHost = host === "mcp.openswissdata.com" || host === "mcp.localhost";
    const url = new URL(c.req.url);

    // Un client MCP ouvre le flux SSE par GET text/event-stream sur l'adresse qu'on lui a donnée.
    // Aucun flux n'est proposé : 405, plutôt qu'une page HTML qu'il lirait comme un flux vide
    // avant de se reconnecter sans fin. Les navigateurs (text/html) gardent la page de documentation.
    const accept = c.req.header("accept") ?? "";
    const entries = isMcpHost ? MCP_HOST_ENTRY_PATHS : MCP_WWW_ENTRY_PATHS;
    if (
      (c.req.method === "GET" || c.req.method === "HEAD") &&
      accept.includes("text/event-stream") && !accept.includes("text/html") &&
      entries.has(url.pathname)
    ) {
      c.header("Allow", "POST");
      c.header("Cache-Control", "no-store");
      return c.json({ error: "method_not_allowed", error_description: MCP_NO_SSE_MESSAGE }, 405);
    }
    // Adresse avec barre finale collée telle quelle : même point d'entrée JSON-RPC (et même
    // requête préalable CORS pour un client qui tourne dans un navigateur).
    if ((c.req.method === "POST" || c.req.method === "OPTIONS") && url.pathname === "/mcp/") {
      url.pathname = "/mcp/jsonrpc";
      // L'environnement Node suit la requête réécrite : l'adresse de connexion reste lisible.
      return app.fetch(new Request(url, c.req.raw), c.env);
    }
    if (!isMcpHost) return next();

    // API/protocol paths stay on the sub-domain (mapped to /mcp/* below):
    // JSON-RPC, discovery, health, the OAuth flow, and OAuth metadata.
    const isMcpApi =
      url.pathname === "/jsonrpc" ||
      url.pathname === "/discovery" ||
      url.pathname === "/health" ||
      url.pathname.startsWith("/oauth/") ||
      url.pathname.startsWith("/.well-known/") ||
      url.pathname.startsWith("/mcp");
    // A human opening the bare sub-domain in a browser would otherwise receive
    // the /mcp HTML while its assets 404 (every path gets "/mcp" prepended, so
    // /_astro/*.css breaks → unstyled page). Send browser GETs to the properly
    // styled docs page on the main host instead. (POST /jsonrpc etc. are API.)
    if (!isMcpApi && (c.req.method === "GET" || c.req.method === "HEAD")) {
      const dest = "https://www.openswissdata.com" + (url.pathname === "/" ? "/mcp" : url.pathname);
      return c.redirect(dest, 302);
    }
    if (url.pathname.startsWith("/mcp")) return next();
    // La racine du sous-domaine est l'adresse la plus souvent collée dans un client : POST / = JSON-RPC.
    url.pathname = url.pathname === "/" ? "/mcp/jsonrpc" : "/mcp" + url.pathname;
    const rewritten = new Request(url, c.req.raw);
    return app.fetch(rewritten, c.env);
  });

  // --- Event tracking middleware ---
  // Logs every /api/* request (except health/admin/webhook) into the events
  // table for the /admin dashboard. Best-effort, non-blocking.
  app.use("/api/*", trackApiRequest);
  app.use("*", trackPageView);

  // --- API routes ---
  app.route("/api/health", healthRoute);
  app.route("/api/catalog", catalogRoute);
  // Lecture seule, limitée par réseau, sans jeton (tâche osd.donnees, tâche B3).
  app.route("/api/v1", apiV1Route);
  // Fiche d'une adresse pour le Courrier du bureau : jeton à part, 404 sans lui (src/routes/admin-correspondent.ts).
  app.route("/api/admin/correspondent", adminCorrespondentRoute);
  app.route("/api/admin", adminRoute);
  app.route("/api/admin/stats", adminStatsRoute);
  app.route("/api/admin/letters", adminLettersRoute);
  app.route("/api/admin/crm", crmRoute);
  app.route("/api/checkout", checkoutRoute);
  app.route("/api/webhook/stripe", stripeWebhookRoute);
  app.route("/api/auth", authRoute);
  app.route("/api/account", accountRoute);
  app.route("/api/events", eventsRoute);
  app.route("/api/announcements", announcementsRoute);
  app.route("/api", downloadRoute);      // serves /api/account/download-request
  app.route("/api", publicDownload);     // serves /api/download/:token

  // --- MCP server (mcp.openswissdata.com / openswissdata.com/mcp/*) ---
  // MUST be mounted BEFORE the static catch-all below.
  app.route("/mcp", mcpRoute);

  // Les liens historiques pointent désormais vers un échantillon de la version publiée.
  app.get("/samples/finma-sample.csv", (c) => c.redirect("/api/catalog/finma?format=csv", 302));
  // Ancien article FINMA (mai 2026) en contradiction avec le produit : remplacé par le guide (décision du 29.09.2026).
  for (const path of ["/blog/finma-registry-compliance", "/blog/finma-registry-compliance/"]) {
    app.get(path, (c) => c.redirect("/en/guides/finma-screening-automation/", 301));
  }

  // --- Static Astro frontend ---
  // web/dist is relative to repo root (Railway runs node dist/index.js from root)
  if (existsSync(webRoot)) {
    // Serve hashed static assets generated by Astro
    app.use("/_astro/*", serveStatic({ root: webRoot }));
    app.use("/samples/*", serveStatic({ root: webRoot }));
    app.use("/favicon.svg", serveStatic({ root: webRoot, path: "/favicon.svg" }));
    app.use("/favicon.ico", serveStatic({ root: webRoot, path: "/favicon.ico" }));
    app.use("/og-image.png", serveStatic({ root: webRoot, path: "/og-image.png" }));

    // Serve HTML pages — rewrite clean URLs to their index.html file
    app.use(
      "*",
      serveStatic({
        root: webRoot,
        onFound:adminPolicy.onFound,
        rewriteRequestPath: (path) => {
          if (path === "/") return "/index.html";
          if (path.endsWith("/")) return path + "index.html";
          if (!/\.[a-z0-9]{1,6}$/i.test(path)) return path + "/index.html";
          return path;
        },
      }),
    );

    // 404 fallback — serve the Astro-built /404.html with HTTP 404 status.
    // Without this, Hono returns a default text/plain "404 Not Found" body that
    // bypasses the Astro 404.astro page entirely (bad UX + bad SEO signal).
    // Astro outputs `dist/404.html` (not `dist/404/index.html`) for top-level
    // 404 pages, so we read that exact path.
    app.notFound(async (c) => {
      try {
        const fs = await import("node:fs/promises");
        const html = await fs.readFile(`${webRoot}/404.html`, "utf-8");
        return c.html(html, 404);
      } catch {
        return c.text("404 Not Found", 404);
      }
    });
  } else {
    console.warn(
      "[app] web/dist not found — frontend will not be served. Run 'npm run web:build'.",
    );
  }

  return app;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const env = loadEnv();
  // Avant l'ouverture et avant les files : réapplique ce qu'une restauration aurait ramené. Jamais bloquant :
  // une anomalie reste visible (journal, témoin erasure_replay, catégorie erasure_registry) et le service s'ouvre.
  let database;
  try { database = getDb(); }
  catch { console.error("[conservation] base indisponible au démarrage ; registre des effacements repris au prochain nettoyage"); }
  if (database) {
    const replay = reapplyErasures(database, Date.now(), "startup");
    const reapplied = Object.values(replay.reapplied).reduce((sum, count) => sum + count, 0);
    if (replay.status === "ok") console.info(`[conservation] registre des effacements rejoué : ${replay.pending} entrée(s) en attente, ${reapplied} effacement(s) réappliqué(s)`);
    else if (replay.status === "suspended") console.warn("[conservation] rejeu du registre suspendu (OSD_SKIP_ERASURE_REPLAY) ; service ouvert");
    // Codes fermés, catégories et identifiants internes seulement, jamais une valeur client.
    else console.error("[conservation] registre des effacements à examiner ; service ouvert", { issues: replay.issues, reapplied, future: replay.future, deferred: replay.deferred_entries });
    // Registre propre aux inscriptions « être prévenu » : même rôle, même règle (jamais bloquant, nombres seulement).
    const announcements = reapplyAnnouncementErasures(database, Date.now(), "startup");
    if (announcements.status === "ok") console.info(`[annonce] registre des effacements rejoué : ${announcements.reapplied} inscription(s) réeffacée(s)`);
    else if (announcements.status === "suspended") console.warn("[annonce] rejeu du registre suspendu (OSD_SKIP_ERASURE_REPLAY) ; service ouvert");
    else console.error("[annonce] registre des effacements à examiner ; service ouvert", { issues: announcements.issues, reapplied: announcements.reapplied, future: announcements.future });
  }
  const app = createApp();
  serve({ fetch: app.fetch, port: env.PORT });
  console.log(`Listening on :${env.PORT}`);

  // Pull fresh FINMA slices from R2 into the in-memory MCP caches (boot +
  // 12 h safety timer). Fire-and-forget: the server is already listening and
  // serves the committed seed until the first refresh lands. Never blocks boot.
  startMcpDataRefresh();
  // Liste des sanctions du SECO (R2 privé) : au démarrage puis chaque heure, sans bloquer le démarrage.
  startSanctionsRefresh();
  // Archives TARES au format 2 (R2, lecture seule), pour /api/v1/tariff : après la version courante, sans bloquer le démarrage.
  startTariffHistoryRefresh();
  const stopDeliveries = startOrderDeliveryWorker();
  const stopFinancial = startFinancialWorker();
  const stopCleanup = startCleanupWorker();
  const stopIncidents = startDeliveryIncidentWorker();
  // Veille des réponses dans la boîte de support (lecture seule, alerte Telegram) ; inactive sans ses variables.
  const stopMailWatch = startMailWatch();
  // Expéditeur périodique des lettres institutionnelles (Resend) et relance automatique unique ; inactif sans clé Resend.
  const stopLettersSender = startLettersSender();
  // Santé du programme au bureau de Claude-Alain (guichet, boîte générale) : file des lettres et veille des
  // réponses, toutes les 5 minutes, une santé au changement ou une fois par heure ; inactive sans GUICHET_JETON ni GUICHET_URL.
  const stopRobotSante = startRobotSante();
  // Veille des tâches planifiées GitHub et de la page FINMA des membres OAR (lecture seule, alerte Telegram).
  const stopWorkflowWatch = startWorkflowWatch();
  // Rend au noyau le cache des gros fichiers lus (base, modèles) quand il dépasse 128 Mo : il compte dans la
  // mémoire facturée par l'hébergeur. Sans effet hors de Linux ; aucune donnée touchée.
  const stopFileCacheRelease = startFileCacheRelease();
  // ADMIN_EMAILS vide en production = plus de compte autorisé pour le bureau (tâche osd.T08). Après serve() :
  // ne retarde jamais l'ouverture du service ni /api/health/ready. Jamais bloquant, aucune exception ne remonte.
  void checkAdminEmailsAtStartup();

  // Flush Sentry events on graceful shutdown so errors right before
  // SIGTERM aren't lost.
  const shutdown = async (sig: string) => {
    stopDeliveries();
    stopFinancial();
    stopCleanup();
    stopIncidents();
    stopMailWatch();
    // Asynchrone (correction I4e, 06.10) : attend la fin d'un envoi en cours (au plus 10 s) plutôt
    // que de laisser SIGTERM l'interrompre entre la requête à Resend et l'écriture de `sent_at`.
    await stopLettersSender();
    stopRobotSante();
    // Mails de confirmation « être prévenu » encore en route : quelques secondes au plus.
    await Promise.race([settleAnnouncementDeliveries(), new Promise(resolve => setTimeout(resolve, 5000))]);
    stopWorkflowWatch();
    stopFileCacheRelease();
    console.log(`[shutdown] received ${sig}, flushing Sentry…`);
    await flushSentry(2000);
    process.exit(0);
  };
  process.on("SIGTERM", () => void shutdown("SIGTERM"));
  process.on("SIGINT", () => void shutdown("SIGINT"));
}
