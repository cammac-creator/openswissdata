import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { createApp } from "../../src/index.js";
import { getDb, closeDb } from "../../src/lib/db.js";
import { CARD_KEYS, CLIENT_KEYS, correspondentOf, trendOf } from "../../src/lib/correspondent.js";
import { _resetCorrespondentCeiling, HOURLY_CEILING } from "../../src/routes/admin-correspondent.js";
import { mkdtempSync, rmSync, writeFileSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

// Porte « fiche du client » du Courrier (11.12.2026). Données entièrement inventées.
const TOKEN = "bureau-jeton-invente-0123456789abcdef";
const ADMIN = "admin-secret-invente-0123456789abcdef";
const DAY = 86_400_000;
const NOW = Date.now();

const post = (app: ReturnType<typeof createApp>, body: unknown, token: string | null = TOKEN, raw?: string) =>
  app.request("/api/admin/correspondent", {
    method: "POST",
    headers: { "content-type": "application/json", ...(token === null ? {} : { "x-admin-secret": token }) },
    body: raw ?? JSON.stringify(body),
  });

function seed() {
  const db = getDb();
  db.prepare("INSERT OR IGNORE INTO datasets (id,name,slug,price_chf,stripe_price_id,created_at) VALUES ('jeu-a','A','jeu-a',100,'price_a',1),('jeu-b','B','jeu-b',100,'price_b',1)").run();
  const customer = (email: string, created: number) =>
    Number(db.prepare("INSERT INTO customers (email,created_at) VALUES (?,?)").run(email, created).lastInsertRowid);
  const order = (cid: number, session: string, amount: number, refunded = 0, status = "paid") =>
    Number(db.prepare("INSERT INTO orders (customer_id,stripe_session_id,amount_chf,items_json,status,refunded_chf,created_at) VALUES (?,?,?,?,?,?,?)")
      .run(cid, session, amount, "[]", status, refunded, NOW - 40 * DAY).lastInsertRowid);
  const client = (id: string, email: string, tier: string, created: number, opts: { revoked?: number; sub?: string; customer?: number } = {}) =>
    db.prepare("INSERT INTO mcp_clients (client_id,client_secret_hash,name,email,tier,customer_id,created_at,revoked_at,stripe_subscription_id) VALUES (?,?,?,?,?,?,?,?,?)")
      .run(id, "h", "app", email, tier, opts.customer ?? null, created, opts.revoked ?? null, opts.sub ?? null);
  const calls = (clientId: string, daysAgo: number, n: number) => {
    const ins = db.prepare("INSERT INTO events (kind,name,status,meta_json,origin,ts) VALUES ('custom','mcp_tool_call',200,?,'server',?)");
    for (let i = 0; i < n; i++) ins.run(JSON.stringify({ mcp: true, tool: "kyc_check", client_id: clientId }), NOW - daysAgo * DAY - i * 1000);
  };
  const month = new Date(NOW).toISOString().slice(0, 7);

  // Acheteuse de fichiers avec une application pro et un usage en hausse.
  const anna = customer("anna@exemple-invente.ch", NOW - 120 * DAY);
  const o1 = order(anna, "cs_live_aaa", 9900);
  order(anna, "cs_live_bbb", 4900, 4900); // remboursée en entier : ne compte pas
  db.prepare("INSERT INTO entitlements (customer_id,dataset_id,order_id,created_at) VALUES (?,?,?,?)").run(anna, "jeu-a", o1, NOW - 40 * DAY);
  db.prepare("INSERT INTO download_activity (customer_id,dataset_id,version,order_id,source,created_at) VALUES (?,?,?,?,?,?)").run(anna, "jeu-a", "1", o1, "account", NOW - 3 * DAY);
  client("cli_anna_pro", "anna@exemple-invente.ch", "pro", NOW - 100 * DAY, { customer: anna });
  client("cli_anna_old", "autre@exemple-invente.ch", "free", NOW - 110 * DAY, { revoked: NOW - 50 * DAY, customer: anna });
  db.prepare("INSERT INTO mcp_usage (client_id,day_bucket,day_count,month_bucket,month_count,total_count,last_reset,updated_at) VALUES (?,?,?,?,?,?,?,?)")
    .run("cli_anna_pro", "2000-01-01", 1, month, 250, 900, NOW - 2 * DAY, NOW - 2 * DAY);
  db.prepare("INSERT INTO mcp_usage (client_id,day_bucket,day_count,month_bucket,month_count,total_count,last_reset,updated_at) VALUES (?,?,?,?,?,?,?,?)")
    .run("cli_anna_old", "2000-01-01", 1, "2000-01", 77, 77, NOW - 60 * DAY, NOW - 60 * DAY);
  calls("cli_anna_pro", 1, 30);
  calls("cli_anna_pro", 10, 15);
  calls("cli_anna_pro", 40, 500); // hors des 28 jours
  // Un événement « client » (écrit par un navigateur) au nom réservé ne compte jamais.
  db.prepare("INSERT INTO events (kind,name,status,meta_json,origin,ts) VALUES ('custom','mcp_tool_call',200,?,'client',?)")
    .run(JSON.stringify({ client_id: "cli_anna_pro" }), NOW - DAY);
  // Un inconnu inscrit une application gratuite avec l'adresse d'Anna (adresse non vérifiée) : jamais mêlée.
  client("cli_usurpe", "anna@exemple-invente.ch", "business", NOW - 200 * DAY);
  db.prepare("INSERT INTO mcp_usage (client_id,day_bucket,day_count,month_bucket,month_count,total_count,last_reset,updated_at) VALUES (?,?,?,?,?,?,?,?)")
    .run("cli_usurpe", "2000-01-01", 1, month, 5000, 5000, NOW, NOW);
  calls("cli_usurpe", 1, 400);
  // Une adresse qui n'a que des inscriptions déclarées : pas une cliente.
  client("cli_decl", "decl@exemple-invente.ch", "free", NOW - 20 * DAY);
  calls("cli_decl", 1, 7);
  // Adresse accentuée, enregistrée en forme composée (NFC).
  customer("zo\u00e9@exemple-invente.ch", NOW - 30 * DAY);

  // Abonnée Business (compte né de l'abonnement) ; son compteur date du mois passé.
  const bea = customer("bea@exemple-invente.ch", NOW - 60 * DAY);
  client("cli_bea_biz", "bea@exemple-invente.ch", "business", NOW - 60 * DAY, { sub: "sub_invente", customer: bea });
  db.prepare("INSERT INTO mcp_usage (client_id,day_bucket,day_count,month_bucket,month_count,total_count,last_reset,updated_at) VALUES (?,?,?,?,?,?,?,?)")
    .run("cli_bea_biz", "2000-01-01", 1, "2000-01", 4000, 4000, NOW - 40 * DAY, NOW - 40 * DAY);
  calls("cli_bea_biz", 15, 12);

  // Compte d'essai seulement : interne.
  const test = customer("essai@exemple-invente.ch", NOW - 5 * DAY);
  const testOrder = order(test, "cs_test_zzz", 9900);
  db.prepare("INSERT INTO entitlements (customer_id,dataset_id,order_id,created_at) VALUES (?,?,?,?)").run(test, "jeu-b", testOrder, NOW - 5 * DAY);

  // Un tiers, qui ne doit jamais déborder sur une autre fiche.
  const tiers = customer("tiers@exemple-invente.ch", NOW - 300 * DAY);
  order(tiers, "cs_live_tiers", 19900);
  client("cli_tiers", "tiers@exemple-invente.ch", "business", NOW - 300 * DAY, { sub: "sub_tiers", customer: tiers });
  calls("cli_tiers", 1, 99);
}

describe("POST /api/admin/correspondent", () => {
  let tmp: string;
  let webRoot: string;
  beforeEach(() => {
    tmp = mkdtempSync(join(tmpdir(), "osd-correspondant-"));
    webRoot = join(tmp, "web");
    mkdirSync(webRoot);
    writeFileSync(join(webRoot, "404.html"), "<!doctype html><title>404</title>page absente");
    process.env.DATABASE_PATH = join(tmp, "t.sqlite");
    process.env.OSD_BUREAU_CONTEXT_TOKEN = TOKEN;
    process.env.ADMIN_SECRET = ADMIN;
    delete process.env.ADMIN_EMAILS;
    delete process.env.CRM_INTERNAL_EMAILS;
    _resetCorrespondentCeiling();
    getDb();
    seed();
  });
  afterEach(() => {
    closeDb();
    rmSync(tmp, { recursive: true, force: true });
    for (const k of ["DATABASE_PATH", "OSD_BUREAU_CONTEXT_TOKEN", "ADMIN_SECRET", "ADMIN_EMAILS", "MCP_BEARER_TOKEN"]) delete process.env[k];
  });

  it("sans le bon jeton : exactement la réponse d'une route absente", async () => {
    const app = createApp({ webRoot });
    const absent = await app.request("/api/admin/nexiste-pas", { method: "POST", body: "{}" });
    const absentBody = await absent.text();
    expect(absent.status).toBe(404);
    const cases: Array<string | null> = [null, "", "faux", TOKEN.slice(0, -1) + "X", TOKEN + "X", ADMIN];
    for (const token of cases) {
      const res = await post(app, { email: "anna@exemple-invente.ch" }, token);
      expect(res.status).toBe(404);
      expect(res.headers.get("content-type")).toBe(absent.headers.get("content-type"));
      expect(await res.text()).toBe(absentBody);
    }
  });

  it("porte dormante : jeton absent, trop court, ou égal à un autre secret", async () => {
    process.env.MCP_BEARER_TOKEN = "mcp-porteur-invente-0123456789abcdef";
    for (const value of [undefined, "court-0123456789", ADMIN, process.env.MCP_BEARER_TOKEN, ` ${TOKEN}`]) {
      if (value === undefined) delete process.env.OSD_BUREAU_CONTEXT_TOKEN;
      else process.env.OSD_BUREAU_CONTEXT_TOKEN = value;
      const res = await post(createApp({ webRoot }), { email: "anna@exemple-invente.ch" }, value ?? TOKEN);
      expect(res.status).toBe(404);
    }
  });

  it("le jeton du bureau n'ouvre aucune autre route d'administration", async () => {
    const app = createApp({ webRoot });
    for (const path of ["/api/admin/operations", "/api/admin/memoire", "/api/admin/stats/overview", "/api/admin/letters"]) {
      const withToken = await app.request(path, { headers: { "x-admin-secret": TOKEN } });
      const without = await app.request(path);
      expect(withToken.status).not.toBe(200);
      expect(withToken.status).toBe(without.status);
    }
  });

  it("400 à phrase fixe, sans écho de ce qui a été reçu", async () => {
    const app = createApp({ webRoot });
    const bad: Array<[unknown, string?]> = [
      [null, "pas du json anna@exemple-invente.ch"],
      [[]], [{}], [{ email: 3 }], [{ email: "" }], [{ email: "sans-arobase" }], [{ email: "a@" }],
      [{ email: "@b.ch" }], [{ email: "a b@c.ch" }], [{ email: "anna@exemple-invente.ch", autre: 1 }],
      [{ email: "anna@exemple-invente.ch", version: 2 }], [{ email: "x".repeat(250) + "@b.ch" }],
      [null, JSON.stringify({ email: "anna@exemple-invente.ch", pad: "y".repeat(2000) })],
    ];
    const bodies = new Set<string>();
    for (const [body, raw] of bad) {
      const res = await post(app, body, TOKEN, raw);
      expect(res.status).toBe(400);
      const text = await res.text();
      expect(text).not.toContain("anna");
      expect(text).not.toContain("exemple");
      bodies.add(text);
    }
    expect(bodies.size).toBe(1);
  });

  it("une adresse inventée rend « unknown », même forme fermée", async () => {
    const res = await post(createApp({ webRoot }), { email: "personne@inexistant-invente.example" });
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toContain("no-store");
    const body = await res.json();
    expect(body).toEqual({ version: 1, kind: "unknown", internal: false, declared_keys: 0, client: null });
    expect(Object.keys(body)).toEqual([...CARD_KEYS]);
  });

  it("une cliente : chiffres justes, sans montant, identifiant ni adresse", async () => {
    const res = await post(createApp({ webRoot }), { email: "  Anna@Exemple-Invente.CH ", version: 1 });
    const text = await res.text();
    const body = JSON.parse(text);
    expect(Object.keys(body)).toEqual([...CARD_KEYS]);
    expect(Object.keys(body.client)).toEqual([...CLIENT_KEYS]);
    expect(body.kind).toBe("client");
    expect(body.internal).toBe(false);
    // L'application inscrite par un inconnu avec son adresse n'est qu'un nombre, sans usage ni formule.
    expect(body.declared_keys).toBe(1);
    expect(body.client).toMatchObject({
      plan: "pro", paying: true, subscriber: false, paid_orders: 1, datasets_owned: 1, active_keys: 1,
      quota_left_month: 10_000 - 250, requests_7d: 30, requests_month: 250, downloads_30d: 1,
      age_days: 120, trend: "up",
    });
    expect(body.client.last_request_on).toBe(new Date(NOW - 2 * DAY).toISOString().slice(0, 10));
    expect(body.client.last_download_on).toBe(new Date(NOW - 3 * DAY).toISOString().slice(0, 10));
    expect(body.client.since).toBe(new Date(NOW - 120 * DAY).toISOString().slice(0, 10));
    for (const leak of ["anna", "autre@", "cli_", "cs_live", "9900", "jeu-a", "sub_", "tiers", "usurpe"]) expect(text).not.toContain(leak);
  });

  it("une abonnée : mois passé = 0 ce mois-ci, plafond entier, baisse", async () => {
    const card = correspondentOf("bea@exemple-invente.ch", NOW);
    expect(card.client).toMatchObject({
      plan: "business", paying: true, subscriber: true, paid_orders: 0, active_keys: 1,
      requests_month: 0, quota_left_month: 50_000, requests_7d: 0, trend: "down",
    });
  });

  it("commandes d'essai seulement : interne ; adresse du bureau : interne même inconnue", () => {
    expect(correspondentOf("essai@exemple-invente.ch", NOW)).toMatchObject({ internal: true, client: { plan: "account", paying: false, datasets_owned: 0, trend: "new" } });
    process.env.ADMIN_EMAILS = "bureau@exemple-invente.ch";
    expect(correspondentOf("bureau@exemple-invente.ch", NOW)).toEqual({ version: 1, kind: "unknown", internal: true, declared_keys: 0, client: null });
  });

  it("correspondance exacte : une étiquette « + » ou un autre domaine ne retrouvent personne", () => {
    expect(correspondentOf("anna+x@exemple-invente.ch", NOW).kind).toBe("unknown");
    expect(correspondentOf("anna@exemple-invente.com", NOW).kind).toBe("unknown");
    // Forme décomposée (e + accent combinant) : la même adresse, comme au CRM.
    expect(correspondentOf("zoe\u0301@exemple-invente.ch", NOW).kind).toBe("client");
  });

  it("adresse seulement déclarée par une inscription gratuite : pas une cliente, un nombre seulement", () => {
    expect(correspondentOf("decl@exemple-invente.ch", NOW)).toEqual({ version: 1, kind: "unknown", internal: false, declared_keys: 1, client: null });
  });

  it("plafond par heure : 429 au-delà, sans lire l'adresse", async () => {
    const app = createApp({ webRoot });
    for (let i = 0; i < HOURLY_CEILING - 1; i++) expect((await post(app, { email: "x@y.ch" })).status).toBe(200);
    // Avant le dernier passage permis : des passages sans jeton ou avec un faux ne consomment rien.
    for (let i = 0; i < 5; i++) expect((await post(app, { email: "x@y.ch" }, i % 2 ? null : "faux")).status).toBe(404);
    expect((await post(app, { email: "x@y.ch" })).status).toBe(200);
    const res = await post(app, { email: "anna@exemple-invente.ch" });
    expect(res.status).toBe(429);
    expect(res.headers.get("retry-after")).toMatch(/^\d+$/);
    expect(await res.text()).not.toContain("anna");
  });
});

describe("tendance", () => {
  it("suit ses seuils écrits", () => {
    expect(trendOf(50, 0, 5)).toBe("new");
    expect(trendOf(0, 0, 30)).toBe("idle");
    expect(trendOf(0, 9, 30)).toBe("down");
    expect(trendOf(0, 1, 30)).toBe("stable");
    expect(trendOf(0, 6, 30)).toBe("stable");
    expect(trendOf(2, 3, 30)).toBe("stable");
    expect(trendOf(14, 30, 30)).toBe("stable");
    expect(trendOf(4, 21, 30)).toBe("stable");
    expect(trendOf(50, 0, 13)).toBe("new");
    expect(trendOf(0, 0, 14)).toBe("idle");
    expect(trendOf(2, 0, 30)).toBe("stable");
    expect(trendOf(3, 0, 30)).toBe("up");
    expect(trendOf(30, 15, 30)).toBe("up");
    expect(trendOf(6, 15, 30)).toBe("stable");
    expect(trendOf(2, 30, 30)).toBe("down");
    expect(trendOf(4, 9, 30)).toBe("stable");
  });
});
