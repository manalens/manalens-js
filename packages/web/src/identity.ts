// Persistent first-party identity, adapted from getformo/sdk's
// src/event/utils.ts (generateAnonymousId / clearAnonymousId).
import { cookiesAreOff, getCookie, identityCookieDomain, readLocal, readSession, removeCookie, removeLocal, removeSession, setCookie, writeLocal, writeSession } from './storage';

const ONE_YEAR_SECONDS = 365 * 24 * 60 * 60;
/** A session ends after 30 minutes without an event. */
export const SESSION_TIMEOUT_MS = 30 * 60 * 1000;
/**
 * A session is never older than this, also with continuous activity. The
 * collector's session rule does not use a client session of more than 24 hours.
 */
export const SESSION_MAX_AGE_MS = 24 * 60 * 60 * 1000;
const UUID = /^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;

/** Page-lifetime fallback when cookies and localStorage are both unavailable. */
const volatile = new Map<string, string>();

/**
 * A random v4 UUID. `crypto.randomUUID` exists only in secure contexts (HTTPS
 * and localhost), so on a plain http:// page the ID is built from
 * `crypto.getRandomValues`, which works in every context.
 */
export function randomId(): string {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

function validId(value: string | undefined): string | undefined {
  return value && UUID.test(value) ? value : undefined;
}

/**
 * Write `value` to a first-party cookie. With cross-subdomain sharing the
 * cookie is apex-scoped; a rejected apex write retries host-only. When the
 * cookie sticks, fallback copies are discarded. When it does not, the value
 * goes to localStorage and then memory.
 */
function persist(key: string, value: string, maxAge: number, crossSubdomain: boolean): void {
  const domain = identityCookieDomain(crossSubdomain);
  setCookie(key, value, { maxAge, ...(domain ? { domain } : {}) });
  if (domain && getCookie(key) !== value) setCookie(key, value, { maxAge });
  if (getCookie(key) === value) {
    volatile.delete(key);
    if (readLocal(key)) removeLocal(key);
    return;
  }
  writeLocal(key, value);
  volatile.set(key, value);
}

/**
 * The `serverCookie` option (P-3026): the site's server sets the anonymous
 * ID cookie in a `Set-Cookie` header. Safari caps a cookie that JavaScript
 * writes at 7 days, but not one from the site's own server, so the SDK then
 * only reads it: rewriting it from JavaScript would make it a capped cookie
 * again. Each SDK instance passes its own setting, so another instance on the
 * page cannot turn it off. `onMissing` runs when the cookie is not there.
 */
export interface ServerCookie { onMissing?: () => void }

/**
 * Read the anonymous ID (cookie, then localStorage, then memory) or create
 * one, and re-persist it. With `serverCookie`, a valid cookie is returned
 * without any write; without it (a static page, the first request) the ID is
 * created and stored as without the option.
 */
export function generateAnonymousId(key: string, crossSubdomain: boolean, serverCookie?: ServerCookie): string {
  if (serverCookie) {
    const fromServer = validId(getCookie(key));
    if (fromServer) return fromServer;
    serverCookie.onMissing?.();
  }
  const id = validId(getCookie(key)) ?? validId(readLocal(key)) ?? validId(volatile.get(key)) ?? randomId();
  // Re-setting on every read refreshes the one-year expiry and migrates a
  // legacy host-only cookie to the apex domain when cross-subdomain is on.
  persist(key, id, ONE_YEAR_SECONDS, crossSubdomain);
  return id;
}

/** Clear the anonymous ID from every storage layer. */
export function clearAnonymousId(key: string): void {
  removeCookie(key);
  removeLocal(key);
  volatile.delete(key);
}

/**
 * The stored session when it is still current: at most 30 minutes since the
 * last activity and less than 24 hours since its start. A value in the format
 * of pre-release SDK builds (`<uuid>.<last activity ms>`, no start time) is not
 * current, so the first event after an SDK update starts a new session.
 */
function storedSession(key: string, now: number): { id: string; startedAt: number } | undefined {
  for (const raw of [getCookie(key), readLocal(key), volatile.get(key)]) {
    const [id, at, start] = raw?.split('.') ?? [];
    const last = Number(at);
    const startedAt = Number(start);
    const active = Number.isFinite(last) && last > now - SESSION_TIMEOUT_MS && last <= now + 60_000;
    const young = start !== undefined && start !== '' && Number.isFinite(startedAt) && startedAt > now - SESSION_MAX_AGE_MS && startedAt <= now + 60_000;
    if (id && validId(id) && active && young) return { id, startedAt };
  }
  return undefined;
}

/**
 * Read the current session ID or start a new one, then record activity. A new
 * session starts after 30 minutes without an event, and when the session is
 * 24 hours old. Stored as `<uuid>.<last activity ms>.<start ms>` with a
 * rolling 30-minute cookie and the same localStorage / memory fallbacks as
 * the anonymous ID.
 */
export function touchSessionId(key: string, crossSubdomain: boolean, now = Date.now()): string {
  return touchSession(key, crossSubdomain, now).id;
}

/** touchSessionId() with the session's start time (game mode measures `duration_s` from it). */
export function touchSession(key: string, crossSubdomain: boolean, now = Date.now()): { id: string; startedAt: number } {
  const session = storedSession(key, now) ?? { id: randomId(), startedAt: now };
  persist(key, `${session.id}.${now}.${session.startedAt}`, SESSION_TIMEOUT_MS / 1000, crossSubdomain);
  return session;
}

/** The stored session ID when it is still current, else undefined. Never starts one. */
export function readSessionId(key: string, now = Date.now()): string | undefined {
  return storedSession(key, now)?.id;
}

/**
 * The session ID that the next event will have. It does not count as
 * activity: a current session is returned as stored; only when there is none
 * does this start one.
 */
export function currentSessionId(key: string, crossSubdomain: boolean, now = Date.now()): string {
  return storedSession(key, now)?.id ?? touchSessionId(key, crossSubdomain, now);
}

export const clearSessionId = clearAnonymousId;

/**
 * Like Formo's `user-id` key: a browser-session cookie, cleared by reset().
 * On an installed-app page (no cookies) it is kept in sessionStorage, which
 * also lasts until the app or the window closes.
 */
export function readUserId(key: string): string | undefined {
  const value = cookiesAreOff() ? readSession(key) : getCookie(key);
  return value && value.length <= 255 ? value : undefined;
}

export function writeUserId(key: string, userId: string, crossSubdomain: boolean): void {
  if (cookiesAreOff()) { writeSession(key, userId); return; }
  const domain = identityCookieDomain(crossSubdomain);
  setCookie(key, userId, domain ? { domain } : {});
}

export function clearUserId(key: string): void {
  removeCookie(key);
  if (cookiesAreOff()) removeSession(key);
}

/**
 * Forget the copies of the identity that only this window has: page memory,
 * and the user ID in sessionStorage on an installed-app page. Another tab
 * cannot delete them.
 */
export function clearWindowIdentity(keys: { anonymousId: string; sessionId: string; userId: string }): void {
  volatile.delete(keys.anonymousId);
  volatile.delete(keys.sessionId);
  if (cookiesAreOff()) removeSession(keys.userId);
}

/** Persistent opt-out flag: one-year cookie plus a localStorage copy. */
export function readOptOut(key: string): boolean {
  return getCookie(key) === 'true' || readLocal(key) === 'true';
}

export function writeOptOut(key: string, optedOut: boolean, crossSubdomain: boolean): void {
  if (!optedOut) { removeCookie(key); removeLocal(key); return; }
  const domain = identityCookieDomain(crossSubdomain);
  setCookie(key, 'true', { maxAge: ONE_YEAR_SECONDS, ...(domain ? { domain } : {}) });
  writeLocal(key, 'true');
}

/**
 * Saved consent (P-2980): `mn_<hash>_consent`, per project (the key has the hash of
 * the publishable key), so the consent of another project is never read. `1`
 * is written by setConsent(true) in consent mode. `0` is written when a
 * consent is withdrawn (setConsent(false), optOut()), so that the other open
 * tabs and the other subdomains, which have their own localStorage, stop too.
 *
 * Where it is kept follows the visitor ID cookie rule:
 * - localStorage always. It belongs to this origin only, so another host
 *   cannot write it.
 * - A one-year cookie only with crossSubdomainCookies, on the apex domain
 *   when the browser accepts one (subdomains of the site then share the
 *   consent, as they share the visitor ID). It wins over localStorage. Without
 *   the option the cookie is never written or read: a page cannot tell a cookie
 *   of its own host from a cookie that another subdomain set on the parent
 *   domain.
 */
export function readConsent(key: string, crossSubdomain: boolean): 'granted' | 'withdrawn' | undefined {
  const cookie = crossSubdomain ? getCookie(key) : undefined;
  const value = cookie === '1' || cookie === '0' ? cookie : readLocal(key);
  return value === '1' ? 'granted' : value === '0' ? 'withdrawn' : undefined;
}

export function writeConsent(key: string, granted: boolean, crossSubdomain: boolean): void {
  const value = granted ? '1' : '0';
  writeLocal(key, value);
  if (!crossSubdomain) { if (!granted) removeCookie(key); return; }
  const domain = identityCookieDomain(true);
  setCookie(key, value, { maxAge: ONE_YEAR_SECONDS, ...(domain ? { domain } : {}) });
}

/** Keep a withdrawal that came from the shared cookie on this origin too: the cookie can expire before localStorage. */
export function keepWithdrawal(key: string): void {
  if (readLocal(key) !== '0') writeLocal(key, '0');
}

/** Test hook: forget page-lifetime memory, as a new page load would. */
export function __resetIdentityMemory(): void { volatile.clear(); }
