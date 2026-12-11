import { defineRailway, github, preserve, project, service, volume } from "railway/iac";

// Réglage du service « api » chez Railway (remplace railway.json depuis le 09.12.2026).
// 🚨 Appliquer seulement après `railway config plan` relu : une variable absente de `env` serait SUPPRIMÉE.
// Une variable nouvelle s'ajoute d'abord ici (`NOM: preserve()`), puis chez Railway. Appliquer = F3 (AGENTS.md).
export const partial = "api";

export default defineRailway(() => {
  const apiVolume = volume("api-volume", { alerts: { usage: { "100": {}, "80": {}, "95": {} } }, allowOnlineResize: true, region: "europe-west4-drams3a", sizeMB: 5000 });
  const api = service("api", {
    source: github("cammac-creator/openswissdata", { checkSuites: true }),
    replicas: { "europe-west4-drams3a": 1 },
    domains: ["mcp.openswissdata.com", "www.openswissdata.com"],
    start: "node dist/index.js",
    healthcheck: "/api/health/ready",
    healthcheckTimeout: 180,
    build: {
      watchPatterns: ["src/**", "web/**", "packages/**", "package.json", "package-lock.json", "tsconfig.json", ".railway/**", "Dockerfile", "nixpacks.toml"],
    },
    volumeMounts: { "/data": apiVolume },
    env: { ADMIN_EMAILS: preserve(), ADMIN_SECRET: preserve(), BASE_URL: preserve(), CRM_INTERNAL_EMAILS: preserve(), CRM_PROJECT_MAILBOX: preserve(), DATABASE_PATH: preserve(), GSC_SERVICE_ACCOUNT_JSON: preserve(), GUICHET_JETON: preserve(), GUICHET_URL: preserve(), MCP_SUBSCRIPTIONS_OPEN: preserve(), NODE_ENV: preserve(), OAUTH_SIGNING_SECRET: preserve(), OSD_BACKUP_KEY: preserve(), OSD_BUREAU_CONTEXT_TOKEN: preserve(), OSD_MAIL_WATCH_DOMAINS: preserve(), OSD_SIGNING_KEY_ED25519: preserve(), OSD_VEILLE_TELEGRAM_CHAT: preserve(), OSD_VEILLE_TELEGRAM_TOKEN: preserve(), R2_ACCESS_KEY_ID: preserve(), R2_ACCOUNT_ID: preserve(), R2_BUCKET: preserve(), R2_PUBLIC_URL: preserve(), R2_SECRET_ACCESS_KEY: preserve(), RESEND_API_KEY: preserve(), RESEND_DOMAIN_ID: preserve(), RESEND_FROM_EMAIL: preserve(), RESEND_REPLY_TO: preserve(), SENTRY_DSN: preserve(), SESSION_SECRET: preserve(), STRIPE_PRICE_BUNDLE: preserve(), STRIPE_PRICE_CLASSIFICATIONS: preserve(), STRIPE_PRICE_CLASSIFICATIONS_PRO: preserve(), STRIPE_PRICE_CLASSIFICATIONS_UPDATES: preserve(), STRIPE_PRICE_FINMA: preserve(), STRIPE_PRICE_FINMA_UPDATES: preserve(), STRIPE_PRICE_MCP_BUSINESS: preserve(), STRIPE_PRICE_MCP_STANDALONE: preserve(), STRIPE_PRICE_TARES: preserve(), STRIPE_PRICE_TARES_UPDATES: preserve(), STRIPE_SECRET_KEY: preserve(), STRIPE_WEBHOOK_SECRET: preserve(), WATERMARK_SECRET: preserve(), ZEFIX_REST_PASSWORD: preserve(), ZEFIX_REST_USERNAME: preserve() },
  });

  return project("openswissdata", {
    resources: [api, apiVolume],
  });
});
