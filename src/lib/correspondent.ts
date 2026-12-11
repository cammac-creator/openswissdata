/**
 * La fiche d'UNE adresse, pour le Courrier du bureau de Claude-Alain (11.12.2026, lot f2 de la refonte du
 * Courrier ; route `POST /api/admin/correspondent`, `src/routes/admin-correspondent.ts`).
 *
 * Sa demande, le 11.12.2026 : « les data importante sur le client (payant, abonné, nbre de requete cette
 * semaine) ». Quand une personne écrit à contact@, le bureau montre à côté du mail ce que la base sait
 * d'ELLE, et de personne d'autre.
 *
 * ## Ce qui est lu, pour cette adresse exacte
 *
 * L'adresse est comparée comme au CRM (`emailKey` : forme NFC, minuscules), sans retirer d'étiquette « + » ni
 * de point : deux adresses que le CRM sépare restent séparées. Sont lus :
 *  - les comptes `customers` de cette adresse, leur fiche interne (`crm_profiles.internal`). Un compte ne naît
 *    que d'un paiement confirmé par le webhook Stripe (`stripe-webhook.ts`) : c'est la seule attache sûre ;
 *  - leurs commandes réelles (`cs_live_*`) et d'essai (`cs_test_*`), leurs droits sur des jeux, leurs
 *    téléchargements ;
 *  - les applications MCP RELIÉES à ces comptes (`mcp_clients.customer_id`, posé par le webhook seul), leur
 *    compteur de quota (`mcp_usage`) et leurs appels d'outils authentifiés (`events`, `mcp_tool_call`).
 *
 * Une application gratuite s'inscrit avec une adresse que personne ne vérifie (`register.ts`) : n'importe qui
 * peut y écrire l'adresse d'un autre. Ces applications « déclarées » ne sont jamais mêlées à la fiche : ni leur
 * usage, ni leur formule, ni leur date. Seul leur NOMBRE (actives) est rendu, à part, dans `declared_keys`, et
 * elles ne font pas d'une adresse un client (relecture de sécurité du 11.12.2026).
 *
 * ## Ce que la fiche ne dit jamais
 *
 * Aucun champ d'adresse, aucun identifiant (ni client_id, ni numéro de commande, ni référence Stripe), aucun
 * montant (l'AGENTS.md ne l'autorise pas : `paying` est un oui ou un non), aucun nom de jeu, aucun texte du
 * CRM (nom, société, note, étape). Seulement des nombres, des dates au jour près et des mots de listes fermées.
 *
 * ## Limites, écrites dans le contrat
 *
 *  - Les requêtes sont celles des applications MCP authentifiées. L'essai anonyme, l'API `/api/v1` (anonyme) et
 *    les pages du site ne s'attribuent à personne.
 *  - `requests_7d` et `trend` lisent la mesure des appels d'outils, qui peut perdre des événements sous forte
 *    charge (`event-budget.ts`) ; `requests_month` lit le compteur de quota, qui ne se perd pas.
 *  - `quota_left_month` : OpenSwissData n'a pas de crédits. C'est le reste du plafond mensuel des applications
 *    actives (plafond de la formule moins l'usage du mois civil UTC).
 */
import { getDb } from './db.js';
import { emailKey, internalEmails, prepareCustomerFunctions } from './crm-customers.js';
import { TIER_QUOTA, isValidTier, type Tier } from '../mcp/oauth/scopes.js';

export const CORRESPONDENT_VERSION = 1;

export type CorrespondentPlan = 'business' | 'standalone' | 'pro' | 'standard' | 'free' | 'files' | 'account';
export type CorrespondentTrend = 'new' | 'up' | 'stable' | 'down' | 'idle';

export interface CorrespondentClient {
  /** La formule : la plus haute des applications MCP actives, sinon « files » (fichiers achetés), sinon « account ». */
  plan: CorrespondentPlan;
  /** A payé : une commande réelle encore payée (nette d'un remboursement complet), ou un abonnement MCP actif. */
  paying: boolean;
  /** Une application MCP active adossée à un abonnement Stripe. */
  subscriber: boolean;
  paid_orders: number;
  /** Nombre de jeux sur lesquels l'adresse a un droit (jamais leurs noms). */
  datasets_owned: number;
  /** Applications MCP non révoquées. */
  active_keys: number;
  /** Reste du plafond mensuel des applications actives ; `null` sans application active. */
  quota_left_month: number | null;
  /** Appels d'outils authentifiés des 7 derniers jours glissants. */
  requests_7d: number;
  /** Requêtes comptées au quota pendant le mois civil UTC en cours. */
  requests_month: number;
  /** Jour (UTC, AAAA-MM-JJ) de la dernière requête comptée au quota. */
  last_request_on: string | null;
  /** Téléchargements de fichiers des 30 derniers jours glissants. */
  downloads_30d: number;
  last_download_on: string | null;
  /** Jour de la première trace (compte ou application), et son ancienneté en jours entiers. */
  since: string;
  age_days: number;
  trend: CorrespondentTrend;
}

