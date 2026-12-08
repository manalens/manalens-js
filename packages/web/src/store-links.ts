// Clicks on links to a game's store page (P-2903, P-2978): the `store_click`
// event. The wishlist model counts, per campaign, the visitors who clicked
// through to the store. Stores: Steam, itch.io, Epic Games Store and GOG.
// Another store adds a matcher here with its own `store` value; the event and
// its properties stay the same. Other links to another site are
// `outbound_click` events (outboundLink below).
import { cleanSegments, looksLikeSecret } from './url-privacy';

/** The reserved event name. */
export const STORE_CLICK_EVENT = 'store_click';

/** Stores with a matcher. The values follow `context.app.storefront` and the server `purchase` event. */
export type Store = 'steam' | 'itch' | 'epic' | 'gog';

export interface StoreLink {
  store: Store;
  /**
   * The store's ID of the game, as a string: the Steam App ID (`1234560`),
   * `<user>/<game>` on itch.io (`studio/my-game`), or the slug of the store
   * page on Epic (`my-game`) and GOG (`my_game`).
   */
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

/** A slug of a store page: letters, digits, `-`, `_` and `.`, at most 100 characters. */
const SLUG = /^[A-Za-z0-9][A-Za-z0-9_\-.]{0,99}$/;
/** itch.io hosts that are not a creator page. */
const ITCH_RESERVED = new Set(['www', 'static', 'img', 'api', 'itch']);

/** itch.io game pages: `<user>.itch.io/<game>`. The creator page itself (`<user>.itch.io/`) is not a game. */
const itch: Matcher = url => {
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
  const host = url.hostname.toLowerCase().replace(/\.$/, '');
  const user = /^([a-z0-9][a-z0-9-]{0,62})\.itch\.io$/.exec(host)?.[1];
  const game = url.pathname.split('/').filter(Boolean)[0];
  if (!user || ITCH_RESERVED.has(user) || !game || !SLUG.test(game)) return null;
  const slug = game.toLowerCase();
  return { store: 'itch', appId: `${user}/${slug}`, path: `/${slug}` };
};

/** Epic Games Store pages: `store.epicgames.com/p/<slug>`, also with a locale (`/en-US/p/<slug>`). */
const epic: Matcher = url => {
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
  if (url.hostname.toLowerCase().replace(/\.$/, '') !== 'store.epicgames.com') return null;
  const parts = url.pathname.split('/').filter(Boolean);
  const at = parts[0]?.toLowerCase() === 'p' ? 0 : parts[1]?.toLowerCase() === 'p' ? 1 : -1;
  const slug = at < 0 ? undefined : parts[at + 1];
  if (!slug || !SLUG.test(slug)) return null;
  return { store: 'epic', appId: slug.toLowerCase(), path: `/p/${slug.toLowerCase()}` };
};

/** GOG pages: `www.gog.com/game/<slug>`, also with a locale (`/en/game/<slug>`). */
const gog: Matcher = url => {
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
  const host = url.hostname.toLowerCase().replace(/\.$/, '');
  if (host !== 'www.gog.com' && host !== 'gog.com') return null;
  const parts = url.pathname.split('/').filter(Boolean);
  const at = parts[0]?.toLowerCase() === 'game' ? 0 : parts[1]?.toLowerCase() === 'game' ? 1 : -1;
  const slug = at < 0 ? undefined : parts[at + 1];
  if (!slug || !SLUG.test(slug)) return null;
  return { store: 'gog', appId: slug.toLowerCase(), path: `/game/${slug.toLowerCase()}` };
};

const matchers: readonly Matcher[] = [steam, itch, epic, gog];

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
    const host = found.store === 'gog' ? 'www.gog.com' : url.hostname.toLowerCase().replace(/\.$/, '');
    const origin = url.protocol === 'steam:' ? `steam://store/${found.appId}` : `https://${host}${found.path}`;
    const full = `${origin}${utmQuery(url)}`;
    return { store: found.store, app_id: found.appId, url: full.length <= MAX_URL_LENGTH ? full : origin };
  }
  return null;
}

/** The link of a click: its `href`, and the element for the link text. */
export interface ClickedLink { href: string; element: LinkElement }
type LinkElement = { tagName?: unknown; href?: unknown; getAttribute?: (name: string) => string | null; textContent?: unknown };

/**
 * The link of a click: the nearest `<a>` or `<area>` with an `href` on the
 * event's path (open shadow roots too). SVG links have an `href` object.
 */
export function clickedLink(event: Event): ClickedLink | undefined {
  let nodes: unknown[] = typeof event.composedPath === 'function' ? event.composedPath() : [];
  if (!nodes.length) {
    // Without composedPath: walk up from the target.
    nodes = [];
    for (let node = event.target as { parentNode?: unknown } | null; node && nodes.length < 64; node = node.parentNode as typeof node) nodes.push(node);
  }
  for (const node of nodes.slice(0, 64)) {
    const element = node as LinkElement | null;
    if (!element || typeof element.tagName !== 'string') continue;
    const tag = element.tagName.toLowerCase();
    if (tag !== 'a' && tag !== 'area') continue;
    if (typeof element.href === 'string' && element.href) return { href: element.href, element };
    const raw = element.getAttribute?.('href') ?? element.getAttribute?.('xlink:href');
    return raw ? { href: raw, element } : undefined;
  }
  return undefined;
}

