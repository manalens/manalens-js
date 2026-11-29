// Clicks on links to a game's store page (P-2903): the `store_click` event.
// The wishlist model counts, per campaign, the visitors who clicked through
// to the store. Only Steam today. Another store (itch.io, Epic) adds a
// matcher here with its own `store` value; the event and its properties stay
// the same.
import { looksLikeSecret } from './url-privacy';

/** The reserved event name. */
export const STORE_CLICK_EVENT = 'store_click';

/** Stores with a matcher. The values follow `context.app.storefront` and the server `purchase` event. */
export type Store = 'steam';

export interface StoreLink {
  store: Store;
  /** The store's ID of the game, as a string (`1234560`). */
  app_id: string;
  /** The link without its fragment, other query parameters, or personal values; at most MAX_URL_LENGTH characters. */
  url: string;
}

/**
 * The collector refuses a whole event when a property string is over 1024
 * characters. The URL stays well under that.
 */
export const MAX_URL_LENGTH = 512;
/** Each kept UTM value is at most this long. */
const MAX_UTM_VALUE = 100;
/** UTM parameters are kept: Steam UTM Analytics reads them on the store page. */
const UTM_KEYS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content'] as const;
const APP_ID = /^\d{1,10}$/;

type Matcher = (url: URL) => { store: Store; appId: string; path: string } | null;

/**
 * Steam store pages: `store.steampowered.com/app/<id>/...` (also the age
 * check `/agecheck/app/<id>`), the short link `s.team/a/<id>`, and the client
 * link `steam://store/<id>`. A wishlist widget is a Steam iframe: a click in
 * it never reaches the page, so it is not counted.
 */
const steam: Matcher = url => {
  const host = url.hostname.toLowerCase().replace(/\.$/, '');
  const parts = url.pathname.split('/').filter(Boolean);
  if (url.protocol === 'steam:') {
    // steam://store/<id>: the URL parser puts `store` in the host on some engines and in the path on others.
    const segments = [host, ...parts].filter(Boolean);
    return segments[0] === 'store' && APP_ID.test(segments[1] ?? '') ? { store: 'steam', appId: segments[1], path: '' } : null;
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
  if (host === 'store.steampowered.com') {
    const at = parts[0]?.toLowerCase() === 'agecheck' ? 1 : 0;
    if (parts[at]?.toLowerCase() !== 'app' || !APP_ID.test(parts[at + 1] ?? '')) return null;
    // The path up to the app's name slug (`/app/1234560/My_Game/`); later segments are left out.
    const slug = parts[at + 2] && /^[A-Za-z0-9_\-.]{1,100}$/.test(parts[at + 2]) ? `/${parts[at + 2]}/` : '/';
    return { store: 'steam', appId: parts[at + 1], path: `/app/${parts[at + 1]}${slug}` };
  }
  if (host === 's.team' && parts[0] === 'a' && APP_ID.test(parts[1] ?? '')) return { store: 'steam', appId: parts[1], path: `/a/${parts[1]}` };
  return null;
};

const matchers: readonly Matcher[] = [steam];

/** The UTM parameters of a link, with short values that do not look secret. */
function utmQuery(url: URL): string {
  const kept = new URLSearchParams();
  for (const key of UTM_KEYS) {
    const value = url.searchParams.get(key);
    if (value && value.length <= MAX_UTM_VALUE && !looksLikeSecret(value)) kept.set(key, value);
  }
  const query = kept.toString();
  return query ? `?${query}` : '';
}

/** The store link of a URL, or null when it is not a store page link. Pure; never throws. */
export function storeLink(href: string, base?: string): StoreLink | null {
  let url: URL;
  try { url = new URL(href, base); } catch { return null; }
  for (const match of matchers) {
    const found = match(url);
    if (!found) continue;
    const origin = url.protocol === 'steam:' ? `steam://store/${found.appId}` : `https://${url.hostname.toLowerCase()}${found.path}`;
    const full = `${origin}${utmQuery(url)}`;
    return { store: found.store, app_id: found.appId, url: full.length <= MAX_URL_LENGTH ? full : origin };
  }
  return null;
}

/**
 * The link of a click: the nearest `<a>` or `<area>` with an `href` on the
 * event's path (open shadow roots too). SVG links have an `href` object.
 */
export function clickedHref(event: Event): string | undefined {
  let nodes: unknown[] = typeof event.composedPath === 'function' ? event.composedPath() : [];
  if (!nodes.length) {
    // Without composedPath: walk up from the target.
    nodes = [];
    for (let node = event.target as { parentNode?: unknown } | null; node && nodes.length < 64; node = node.parentNode as typeof node) nodes.push(node);
  }
  for (const node of nodes.slice(0, 64)) {
    const element = node as { tagName?: unknown; href?: unknown; getAttribute?: (name: string) => string | null } | null;
    if (!element || typeof element.tagName !== 'string') continue;
    const tag = element.tagName.toLowerCase();
    if (tag !== 'a' && tag !== 'area') continue;
    if (typeof element.href === 'string' && element.href) return element.href;
    const raw = element.getAttribute?.('href') ?? element.getAttribute?.('xlink:href');
    return raw || undefined;
  }
  return undefined;
}
