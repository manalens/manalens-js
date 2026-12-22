import type { TrackingOptions } from './tracking';
import type { acquisitionKeys } from './attribution-contract';
import type { AppInfo, AppOptions } from './app';
import type { LoggerOptions } from './logger';
export type Traits = Record<string, string | number | boolean | null>;

/** The browser portion of Formo's event envelope. */
/**
 * The screen of the device in CSS pixels (P-2893), and the window's
 * viewport (`innerWidth`, `innerHeight`) at the event (P-3031).
 */
export interface ScreenInfo { width?: number; height?: number; density?: number; viewport_width?: number; viewport_height?: number }

/**
 * Device facts (P-3031, manalens sdks/SPEC.md "Device details"). Chromium
 * only: `os_version`, `cpu_arch`, and `device_model` on Android (UA client
 * hints). Game mode only: `cpu_cores`, `memory_mb`, `gpu` (the WebGL
 * renderer) and `graphics_api`. Never joined into an ID.
 */
export interface SystemInfo {
  os_version?: string;
  cpu_arch?: 'x64' | 'x86' | 'arm64' | 'arm';
  cpu_cores?: number;
  memory_mb?: number;
  gpu?: string;
  graphics_api?: 'webgl2' | 'webgl';
  device_model?: string;
}

export interface AnalyticsEvent {
  type: 'page' | 'track' | 'identify' | 'traits';
  event?: string;
  message_id: string;
  /**
   * `web` on an http(s) page. `app` on an installed-app page (`app://`,
   * `file://`, a Tauri or Capacitor scheme) with a valid `app` option: then
   * the context has no page, referrer or campaign fields.
   */
  channel: 'web' | 'app';
  version: string;
  original_timestamp: string;
  context: Partial<Record<(typeof acquisitionKeys)[number], string>> & {
    /** Web events only (channel `web`). */
    /** `url` keeps the query and the fragment without secrets; `hash` is the kept fragment with `#`. */
    page?: { path: string; title: string; url: string; hash?: string };
    /** Web events only (channel `web`). */
    referrer?: string;
    utm_source?: string;
    utm_medium?: string;
    utm_campaign?: string;
    utm_term?: string;
    utm_content?: string;
    ref?: string;
    paid_source?: string;
    click_id?: string;
    locale?: string;
    /** The clock's offset from UTC in minutes. For install matching only; not stored on events. */
    utc_offset?: number;
    /** Formo-style SDK identification. */
    library_name?: string;
    library_version?: string;
    /** Set from the `app` option on every event (browser and Electron games). */
    app?: AppInfo;
    /** Device details (P-2893, P-3031): screen size, pixel density and viewport. */
    screen?: ScreenInfo;
    /** Device facts (P-3031); see SystemInfo. Left out when there are none. */
    system?: SystemInfo;
    /** The IANA time zone, for example `Europe/Berlin`. */
    timezone?: string;
    /** `detected`: an automated browser (see automation.ts); `allowed`: the allowAutomation option is on. */
    automation?: 'detected' | 'allowed';
  };
  properties: Record<string, string | number | boolean | null>;
  /** Persistent first-party browser ID (UUID). Absent only in consent mode before consent. */
  anonymous_id?: string;
  /** Client session ID (UUID); rotates after 30 minutes without events. Absent like anonymous_id. */
  session_id?: string;
  /** Set by identify() and attached to every later event until reset(). */
  user_id?: string;
  /** identify and traits events only. */
  traits?: Traits;
}

