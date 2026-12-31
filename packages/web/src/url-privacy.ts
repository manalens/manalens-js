// The query string and the #fragment of a page URL, without the parameters
// that can hold a secret or a personal value. Keep in step with the collector
// (packages/shared/src/url-privacy.ts in the Manalens monorepo), which applies
// the same rules again, plus the project's "Remove these query parameters".
import { campaignKeys, clickNetworks } from './attribution-contract';
import { decode, decodings, emailPattern } from './personal-value';

/** Names that are always removed (lower case). */
export const builtInExcludedQueryParams = [
  'token', 'access_token', 'refresh_token', 'id_token', 'auth_token', 'code', 'state', 'nonce', 'key', 'api_key', 'apikey',
  'secret', 'client_secret', 'password', 'pass', 'passwd', 'pwd', 'auth', 'authorization', 'credential', 'credentials',
  'session', 'session_id', 'sessionid', 'sid', 'jwt', 'signature', 'sig', 'hmac', 'otp', 'ticket', 'owns', 'email',
  'oauth_token', 'oauth_verifier', 'privy_oauth_code', 'privy_oauth_state', 'privy_oauth_provider', 'mn_aid',
] as const;
const excludedNamePattern = /token|secret|passw|signature|api[_-]?key|^openid\./i;
/** Campaign parameters are sent as campaign fields, not in the URL. */
const campaignParams = new Set<string>([...campaignKeys, ...clickNetworks.map(([key]) => key), 'gad_source', 'ref', 'referral', 'referral_code'].map(name => name.toLowerCase()));

const builtIn = new Set<string>(builtInExcludedQueryParams);
/**
 * Credential words that also count inside a longer name, on word boundaries
 * (`access-token`, `x_code`, `authToken`, `user.email`). `state`, `pass` and
 * `key` count only as the whole name, as they are common words in game URLs.
 */
const boundaryWords = new Set(['token', 'code', 'secret', 'password', 'passwd', 'pwd', 'auth', 'jwt', 'otp', 'signature', 'sig', 'session', 'sid', 'nonce', 'ticket', 'owns', 'email', 'credential', 'credentials', 'hmac', 'apikey', 'oauth']);

/**
 * A parameter name as the rules compare it: decoded until it stops changing
 * (at most 4 times), without leading `?`, `#`, `!` or `/`, without a trailing
 * `[]` or `[n]`, trimmed and in lower case. `%253Fcode%5B%5D` is `code`.
 */
