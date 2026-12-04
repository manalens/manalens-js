/**
 * `@manalens/node/cookies`: the web SDK cookie helpers without the rest of
 * the SDK. No Node.js imports, so it also runs in edge runtimes (Next.js
 * middleware on the edge, Cloudflare Workers).
 */
export { sdkCookieName, consentCookieName, SDK_COOKIES } from './cookie-name.js';
export type { SdkCookie } from './cookie-name.js';
export { anonymousIdCookie, ensureAnonymousId, ANONYMOUS_ID_MAX_AGE_SECONDS } from './anonymous-id-cookie.js';
export type { AnonymousIdCookie, AnonymousIdCookieOptions, CookieRequest, CookieResponse, EnsureAnonymousIdOptions } from './anonymous-id-cookie.js';
