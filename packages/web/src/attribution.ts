// Adapted from getformo/sdk's EventFactory and traffic-source sanitizer.
import type { AnalyticsEvent, ScreenInfo } from './types';
import { attributionContext } from './attribution-contract';
import { cleanPagePath, cleanSegments, pageUrlParts, trimEndSlashes } from './url-privacy';

/**
 * The referrer to send: the full URL of the page that linked here. Each
 * identifier segment of the path becomes `:id` and a trailing slash is
 * removed. The query and the fragment are cleaned like the page URL
 * (pageUrlParts): values that look secret, campaign parameters and
 * tracking.excludeQueryParams are removed; a URL that is too long keeps only
 * the origin and the path. The browser gives only the origin when the linking
 * page sets a strict Referrer-Policy, and that is the default
 * (strict-origin-when-cross-origin).
 */
export function referrerUrl(ref: URL, excludedParams: readonly string[] = []): string {
  const path = trimEndSlashes(cleanSegments(ref.pathname));
  return pageUrlParts(ref, path, excludedParams).url;
}

export function pageContext(pageUrl = location.href, excludedParams: readonly string[] = []): AnalyticsEvent['context'] {
  const url = new URL(pageUrl);
  const path = url.pathname !== '/' ? cleanPagePath(trimEndSlashes(url.pathname)) : '/';
  // Campaign parameters are campaign fields. The page URL keeps the other
  // query parameters and the fragment, without the names and values that can
  // hold a secret (url-privacy.ts) and without tracking.excludeQueryParams.
  // The collector applies the same rules again, with the project's list.
  const campaign = attributionContext({}, url, excludedParams);
  let referrer = '';
  if (document.referrer) {
    try {
      const ref = new URL(document.referrer);
      // Android Chrome reports an app's package when a link opens from an app,
      // e.g. android-app://com.google.android.youtube/. The collector classifies it.
      if (ref.protocol === 'android-app:') referrer = `android-app://${ref.host.toLowerCase()}`;
      else if (ref.hostname !== url.hostname && /^https?:$/.test(ref.protocol)) referrer = referrerUrl(ref, excludedParams);
    } catch { /* Ignore malformed referrers. */ }
  }
  return {
    page: { path, title: document.title.slice(0, 300), ...pageUrlParts(url, path, excludedParams) },
    referrer,
    ...campaign,
    locale: navigator.language?.slice(0, 32),
    ...utcOffset(),
    ...deviceDetails(),
  };
}

const pixels = (value: unknown): number | undefined => typeof value === 'number' && Number.isFinite(value) && value >= 1 ? Math.min(Math.round(value), 100000) : undefined;
/** The viewport: a whole number of CSS pixels from 1 to 100000, else left out. */
const viewport = (value: unknown): number | undefined => { const size = typeof value === 'number' && Number.isFinite(value) ? Math.round(value) : 0; return size >= 1 && size <= 100000 ? size : undefined; };
const definedOnly = <T extends object>(value: T): Partial<T> => Object.fromEntries(Object.entries(value).filter(([, item]) => item !== undefined)) as Partial<T>;

/**
 * Device details of every event (P-2893, P-3031): the screen size and pixel
 * density, the viewport (`innerWidth`, `innerHeight`) now, and the IANA time
 * zone. A value the browser does not give is left out. `context.system` is
 * added by the SDK instance (device.ts).
 */
export function deviceDetails(): { screen?: ScreenInfo; timezone?: string } {
  const out: { screen?: ScreenInfo; timezone?: string } = {};
  if (typeof window !== 'undefined') {
    const ratio = window.devicePixelRatio;
    const screen = definedOnly({
      width: pixels(window.screen?.width),
      height: pixels(window.screen?.height),
      density: typeof ratio === 'number' && ratio >= 0.25 && ratio <= 16 ? Math.round(ratio * 100) / 100 : undefined,
      viewport_width: viewport(window.innerWidth),
      viewport_height: viewport(window.innerHeight),
    });
    if (Object.keys(screen).length) out.screen = screen;
  }
  try {
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (typeof zone === 'string' && zone.length <= 64 && /^[A-Za-z0-9_+\-/]+$/.test(zone)) out.timezone = zone;
  } catch { /* No Intl time zone support. */ }
  return out;
}

/**
 * The clock's offset from UTC in minutes (480 for UTC+8). The collector uses
 * it only to match a game install to a website visit and does not store it on
 * events. It accepts -720 to 840; any other value is left out.
 */
export function utcOffset(now: Date = new Date()): { utc_offset?: number } {
  const minutes = 0 - now.getTimezoneOffset();
  return Number.isInteger(minutes) && minutes >= -720 && minutes <= 840 ? { utc_offset: minutes } : {};
}