export interface CorrespondentCard {
  version: typeof CORRESPONDENT_VERSION;
  /** `client` : au moins un compte né d'un paiement. Sinon `unknown`. */
  kind: 'client' | 'unknown';
  /** Adresse du bureau, compte interne, ou compte qui n'a passé que des commandes d'essai. */
  internal: boolean;
  /** Applications MCP actives inscrites sous cette adresse sans lien vérifié (adresse déclarée, non prouvée). */
  declared_keys: number;
  client: CorrespondentClient | null;
}

/** Les clés de la fiche et du bloc client, dans l'ordre : la forme fermée, tenue par l'essai. */
export const CARD_KEYS = ['version', 'kind', 'internal', 'declared_keys', 'client'] as const;
export const CLIENT_KEYS = [
  'plan', 'paying', 'subscriber', 'paid_orders', 'datasets_owned', 'active_keys', 'quota_left_month',
  'requests_7d', 'requests_month', 'last_request_on', 'downloads_30d', 'last_download_on', 'since', 'age_days',
  'trend',
] as const;

const DAY_MS = 86_400_000;
/** Ordre des formules MCP, de la plus haute à la plus basse. */
const TIER_RANK: readonly Tier[] = ['business', 'standalone', 'pro', 'standard', 'free'];
const SUBSCRIPTION_TIERS: ReadonlySet<string> = new Set(['standalone', 'business']);

/** Seuils de la tendance (appels des 7 derniers jours face à la moyenne hebdomadaire des 21 jours d'avant). */
export const TREND_RULES = {
  /** En dessous de cette ancienneté, la fiche dit « new » : pas d'historique à comparer. */
  newBeforeDays: 14,
  upRatio: 1.5,
  downRatio: 0.5,
  /** Écart minimal, en appels par semaine, pour parler de hausse ou de baisse. */
  minDelta: 3,
} as const;

const isoDay = (ms: number | null | undefined): string | null =>
  typeof ms === 'number' && Number.isFinite(ms) && ms > 0 ? new Date(ms).toISOString().slice(0, 10) : null;

/** La tendance, d'après deux nombres et l'ancienneté. Exportée pour ses essais. */
export function trendOf(last7: number, previous21: number, ageDays: number): CorrespondentTrend {
  if (ageDays < TREND_RULES.newBeforeDays) return 'new';
  if (last7 === 0 && previous21 === 0) return 'idle';
  const weekly = previous21 / 3;
  if (weekly === 0) return last7 >= TREND_RULES.minDelta ? 'up' : 'stable';
  if (last7 >= weekly * TREND_RULES.upRatio && last7 - weekly >= TREND_RULES.minDelta) return 'up';
  if (last7 <= weekly * TREND_RULES.downRatio && weekly - last7 >= TREND_RULES.minDelta) return 'down';
  return 'stable';
}

interface CustomerRow { id: number; created_at: number; internal: number }
interface McpClientRow { client_id: string; tier: string; created_at: number; revoked_at: number | null; stripe_subscription_id: string | null }
interface UsageRow { month_bucket: string; month_count: number; updated_at: number }

const placeholders = (n: number) => Array.from({ length: n }, () => '?').join(',');

/**
 * La fiche de `rawEmail`. Ne lève pas pour une adresse inconnue : `kind: 'unknown'`, même forme. L'appelant a
 * déjà vérifié la forme de l'adresse. `now` sert aux essais.
 */