export function normalizeParamName(raw: string): string {
  let name = raw;
  for (let step = 0; step < 4; step++) {
    let next = name;
    try { next = decodeURIComponent(name.replace(/\+/g, ' ')); } catch { break; }
    if (next === name) break;
    name = next;
  }
  return name.trim().replace(/^[?#!/]+/, '').replace(/\[\d*\]$/, '').trim().toLowerCase();
}

/** The words of a name: split at camelCase and at every character that is not a letter or a digit. */
const nameWords = (raw: string): string[] => raw.replace(/([a-z0-9])([A-Z])/g, '$1_$2').toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);

/**
 * True when a parameter name is removed: by the built-in list (the whole
 * name, a credential word in it, or excludedNamePattern) or by the project's
 * list (`extra`, lower case; the whole normalized name only).
 */
export function isExcludedParamName(name: string, extra: ReadonlySet<string> = new Set()): boolean {
  const normalized = normalizeParamName(name);
  if (builtIn.has(normalized) || excludedNamePattern.test(normalized) || extra.has(normalized)) return true;
  // Words from the decoded name before lower-casing, so `authToken` splits.
  let decoded = name;
  for (let step = 0; step < 4; step++) { try { const next = decodeURIComponent(decoded); if (next === decoded) break; decoded = next; } catch { break; } }
  return nameWords(decoded).some(word => boundaryWords.has(word));
}

const secretPrefix = /^(cs_live_|cs_test_|sk_|rk_|whsec_|mana_sk_|mana_api_)/i;
const dotToken = /^[A-Za-z0-9_-]{4,}(?:\.[A-Za-z0-9_-]{4,}){1,2}$/;
const steamId = /(?:^|\D)\d{17}(?:\D|$)/;
const tokenCharacters = /^[A-Za-z0-9_\-+/=.~%:]+$/;

/**
 * True when a value looks like a secret or a personal value, whatever its
 * parameter name: a Stripe or Manalens secret prefix (`cs_live_`, `cs_test_`,
 * `sk_`, `rk_`, `whsec_`, `mana_sk_`), a JWT or a signed `xxx.yyy(.zzz)`
 * token, an email address, a 17-digit SteamID, or a random-looking string
 * over 64 characters. The raw value and its decoded forms are checked.
 */
export function looksLikeSecret(raw: string): boolean {
  return decodings(raw).some(form => {
    const value = form.trim();
    if (!value) return false;
    if (secretPrefix.test(value)) return true;
    if (dotToken.test(value) && value.split('.').some(part => part.length >= 16)) return true;
    if (emailPattern.test(value) || steamId.test(value)) return true;
    return value.length > 64 && tokenCharacters.test(value);
  });
}

/**
 * True when a decoded value holds URL structure, which can carry a secret
 * under another name (`?next=https%3A%2F%2Fx%2F%3Ftoken%3Dabc`, `?r=a%3Db%26code%3D1`):
 * `://`, or `?`, `&` or `;` together with `=`. Such a value is removed whole.
 */
function holdsUrlStructure(raw: string): boolean {
  return decodings(raw).some(value => value.includes('://') || (/[?&;]/.test(value) && value.includes('=')));
}

/** The pairs of a query string or a fragment (separated by `&` or `;`), without the parameters the rules remove. Pure. */
function cleanPairs(text: string, extra: ReadonlySet<string>): string {
  const kept: string[] = [];
  for (const pair of text.split(/[&;]/)) {
    if (!pair) continue;
    const at = pair.indexOf('=');
    const rawName = at < 0 ? pair : pair.slice(0, at);
    // A name with `/` (a route part read as a name, `#/a/b/token=x`) is never a real parameter: removed.
    const name = normalizeParamName(rawName);
    const value = at < 0 ? '' : pair.slice(at + 1);
    if (!name || name.includes('/') || isExcludedParamName(rawName, extra) || campaignParams.has(name) || looksLikeSecret(value) || looksLikeSecret(rawName) || holdsUrlStructure(value)) continue;
    kept.push(pair);
  }
  return kept.join('&');
}

const uuid = /^[0-9a-f]{8}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{12}$/i;
/**
 * True for a path segment that looks like an identifier or a secret: a UUID,
 * hex of 16 or more characters, a mixed letter and digit ID (mixedId),
 * 6 or more digits, or what looksLikeSecret finds (a token, JWT, email or SteamID).
 */
/** 20 or more base64url characters with a digit, or 10 or more with 3 digits and 3 letters (`abc123def456`). */
const mixedId = (value: string): boolean => /^[A-Za-z0-9_-]+$/.test(value) && /\d/.test(value)
  && (value.length >= 20 || (value.length >= 10 && (value.match(/\d/g) || []).length >= 3 && (value.match(/[A-Za-z]/g) || []).length >= 3));
function identifierSegment(raw: string): boolean {
  const value = decode(raw);
  // Token characters: `+`, `=`, `%`, `~` in a segment of 8 or more characters, or `.` too in one over 12 (base64 parts, signed values).
  return uuid.test(value) || /^[0-9a-f]{16,}$/i.test(value) || mixedId(value) || (value.length >= 8 && /[+=%~]/.test(raw)) || (value.length > 12 && /[+=%~.]/.test(raw)) || /^\d{6,}$/.test(value) || looksLikeSecret(raw);
}

/** A path-like part (`/letters/abc123def456`): each identifier segment becomes `:id`; route words stay. */
export function cleanSegments(path: string): string {
  return path.split('/').map(segment => (segment && identifierSegment(segment) ? ':id' : segment)).join('/');
}

/** Route words before a one-time token (`/reset-password/<token>`, `/verifyEmail/<token>`, `/magic-link/<token>`). */
const tokenRouteWords = new Set(['reset', 'password', 'verify', 'verification', 'confirm', 'confirmation', 'activate', 'activation', 'magic', 'invite', 'invitation', 'unsubscribe', 'token']);

/**
 * The page path to send: `:id` in place of each identifier or token anywhere
 * after a route word such as `reset` or `verify` (`/reset/MQ/<token>`,
 * `/email/verify/1/<hash>`), and of each segment with an email address
 * anywhere (`/profile/name@example.com`). Other segments stay.
 */
export function cleanPagePath(path: string): string {
  let afterRoute = false;
  return path.split('/').map(segment => {
    if (decodings(segment).some(form => emailPattern.test(form)) || (afterRoute && segment && identifierSegment(segment))) return ':id';
    afterRoute ||= nameWords(decode(segment)).some(word => tokenRouteWords.has(word));
    return segment;
  }).join('/');
}

/** `path` without the slashes at its end. A loop: `/\/+$/` is quadratic on a path with many slashes. */
export function trimEndSlashes(path: string): string {
  let end = path.length;
  while (end > 0 && path[end - 1] === '/') end--;
  return path.slice(0, end);
}

/** The query string (without `?`) to store: the URL's query without the removed parameters. */
/**
 * The fragment (without `#`) to store. A fragment of `key=value` pairs
 * (`#l=hello&x=1`, or a route then pairs: `#/play?l=hello`) keeps the pairs
 * that pass the rules. Any other fragment is kept with each identifier
 * segment replaced by `:id` (`#/letters/:id`); a one-segment fragment that
 * is an identifier or a secret, or a fragment with a URL in it, is removed.
 * Empty when nothing is kept.
 */
export function cleanFragment(hash: string, extra: ReadonlySet<string>): string {
  const fragment = hash.replace(/^#/, '');
  if (!fragment || decodings(fragment).some(value => value.includes('://'))) return '';
  // Pairs have a `=` before a value; a `=` only at the end is base64 padding, not a pair.
  if (!/=[^=]/.test(fragment)) {
    // The whole fragment first: a secret can hold `/` (base64) and pass segment by segment.
    if (looksLikeSecret(fragment)) return '';
    if (!fragment.includes('/')) return identifierSegment(fragment) ? '' : fragment;
    return cleanSegments(fragment);
  }
  // The route and the pairs: `#/play?l=1` (a route, `?`, pairs), `#?l=1` (no route),
  // `#/a/b/x=1` (the route is up to the last `/` before the first pair).
  const firstPair = fragment.search(/=(?![=?]|$)/);
  const question = fragment.indexOf('?');
  let route = '', rest = fragment;
  if (question >= 0 && question < firstPair) { route = fragment.slice(0, question); rest = fragment.slice(question + 1); }
  else if (fragment.startsWith('/')) { const slash = fragment.lastIndexOf('/', firstPair); route = fragment.slice(0, slash); rest = fragment.slice(slash + 1); }
  const pairs = cleanPairs(rest, extra);
  const keptRoute = route && !looksLikeSecret(route) ? cleanSegments(route) : '';
  return keptRoute && pairs ? `${keptRoute}?${pairs}` : keptRoute || pairs;
}

/** The longest page URL the collector accepts. */
const maxUrlLength = 2048;

/**
 * The page URL and fragment to send: origin, path, and the query and the
 * fragment without the removed parameters. `excludedParams` is
 * tracking.excludeQueryParams. When the result is longer than the collector
 * accepts, the query and the fragment are left out.
 */
export function pageUrlParts(url: URL, path: string, excludedParams: readonly string[] = []): { url: string; hash?: string } {
  const extra = new Set(excludedParams.filter(name => typeof name === 'string').map(name => name.trim().toLowerCase()));
  const query = cleanPairs(url.search.replace(/^\?/, ''), extra);
  const fragment = cleanFragment(url.hash, extra);
  const hash = fragment ? `#${fragment}` : '';
  const full = `${url.origin}${path}${query ? `?${query}` : ''}${hash}`;
  if (full.length > maxUrlLength) return { url: `${url.origin}${path}` };
  return { url: full, ...(hash ? { hash } : {}) };
}
