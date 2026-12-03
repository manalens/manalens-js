/**
 * The identity cookies of the web SDK (P-3025): fixed names, the same for
 * every Manalens project on a domain. They do not depend on the publishable
 * key, so a key rotation keeps the visitor, the session and the opt-out.
 * packages/web/src/storage.ts (IDENTITY_KEYS) writes the same names. A server
 * reads `mn_anonymous_id` (and `mn_session_id`) to join a checkout or a
 * sign-in to the browser's visitor.
 *
 * @example
 * const anonymousId = req.cookies[SDK_COOKIES.anonymousId]; // 'mn_anonymous_id'
 */
export const SDK_COOKIES = {
  anonymousId: 'mn_anonymous_id',
  sessionId: 'mn_session_id',
  userId: 'mn_user_id',
  optOut: 'mn_opt_out',
} as const;

/** The short name of a web SDK identity cookie. */
export type SdkCookie = 'anonymous_id' | 'session_id' | 'user_id' | 'opt_out';

const NAMES: Record<SdkCookie, string> = {
  anonymous_id: SDK_COOKIES.anonymousId,
  session_id: SDK_COOKIES.sessionId,
  user_id: SDK_COOKIES.userId,
  opt_out: SDK_COOKIES.optOut,
};

/**
 * The full name of a web SDK identity cookie: `sdkCookieName('anonymous_id')`
 * is `mn_anonymous_id`. Throws a TypeError for any other name (also for the
 * two-argument form of SDK 0.4, which took the publishable key first).
 */
export function sdkCookieName(name: SdkCookie): string {
  const cookie = Object.prototype.hasOwnProperty.call(NAMES, name) ? NAMES[name] : undefined;
  if (!cookie) throw new TypeError(`Unknown web SDK cookie: ${String(name)}. Use anonymous_id, session_id, user_id or opt_out`);
  return cookie;
}
