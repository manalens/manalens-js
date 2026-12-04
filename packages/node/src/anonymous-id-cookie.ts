/**
 * The web SDK's anonymous ID cookie, set by the site's own server (P-3026).
 *
 * Safari keeps a cookie that JavaScript writes (`document.cookie`) for at
 * most 7 days. A cookie that the site's own server sets in a `Set-Cookie`
 * header keeps its full lifetime, unless the server's IP address is not the
 * site's (Safari 16.4 and later). With the web SDK's `serverCookie` option,
 * the SDK reads this cookie and never writes it from JavaScript.
 *
 * This module has no Node.js imports, so it also runs in edge runtimes
 * (`@manalens/node/cookies`). It needs `globalThis.crypto.randomUUID`.
 */
import { SDK_COOKIES, consentCookieName } from './cookie-name.js';

/** One year, as the web SDK. The cookie is set again on every call, so the expiry rolls. */
export const ANONYMOUS_ID_MAX_AGE_SECONDS = 365 * 24 * 60 * 60;

/** A UUID of version 1 to 8, as the web SDK accepts. */
const UUID = /^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
/** A host name for the Domain attribute: letters, digits, dots and hyphens, optionally with a leading dot. */
const DOMAIN = /^\.?[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/i;

export interface AnonymousIdCookieOptions {
  /** The request's `Cookie` header (`req.headers.cookie`, `request.headers.get('cookie')`). */
  cookieHeader?: string | null;
  /** Add `Secure`. Default true; set false only for a plain `http://` page (local development). */
  secure?: boolean;
  /**
   * The cookie domain, for example `example.com` or `.example.com`, so every
   * subdomain shares the ID (the web SDK's default `crossSubdomainCookies`).
   * Default: none, a host-only cookie.
   */
  domain?: string;
  /** The lifetime in seconds. Default `ANONYMOUS_ID_MAX_AGE_SECONDS` (one year). */
  maxAgeSeconds?: number;
  /**
   * Consent mode, as the web SDK's `requireConsent`. Default false. When
   * true, the cookie is made or refreshed only when the request has the
   * project's saved consent (`mn_<hash>_consent=1`, see consentCookieName()),
   * and not with Global Privacy Control on. Needs `publishableKey`. The web
   * SDK writes the consent cookie only with `crossSubdomainCookies`; without
   * it the server never sees the consent and sets nothing, and the web SDK
   * stores the ID itself after `setConsent(true)`.
   */
  requireConsent?: boolean;
  /** The project's publishable key (`mana_pk_...`), for the consent cookie name. Needed with `requireConsent`. */
  publishableKey?: string;
  /**
   * The browser sends Global Privacy Control (`Sec-GPC: 1`). With
   * `requireConsent`, a saved consent is then not used, as in the web SDK.
   * ensureAnonymousId() reads the header itself. Default false.
   */
  globalPrivacyControl?: boolean;
}

export interface AnonymousIdCookie {
  /**
   * The visitor's anonymous ID: the valid ID from the cookie, else a new UUID.
   * Undefined when the visitor opted out (`mn_opt_out=true`), or with
   * `requireConsent` and no saved consent.
   */
  anonymousId: string | undefined;
  /**
   * The `Set-Cookie` header value. Set on every call (also for an existing
   * ID, so the one-year expiry rolls). Undefined when the anonymous ID is.
   */
  setCookie: string | undefined;
}

/** The values of the cookies in a `Cookie` header, by name. The first value of a name wins. */
function parseCookies(header: string | null | undefined): Map<string, string> {
  const cookies = new Map<string, string>();
  if (typeof header !== 'string') return cookies;
  for (const part of header.split(';')) {
    const index = part.indexOf('=');
    if (index < 0) continue;
    const name = part.slice(0, index).trim();
    let value = part.slice(index + 1).trim();
    if (value.startsWith('"') && value.endsWith('"') && value.length >= 2) value = value.slice(1, -1);
    try { value = decodeURIComponent(value); } catch { continue; }
    if (name && !cookies.has(name)) cookies.set(name, value);
  }
  return cookies;
}

/** Every valid anonymous ID in the header, in order (a host-only and a domain cookie can both be sent). */
function cookieAnonymousId(header: string | null | undefined): string | undefined {
  if (typeof header !== 'string') return undefined;
  for (const part of header.split(';')) {
    const index = part.indexOf('=');
    if (index < 0 || part.slice(0, index).trim() !== SDK_COOKIES.anonymousId) continue;
    let value = part.slice(index + 1).trim();
    try { value = decodeURIComponent(value); } catch { continue; }
    if (UUID.test(value)) return value.toLowerCase();
  }
  return undefined;
}

function newId(): string {
  const crypto = (globalThis as { crypto?: { randomUUID?: () => string } }).crypto;
  if (typeof crypto?.randomUUID !== 'function') throw new Error('globalThis.crypto.randomUUID is not available');
  return crypto.randomUUID();
}

/**
 * The anonymous ID of the request and the `Set-Cookie` value that keeps it,
 * for any framework. A valid `mn_anonymous_id` (UUID v1 to v8) is kept;
 * otherwise a new `crypto.randomUUID()` is made. The cookie has `Path=/`,
 * `Max-Age`, `SameSite=Lax`, `Secure` (unless `secure: false`) and the
 * optional `Domain`. It is not `HttpOnly`: the web SDK reads it. When the
 * request has `mn_opt_out=true`, or with `requireConsent` and no saved
 * consent, nothing is made or refreshed and both fields are undefined.
 * Throws a TypeError for a bad `domain` or `maxAgeSeconds`, and for
 * `requireConsent` without `publishableKey`.
 */
export function anonymousIdCookie(options: AnonymousIdCookieOptions = {}): AnonymousIdCookie {
  const maxAge = options.maxAgeSeconds ?? ANONYMOUS_ID_MAX_AGE_SECONDS;
  if (!Number.isInteger(maxAge) || maxAge < 1) throw new TypeError('maxAgeSeconds must be a whole number of seconds, 1 or more');
  let domain: string | undefined;
  if (options.domain !== undefined) {
    if (typeof options.domain !== 'string' || !DOMAIN.test(options.domain) || options.domain.length > 253) throw new TypeError('domain must be a host name such as example.com');
    domain = `.${options.domain.replace(/^\./, '').toLowerCase()}`;
  }
  if (options.requireConsent === true && (typeof options.publishableKey !== 'string' || options.publishableKey.trim() === '')) throw new TypeError('requireConsent needs publishableKey (mana_pk_...)');
  const consentName = options.requireConsent === true ? consentCookieName(options.publishableKey as string) : undefined;
  const cookies = parseCookies(options.cookieHeader);
  if (cookies.get(SDK_COOKIES.optOut) === 'true') return { anonymousId: undefined, setCookie: undefined };
  if (consentName && (options.globalPrivacyControl === true || cookies.get(consentName) !== '1')) return { anonymousId: undefined, setCookie: undefined };
  const anonymousId = cookieAnonymousId(options.cookieHeader) ?? newId();
  let setCookie = `${SDK_COOKIES.anonymousId}=${anonymousId}; Path=/; Max-Age=${maxAge}; SameSite=Lax`;
  if (domain) setCookie += `; Domain=${domain}`;
  if (options.secure !== false) setCookie += '; Secure';
  return { anonymousId, setCookie };
}

/** The parts of a Node.js `IncomingMessage` (or an Express request) that ensureAnonymousId() reads. */
export interface CookieRequest {
  headers: Record<string, string | string[] | undefined>;
  /** Express: true for HTTPS (with `trust proxy`, also behind a proxy). */
  secure?: boolean;
  socket?: { encrypted?: boolean } | null;
}

/** The parts of a Node.js `ServerResponse` (or an Express response) that ensureAnonymousId() uses. */
export interface CookieResponse {
  getHeader(name: string): number | string | string[] | undefined;
  setHeader(name: string, value: string | string[]): unknown;
  headersSent?: boolean;
}

export type EnsureAnonymousIdOptions = Omit<AnonymousIdCookieOptions, 'cookieHeader'>;

function header(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value.join('; ') : value;
}

/** Global Privacy Control: the `Sec-GPC: 1` request header. */
function globalPrivacyControl(req: CookieRequest): boolean {
  return header(req.headers['sec-gpc'])?.trim() === '1';
}

/** HTTPS: Express `req.secure`, a TLS socket, or `X-Forwarded-Proto: https` from a proxy. */
function isHttps(req: CookieRequest): boolean {
  if (req.secure === true || req.socket?.encrypted === true) return true;
  const forwarded = header(req.headers['x-forwarded-proto']);
  return typeof forwarded === 'string' && forwarded.split(',')[0]!.trim().toLowerCase() === 'https';
}

/**
 * Node.js and Express: read the anonymous ID from `req.headers.cookie`, or
 * make one, and add its `Set-Cookie` header to `res`. Other `Set-Cookie`
 * headers stay; an earlier `mn_anonymous_id` header of this response is
 * replaced. `secure` defaults to whether the request came over HTTPS.
 * With `requireConsent`, `globalPrivacyControl` defaults to the request's
 * `Sec-GPC: 1` header. Returns the anonymous ID (undefined after `optOut()`
 * in the browser, or with `requireConsent` and no saved consent). The
 * cookie is new for this response only: use the returned ID in this request,
 * not `req.headers.cookie`. Does nothing to `res` once its headers are sent.
 *
 * @example
 * app.use((req, res, next) => { ensureAnonymousId(req, res); next(); });
 */
export function ensureAnonymousId(req: CookieRequest, res: CookieResponse, options: EnsureAnonymousIdOptions = {}): string | undefined {
  const { anonymousId, setCookie } = anonymousIdCookie({ ...options, cookieHeader: header(req.headers.cookie), secure: options.secure ?? isHttps(req), globalPrivacyControl: options.globalPrivacyControl ?? globalPrivacyControl(req) });
  if (!setCookie || res.headersSent) return anonymousId;
  const existing = res.getHeader('Set-Cookie');
  const list = existing === undefined ? [] : Array.isArray(existing) ? existing : [String(existing)];
  res.setHeader('Set-Cookie', [...list.filter(value => !value.startsWith(`${SDK_COOKIES.anonymousId}=`)), setCookie]);
  return anonymousId;
}