export function correspondentOf(rawEmail: string, now = Date.now()): CorrespondentCard {
  const asked = emailKey(rawEmail.trim());
  const db = getDb();
  prepareCustomerFunctions(db);
  const ownerAddress = internalEmails().includes(asked);

  return db.transaction((): CorrespondentCard => {
    const customers = db.prepare(
      `SELECT c.id, c.created_at, COALESCE(p.internal,0) internal
         FROM customers c LEFT JOIN crm_profiles p ON p.customer_id=c.id
        WHERE crm_email_key(c.email)=?`,
    ).all(asked) as CustomerRow[];
    const ids = customers.map(r => r.id);
    const inIds = placeholders(ids.length);

    // Applications reliées par le webhook à un compte de cette adresse : les seules dont l'usage est lu.
    const clients = ids.length
      ? db.prepare(
        `SELECT client_id, tier, created_at, revoked_at, stripe_subscription_id FROM mcp_clients
          WHERE customer_id IN (${inIds})`,
      ).all(...ids) as McpClientRow[]
      : [];
    // Applications qui se réclament seulement de l'adresse : un nombre, rien d'autre.
    const declaredKeys = (db.prepare(
      `SELECT COUNT(*) n FROM mcp_clients
        WHERE crm_email_key(email)=? AND revoked_at IS NULL
          ${ids.length ? `AND (customer_id IS NULL OR customer_id NOT IN (${inIds}))` : ''}`,
    ).get(asked, ...ids) as { n: number }).n;

    if (!customers.length) {
      return { version: CORRESPONDENT_VERSION, kind: 'unknown', internal: ownerAddress, declared_keys: declaredKeys, client: null };
    }

    const orders = ids.length
      ? db.prepare(
        `SELECT
           COALESCE(SUM(CASE WHEN status='paid' AND stripe_session_id GLOB 'cs_live_*' AND amount_chf-refunded_chf>0 THEN 1 ELSE 0 END),0) paid,
           COALESCE(SUM(CASE WHEN stripe_session_id GLOB 'cs_live_*' THEN 1 ELSE 0 END),0) live,
           COALESCE(SUM(CASE WHEN stripe_session_id GLOB 'cs_test_*' THEN 1 ELSE 0 END),0) test
           FROM orders WHERE customer_id IN (${inIds})`,
      ).get(...ids) as { paid: number; live: number; test: number }
      : { paid: 0, live: 0, test: 0 };

    const datasetsOwned = ids.length
      ? (db.prepare(
        `SELECT COUNT(DISTINCT e.dataset_id) n FROM entitlements e
           JOIN orders o ON o.id=e.order_id AND o.stripe_session_id GLOB 'cs_live_*'
          WHERE e.customer_id IN (${inIds})`,
      ).get(...ids) as { n: number }).n
      : 0;
    const downloads = ids.length
      ? db.prepare(
        `SELECT COALESCE(SUM(CASE WHEN created_at>=? THEN 1 ELSE 0 END),0) recent, MAX(created_at) last
           FROM download_activity WHERE customer_id IN (${inIds})`,
      ).get(now - 30 * DAY_MS, ...ids) as { recent: number; last: number | null }
      : { recent: 0, last: null };

    const clientIds = clients.map(r => r.client_id);
    const inClients = placeholders(clientIds.length);
    const usage = clientIds.length
      ? db.prepare(`SELECT client_id, month_bucket, month_count, updated_at FROM mcp_usage WHERE client_id IN (${inClients})`)
        .all(...clientIds) as Array<UsageRow & { client_id: string }>
      : [];
    const currentMonth = new Date(now).toISOString().slice(0, 7);
    // Le compteur du mois n'est remis à zéro qu'au prochain appel : un mois passé vaut 0 pour le mois en cours.
    const monthUsed = new Map(usage.map(u => [u.client_id, u.month_bucket === currentMonth ? u.month_count : 0]));
    const requestsMonth = [...monthUsed.values()].reduce((a, b) => a + b, 0);
    const lastRequest = usage.reduce<number | null>((max, u) => (max === null || u.updated_at > max ? u.updated_at : max), null);

    // Appels d'outils authentifiés de ces applications : 7 derniers jours, et les 21 jours d'avant.
    const calls = clientIds.length
      ? db.prepare(
        `SELECT COALESCE(SUM(CASE WHEN ts>=? THEN 1 ELSE 0 END),0) last7,
                COALESCE(SUM(CASE WHEN ts<? THEN 1 ELSE 0 END),0) previous21
           FROM events
          WHERE name='mcp_tool_call' AND ts>=? AND ts<=? AND origin IN ('server','legacy')
            AND json_extract(meta_json,'$.client_id') IN (${inClients})`,
      ).get(now - 7 * DAY_MS, now - 7 * DAY_MS, now - 28 * DAY_MS, now, ...clientIds) as { last7: number; previous21: number }
      : { last7: 0, previous21: 0 };

    const active = clients.filter(r => r.revoked_at === null && isValidTier(r.tier));
    const subscriber = active.some(r => r.stripe_subscription_id !== null && SUBSCRIPTION_TIERS.has(r.tier));
    const topTier = TIER_RANK.find(t => active.some(r => r.tier === t));
    const plan: CorrespondentPlan = topTier ?? (orders.paid > 0 ? 'files' : 'account');
    const quotaLeft = active.length
      ? active.reduce((sum, r) => sum + Math.max(TIER_QUOTA[r.tier as Tier].month - (monthUsed.get(r.client_id) ?? 0), 0), 0)
      : null;

    const firstSeen = Math.min(...customers.map(r => r.created_at), ...clients.map(r => r.created_at));
    const ageDays = Math.max(0, Math.floor((now - firstSeen) / DAY_MS));
    const internal = ownerAddress || customers.some(r => r.internal !== 0) || (orders.test > 0 && orders.live === 0);

    return {
      version: CORRESPONDENT_VERSION,
      kind: 'client',
      internal,
      declared_keys: declaredKeys,
      client: {
        plan,
        paying: orders.paid > 0 || subscriber,
        subscriber,
        paid_orders: orders.paid,
        datasets_owned: datasetsOwned,
        active_keys: active.length,
        quota_left_month: quotaLeft,
        requests_7d: calls.last7,
        requests_month: requestsMonth,
        last_request_on: isoDay(lastRequest),
        downloads_30d: downloads.recent,
        last_download_on: isoDay(downloads.last),
        since: isoDay(firstSeen) ?? isoDay(now)!,
        age_days: ageDays,
        trend: trendOf(calls.last7, calls.previous21, ageDays),
      },
    };
  })();
}
