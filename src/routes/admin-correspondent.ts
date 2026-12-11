/**
 * POST /api/admin/correspondent : la fiche d'UNE adresse, pour le Courrier du bureau (11.12.2026, lot f2 de la
 * refonte du Courrier). Le contenu et ses règles : `src/lib/correspondent.ts`.
 *
 * Corps : `{ "email": "…" }`, et au plus `"version": 1` en plus. L'adresse voyage dans le corps d'un POST,
 * jamais dans le chemin ni dans la chaîne de requête, pour qu'aucun journal d'accès ne la porte.
 *
 * La porte :
 *  - ouverte par UN jeton à part, `OSD_BUREAU_CONTEXT_TOKEN` (en-tête `X-Admin-Secret`, comme la porte
 *    d'IBANforge), et par rien d'autre : `ADMIN_SECRET` ne l'ouvre pas, et ce jeton n'ouvre aucune autre route ;
 *  - dormante tant que ce jeton manque, fait moins de 32 signes, ou vaut un autre secret du serveur ;
 *  - sans le bon jeton, la réponse est celle d'une route qui n'existe pas (404 de l'application, même corps),
 *    pour ne pas dire qu'elle est là ; comparaison à temps constant (empreintes de même longueur) ;
 *  - 400 à phrase fixe pour tout corps refusé, sans écho de ce qui a été reçu ;
 *  - 120 passages acceptés par heure au plus (429 au-delà), compteur en mémoire (une seule réplique) ;
 *  - rien n'est journalisé : ni le corps, ni l'adresse, ni la sorte trouvée. `trackApiRequest` saute déjà
 *    `/api/admin`.
 */
import { createHash, timingSafeEqual } from 'node:crypto';
import { Hono, type Context } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { correspondentOf, CORRESPONDENT_VERSION } from '../lib/correspondent.js';

export const adminCorrespondentRoute = new Hono();

export const TOKEN_ENV = 'OSD_BUREAU_CONTEXT_TOKEN';
export const MIN_TOKEN_LENGTH = 32;
/** Un corps plus long n'est pas une adresse : refusé avant toute analyse. */
export const MAX_BODY_BYTES = 1024;
/** La longueur maximale d'une adresse (RFC 5321). */
const MAX_EMAIL_LENGTH = 254;
export const HOURLY_CEILING = 120;
const HOUR_MS = 3_600_000;

/** Les autres secrets du serveur : un jeton du bureau posé à la même valeur que l'un d'eux laisse la porte fermée. */
const OTHER_SECRETS = [
  'ADMIN_SECRET', 'MCP_BEARER_TOKEN', 'SESSION_SECRET', 'GUICHET_JETON', 'OAUTH_SIGNING_SECRET', 'WATERMARK_SECRET',
  'OSD_BACKUP_KEY', 'OSD_SIGNING_KEY_ED25519', 'OSD_VEILLE_TELEGRAM_TOKEN', 'STRIPE_SECRET_KEY',
  'STRIPE_WEBHOOK_SECRET', 'RESEND_API_KEY', 'R2_SECRET_ACCESS_KEY', 'ZEFIX_REST_PASSWORD', 'GSC_SERVICE_ACCOUNT_JSON',
  'PLAUSIBLE_API_KEY',
] as const;

const digest = (value: string) => createHash('sha256').update(value, 'utf8').digest();

/** Le jeton attendu, ou `null` quand la porte doit rester dormante. */
function expectedToken(): string | null {
  const token = process.env[TOKEN_ENV] ?? '';
  if (token.length < MIN_TOKEN_LENGTH || token.trim() !== token) return null;
  if (OTHER_SECRETS.some(name => (process.env[name] ?? '') === token)) return null;
  return token;
}

function tokenAccepted(c: Context): boolean {
  const expected = expectedToken();
  const given = c.req.header('x-admin-secret');
  if (expected === null || !given) return false;
  // Empreintes de même longueur : la comparaison ne dit ni la longueur ni le préfixe juste.
  return timingSafeEqual(digest(given), digest(expected));
}

let windowStart = 0;
let windowCount = 0;
/** Pour les essais seulement. */
export function _resetCorrespondentCeiling(): void { windowStart = 0; windowCount = 0; }

function underCeiling(now: number): boolean {
  if (now - windowStart >= HOUR_MS) { windowStart = now; windowCount = 0; }
  if (windowCount >= HOURLY_CEILING) return false;
  windowCount += 1;
  return true;
}

function invalid(c: Context) {
  return c.json({ error: 'invalid_body', message: 'Expected a JSON object with a single "email" string.' }, 400);
}

adminCorrespondentRoute.post(
  '/',
  // Sans le bon jeton, rien n'est lu du corps : la réponse est celle d'une route absente.
  async (c, next) => {
    if (!tokenAccepted(c)) return c.notFound();
    c.header('Cache-Control', 'private, no-store');
    if (!underCeiling(Date.now())) {
      c.header('Retry-After', String(Math.ceil((windowStart + HOUR_MS - Date.now()) / 1000)));
      return c.json({ error: 'rate_limited' }, 429);
    }
    await next();
  },
  bodyLimit({ maxSize: MAX_BODY_BYTES, onError: c => invalid(c) }),
  async (c) => {
    let text: string;
    try { text = await c.req.text(); } catch { return invalid(c); }
    if (Buffer.byteLength(text, 'utf8') > MAX_BODY_BYTES) return invalid(c);
    let body: unknown;
    try { body = JSON.parse(text); } catch { return invalid(c); }
    if (typeof body !== 'object' || body === null || Array.isArray(body)) return invalid(c);
    const keys = Object.keys(body);
    if (!keys.includes('email') || keys.some(k => k !== 'email' && k !== 'version')) return invalid(c);
    const { email, version } = body as { email: unknown; version?: unknown };
    // Une seule forme servie aujourd'hui ; une forme nouvelle s'ajoutera ici sans retirer la première.
    if (version !== undefined && version !== CORRESPONDENT_VERSION) return invalid(c);
    if (typeof email !== 'string') return invalid(c);
    const trimmed = email.trim();
    if (trimmed.length === 0 || trimmed.length > MAX_EMAIL_LENGTH) return invalid(c);
    const at = trimmed.lastIndexOf('@');
    if (at <= 0 || at === trimmed.length - 1 || /[\s\u0000-\u001f\u007f]/.test(trimmed)) return invalid(c);
    return c.json(correspondentOf(trimmed));
  },
);