export interface AnalyticsOptions {
  /**
   * The project publishable key (`mana_pk_...`). It is public and safe in a
   * page or a game build. The server resolves it to the project. Any other
   * value, such as a secret key (`mana_sk_`) or an API key (`mana_api_`), is
   * refused: never put those in browser code. Required.
   */
  publishableKey: string;
  /**
   * Collector base URL. The SDK posts to `<endpoint>/v0/events`. Default:
   * `https://events.manalens.dev`. Set it only for a reverse proxy (your own
   * domain, or a path such as `/mana`) or a local collector.
   */
  endpoint?: string;
  /**
   * The base URL for link(). Default: the endpoint
   * (`https://events.manalens.dev` takes `POST /v0/link` too). Set it when
   * the endpoint is a reverse proxy: send the link to
   * `https://events.manalens.dev`, so the link limit per IP address counts
   * players, not your proxy.
   */
  apiEndpoint?: string;
  /**
   * Link the itch.io account of the player automatically, default true. The
   * SDK reads the itch.io API key from `window.Itch.env.ITCHIO_API_KEY` (the
   * itch.io app sets it for an HTML5 game) or from `process.env.ITCHIO_API_KEY`
   * (an Electron or NW.js game with Node access). The itch.io app sets the key
   * only when the `.itch.toml` action has `scope = "profile:me"`. When a valid
   * key exists, the SDK posts it once per launch to `<apiEndpoint>/v0/link`,
   * after consent and after the collector accepts the first event batch with
   * the anonymous ID. Manalens counts itch.io revenue only for an install that
   * sent events before the link. It never stores or logs the key and never puts it in an
   * event. Set false to send none: linkItch() still works.
   * Snippet: data-itch-link="false".
   */
  itchLink?: boolean;
  /**
   * Scope identity cookies to the apex domain (`.example.com`) so subdomains
   * such as app.example.com and example.com share one anonymous ID. Default true,
   * like Formo. Set false for host-only cookies.
   */
  crossSubdomainCookies?: boolean;
  /**
   * The site's server sets the `mn_anonymous_id` cookie (P-3026), for example
   * with `ensureAnonymousId()` of `@manalens/node` in a middleware. Default
   * false. Safari keeps a cookie that JavaScript writes for at most 7 days,
   * but a cookie from the site's own server in a `Set-Cookie` header for its
   * full lifetime. When true, the SDK reads the cookie and never writes,
   * refreshes or moves it from JavaScript. When the cookie is missing (a
   * static page, the first request), the SDK creates and stores the ID
   * itself, as without the option. `reset()`, `optOut()` and
   * `setConsent(false)` still delete it. The session, user ID and opt-out
   * cookies stay with the SDK.
   */
  serverCookie?: boolean;
  /**
   * Consent mode, default false. When true, no cookie or localStorage is read
   * or written (except the saved consent `mn_<hash>_consent` and the opt-out flag),
   * and events carry no anonymous_id / session_id / user_id, until
   * setConsent(true). setConsent(true) saves the consent for one year, so
   * later page loads start with consent. setConsent(false) saves a withdrawal,
   * which other open tabs and subdomains follow. With Global Privacy Control on
   * (`navigator.globalPrivacyControl`), a saved consent is not used; a call
   * to setConsent(true) on the page still grants. For sites behind a consent
   * banner (e.g. EU visitors).
   */
  requireConsent?: boolean;
  /**
   * Keep events from automated browsers, default false. Manalens drops events
   * from WebDriver (Selenium, Puppeteer, Playwright), PhantomJS, Nightmare and
   * Cypress, and from bot user agents such as HeadlessChrome. Set this only in
   * the build that your own end-to-end tests load, to see their events.
   * Snippet: data-allow-automation="true".
   */
  allowAutomation?: boolean;
  /**
   * Send page views automatically, default true: the first page on load, and
   * each client-side navigation (history.pushState / replaceState when the
   * path changes, back and forward, and the `manalens:navigate` event). Set false
   * and call page() yourself, for example on a router's page-load event.
   * App events (an installed-app page with the `app` option) have no page
   * views: this option and page() send nothing there.
   */
  autoPageviews?: boolean;
  /**
   * Send a `store_click` event when a visitor clicks a link to a game's store
   * page, default true. Steam (`store.steampowered.com/app/<id>`,
   * `s.team/a/<id>`, `steam://store/<id>`), itch.io (`<user>.itch.io/<game>`),
   * Epic (`store.epicgames.com/p/<slug>`) and GOG (`www.gog.com/game/<slug>`).
   * Properties `store` (`steam`, `itch`, `epic` or `gog`), `app_id`, and
   * `url` (the link with only its UTM parameters), and `widget_id` when the
   * link is a Manalens store button widget (`data-manalens-widget`). A left click, a middle
   * click, Enter on a focused link, and a click with a modifier key count.
   * When the click leaves the page, the keepalive send on `pagehide`
   * delivers it. Set false to send none.
   */
  storeClicks?: boolean;
  /**
   * Send an `outbound_click` event when a visitor clicks an http(s) link to
   * another site, default true (P-2978). A link to a subdomain of the same
   * site (www.game.com to shop.game.com) is not outbound. Store links
   * (`store_click`) and cross-domain links (`mn_aid`) are left out.
   * Properties `url` (origin and path, only the UTM parameters, no
   * fragment, at most 512 characters), `domain` (the host name) and `text`
   * (the link text, at most 100 characters). The same clicks count as for
   * storeClicks. Set false to send none. Snippet: data-outbound-clicks="false".
   */
  outboundClicks?: boolean;
  /** Events per request, default 30, from 1 to 50 (the collector takes at most 50). A full batch sends at once, except during a backoff wait after a failed send. */
  batchSize?: number;
  /**
   * Send the queue every this many milliseconds, default 15000. The page
   * hiding or closing sends at once with keepalive requests, at most 60000
   * bytes (UTF-8) of request bodies in flight together, as browsers refuse
   * keepalive bodies over 64 KiB. Events that do not fit stay queued (and
   * stored with persistQueue) for the next send.
   */
  flushIntervalMs?: number;
  /**
   * How many times a batch is sent again after a server error (408, 429 or
   * 5xx), default 3, from 0 to 10. Network errors (offline) do not count: the
   * events wait in memory until the network is back. A 413 (batch too large)
   * is not counted: the SDK halves the batch and sends again. Other 4xx
   * responses are not retried.
   */
  retryCount?: number;
  /** Queue limit in bytes (serialized events), default and maximum 500 KiB (512000 bytes), minimum 200 bytes. The oldest events are dropped first. */
  maxQueueSize?: number;
  /**
   * Hosts, paths and timezones where nothing is sent, and query parameters
   * never read. See TrackingOptions. A boolean is a simple switch, like
   * Formo: `false` is the same as `disabled: true`; `true` tracks everywhere
   * (the default; localhost is tracked too).
   */
  tracking?: boolean | TrackingOptions;
  /** Suppress events and all browser storage access when true. */
  disabled?: boolean;
  /** Console logs, off by default. `{ enabled: true }` prints all levels. */
  logger?: LoggerOptions;
  /**
   * Called once at the end of the constructor with the instance, also when
   * the SDK is disabled. An error thrown in it is caught and logged.
   */
  ready?: (analytics: import('./index').Analytics) => void;
  /**
   * Called when events are dropped after a send: the collector refused them
   * (a 4xx other than 408, 413 and 429, or a 413 for a single event), or a
   * server error (408, 429, 5xx) repeated
   * more than retryCount times. Network errors (offline) do not call it: those
   * events wait in memory. An error thrown in it is caught.
   */
  errorHandler?: (error: Error) => void;
  /**
   * App context for a browser or Electron game, sent as `context.app` on every
   * event. On an http(s) page it goes next to `context.page` and the channel
   * stays `web`. On an installed-app page (`app://`, `file://`, a Tauri or
   * Capacitor scheme) the events are app events: channel `app`, no
   * `context.page`, no page views, and `sent_at` in each request. It feeds
   * the App filters and breakdowns (platform, storefront, version, build,
   * engine). An invalid object is dropped with a console warning.
   * `store_app_id` is the Steam App ID of this build (1 to 10 digits; a whole
   * number also works). A browser has no Steam API, so the game sets it. A
   * bad value is dropped with a console warning; the rest is kept.
   */
  app?: AppOptions;
  /**
   * Game mode for a browser or Electron game, default false. Needs a valid
   * `app` option: without one, game mode is off and a console warning says
   * why. The SDK then sends `game_open` on each start, `session_start` and
   * `session_end` (with `duration_s`), and an `error` event for each uncaught
   * error and unhandled promise rejection. Websites leave it off. The session
   * ends on `pagehide`; an Electron game calls `await analytics.shutdown()`
   * before it quits.
   */
  game?: boolean;
  /**
   * Keep unsent events in browser storage (IndexedDB, else localStorage) and
   * send them on the next load: at most 1000 events, none older than 7 days.
   * Only with a valid `app` option. Default true in game mode, else false.
   * Nothing is written before consent in consent mode, and optOut() or
   * setConsent(false) deletes the stored events. Events that shutdown() could
   * not send in its time stay stored.
   */
  persistQueue?: boolean;
  /**
   * Game mode: a main thread blocked for this many milliseconds is a hang,
   * sent as an `error` with `error_type` `game_hang` and `hang_duration_s` (seconds),
   * when the thread runs again. Default 5000; 0 turns hang detection off;
   * other values are kept between 1000 and 60000. No hang is reported while
   * the page is hidden or just after it becomes visible.
   */
  hangThresholdMs?: number;
}

/** The request of link(): a Steam ticket from `GetAuthTicketForWebApi("manalens")`, as hex. */
export interface LinkRequest {
  provider: 'steam';
  /** The bytes of the ticket as a hex string: 32 to 4096 hex characters, an even number. */
  ticket: string;
}

/**
 * The result of link() and linkItch(). `linked` is true when the store
 * accepted the ticket or the key. `status` is the HTTP status (0 when nothing
 * was sent or the network failed). `code` is the error code of the API, such
 * as `STEAM_TICKET_INVALID`, `STEAM_NOT_CONNECTED`, `ITCH_KEY_INVALID` or
 * `ITCH_NOT_CONNECTED`, or a code of the SDK: `DISABLED`, `CONSENT_REQUIRED`,
 * `EXCLUDED`, `NETWORK_ERROR`, `NO_KEY` (linkItch() found no valid key), or
 * `IDENTITY_CHANGED` (reset() or a consent change during a Retry-After wait).
 */
export interface LinkResult {
  linked: boolean;
  status: number;
  code?: string;
}