/** The href of the clicked link (see clickedLink). */
export function clickedHref(event: Event): string | undefined {
  return clickedLink(event)?.href;
}

/** The attribute that marks a Manalens store button widget (G-2556). */
export const WIDGET_ATTRIBUTE = 'data-manalens-widget';
/** A widget ID: 20 characters from a-z and 0-9, the format of the Manalens widgets API. */
const WIDGET_ID = /^[a-z0-9]{20}$/;

/**
 * The widget ID of a clicked link (G-2556): the `data-manalens-widget`
 * attribute of a store button widget, or an empty string when the link has
 * none or the value is not a widget ID. Never throws.
 */
export function linkWidgetId(element: LinkElement): string {
  try {
    const value = element.getAttribute?.(WIDGET_ATTRIBUTE);
    return typeof value === 'string' && WIDGET_ID.test(value) ? value : '';
  } catch { return ''; }
}

/** The reserved event name of a click on a link to another site (P-2978). */
export const OUTBOUND_CLICK_EVENT = 'outbound_click';
/** The link text is at most this long. */
export const MAX_LINK_TEXT = 100;

export interface OutboundLink {
  /** Origin and path (identifier segments become `:id`), with only the UTM parameters; no fragment; at most MAX_URL_LENGTH characters. */
  url: string;
  /** The host name of the link, in lower case. */
  domain: string;
}

/**
 * Hosts where each subdomain is another site (a public suffix of a hosting
 * service): `a.github.io` and `b.github.io` are two sites.
 */
const SHARED_HOSTS = ['github.io', 'gitlab.io', 'itch.io', 'vercel.app', 'netlify.app', 'pages.dev', 'workers.dev', 'web.app', 'firebaseapp.com', 'herokuapp.com', 'onrender.com', 'glitch.me', 'neocities.org', 'blogspot.com', 'wordpress.com', 'substack.com', 'tumblr.com', 'webflow.io', 'framer.website', 'notion.site', 'wixsite.com', 'carrd.co', 'newgrounds.com', 'crazygames.com', 'poki.com'];
/** Second-level labels under a country code (`co.uk`, `com.au`): the site is one label more. */
const COUNTRY_SECOND_LEVELS = new Set(['co', 'com', 'net', 'org', 'gov', 'edu', 'ac', 'or', 'ne', 'go', 'gob', 'nic', 'ltd', 'plc']);

/**
 * The site of a host name without a public suffix list: the last two labels
 * (`game.com` for `shop.game.com`), three under a country code second level
 * (`game.co.uk`), and one label more on a shared host (`studio.itch.io`). An
 * IP address or a single label is its own site. Pure.
 */
export function siteOf(hostname: string): string {
  const host = hostname.toLowerCase().replace(/\.$/, '');
  if (!host.includes('.') || /^[\d.]+$/.test(host) || host.includes(':') || host.startsWith('[')) return host;
  const labels = host.split('.');
  const shared = SHARED_HOSTS.find(suffix => host === suffix || host.endsWith(`.${suffix}`));
  if (shared) return labels.slice(-(shared.split('.').length + 1)).join('.');
  const country = labels.length >= 3 && labels[labels.length - 1].length === 2 && COUNTRY_SECOND_LEVELS.has(labels[labels.length - 2]);
  return labels.slice(country ? -3 : -2).join('.');
}

/**
 * The outbound link of a URL, or null when it is not one: an http or https
 * link to another site than `pageHost` (a subdomain of the same site is not
 * outbound), and not a store link or a cross-domain link (`mn_aid`). Pure;
 * never throws.
 */
export function outboundLink(href: string, base: string | undefined, pageHost: string): OutboundLink | null {
  let url: URL;
  try { url = new URL(href, base); } catch { return null; }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
  const domain = url.hostname.toLowerCase().replace(/\.$/, '');
  if (!domain || siteOf(domain) === siteOf(pageHost)) return null;
  if (url.searchParams.has('mn_aid') || storeLink(url.href)) return null;
  const origin = `${url.protocol}//${url.host.toLowerCase()}`;
  const path = cleanSegments(url.pathname);
  const withQuery = `${origin}${path}${utmQuery(url)}`;
  const withPath = `${origin}${path}`;
  return { url: withQuery.length <= MAX_URL_LENGTH ? withQuery : withPath.length <= MAX_URL_LENGTH ? withPath : origin, domain };
}

/**
 * The text of a link: its text content, else its `aria-label` or `title`,
 * with white space joined, at most MAX_LINK_TEXT characters. Empty when it
 * looks like a personal value (an email, a token). Never throws.
 */
export function linkText(element: LinkElement): string {
  try {
    const raw = typeof element.textContent === 'string' && element.textContent.trim() ? element.textContent : element.getAttribute?.('aria-label') || element.getAttribute?.('title') || '';
    const text = raw.slice(0, 2000).replace(/\s+/g, ' ').trim().slice(0, MAX_LINK_TEXT).trim();
    return text && !looksLikeSecret(text) ? text : '';
  } catch { return ''; }
}
