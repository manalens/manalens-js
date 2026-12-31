# @manalens/web

## 0.25.1

### Patch Changes

- 00b8334: The page path hides email addresses: a path segment with an email address becomes `:id` (`/profile/name@example.com` is sent as `/profile/:id`). `link()` and the itch.io link refuse a redirect, so a Steam ticket or an itch.io key goes only to your endpoint.

## 0.25.0

### Minor Changes

- c0e35b7: The platform values `android` and `ios` and the storefront value `play` are removed from `context.app`, because the ingestion API no longer accepts them. Manalens is for PC, console, and web games. The device and the operating system of a phone visitor to your website are still recorded.

## 0.24.0

### Minor Changes

- 96f8084: `getCrossDomainUrl()` now puts a new random link code in `mn_aid`, not the anonymous ID, and sends one `alias` event with `link_id`. Only the first browser that opens a link joins the player, so a shared link no longer joins other players. Calls in the same 60 seconds share one code. The website SDK reads both forms.

## 0.23.1

### Patch Changes

- de28a6e: The page path hides each token after a word such as `reset` or `verify`, not only the next segment (`/reset/MQ/:id`, `/email/verify/1/:id`). In an installed app, a consent withdrawn in one window also deletes the user ID that another window keeps.

## 0.23.0

### Minor Changes

- 77cdc17: `store_click` has a `widget_id` property when the clicked link is a Manalens store button widget (`data-manalens-widget`).
- 78196a7: Privacy and reliability fixes:
  
  - `setConsent(false)` now reaches other open tabs, and your other subdomains when `crossSubdomainCookies` is on. The saved consent becomes `0`.
  - A UTM or `ref` value that holds an email address, a SteamID, or a secret key is not sent.
  - In the page path, a token directly after a word such as `reset` or `verify` becomes `:id`.
  - An event with a circular object or a BigInt is dropped alone. Before, it stopped every later send.
  - A queued event is a copy. A later change of the object that you passed does not change the event.
  - A very long URL value does not block the page.
  - An opt-out from another subdomain deletes the stored events of this one. An opt-out during the start does not bring stored events back.
  - Captured errors hide a password in JSON text inside a JSON string.
  - The snippet ignores a page element with the name `currentScript`.

## 0.22.0

### Minor Changes

- e5b6bfa: The SDK links the itch.io account of the player once per launch (P-2856). It reads the key that the itch.io app gives the game: `window.Itch.env.ITCHIO_API_KEY` in an HTML5 game, or `process.env.ITCHIO_API_KEY` in an Electron or NW.js game. The link goes out only after consent and after the collector accepts the first event batch, so Manalens counts the itch.io revenue of the buyer. The SDK never stores or logs the key. The new `itchLink` option (default `true`, snippet `data-itch-link="false"`) turns it off. The new `linkItch(key?)` method links with a key that you pass.

## 0.21.0

### Minor Changes

- 78e1b68: The referrer is the full URL of the page that linked to the site, with its query and fragment. The SDK cleans them like the page URL: it removes values that look secret, campaign parameters, and `tracking.excludeQueryParams`. Each identifier segment of the path still becomes `:id`.

## 0.20.0

### Minor Changes

- d39da92: The referrer keeps the path of the page that linked to the site, for example `https://www.reddit.com/r/IndieDev/comments/:id/my_game`. The SDK removes the query, the fragment, and the trailing slash. Each identifier segment of the path becomes `:id`. The browser sends only the origin when the linking page sets a strict `Referrer-Policy`, and that policy is the default.

## 0.19.0

### Minor Changes

- 3cbda30: Consent, store links, outbound clicks and game updates (P-2980, P-2978). In consent mode, `setConsent(true)` now saves the consent for one year in `mn_<hash>_consent`, a key of this project only (localStorage, and an apex-domain cookie only with `crossSubdomainCookies`, the same rule as the visitor ID cookie), so later page loads start with consent; `setConsent(false)` deletes it. With Global Privacy Control on, a saved consent is not used, but a `setConsent(true)` call on the page still grants. `optOut()` now also does what `setConsent(false)` does, and `optIn()` what `setConsent(true)` does: in consent mode, `optIn()` grants and saves the consent. `store_click` now also counts itch.io (`<user>.itch.io/<game>`, `store: 'itch'`), Epic (`store.epicgames.com/p/<slug>`, `store: 'epic'`) and GOG (`www.gog.com/game/<slug>`, `store: 'gog'`) links. New automatic `outbound_click` event (`url`, `domain`, `text`) for clicks on links to another site, on by default; turn it off with `outboundClicks: false` or `data-outbound-clicks="false"`. Game mode sends `game_updated` with `previous_version` and `previous_build` after `game_open` when the app version or build changed since the last start.

## 0.18.0

### Minor Changes

- c5603c9: Detect automated browsers (navigator.webdriver from Selenium, Puppeteer or Playwright, PhantomJS, Nightmare, Cypress) and send their events with `context.automation: 'detected'`, so the ingestion API drops them as bots. The new `allowAutomation` option (`data-allow-automation="true"` on the snippet) sends `'allowed'` instead, which keeps the events of your own end-to-end tests, even with a HeadlessChrome user agent. Needs the matching ingestion API release (manalens P-2976), which accepts the new field.

## 0.17.0

Released 2026-12-03.

### Minor Changes

- 867d6fb: Breaking: the handoff link is now cross-domain tracking. `getHandoffUrl` is renamed `getCrossDomainUrl`. The parameter is `mn_aid=<anonymous id>`, with no timestamp. The website sends an `alias` track event with `previous_id` instead of `identity_handoff`. The browser keeps its own anonymous ID. The game SDKs use the same names: `get_cross_domain_url()` in Godot, `GetCrossDomainUrl()` in Unity and Unreal.
- b04c657: Breaking: new storage names (P-3025). The identity cookies have fixed names without a hash of the publishable key: `mn_anonymous_id`, `mn_session_id`, `mn_user_id` and `mn_opt_out` (also their localStorage, memory and sessionStorage fallbacks). A new publishable key now keeps the visitor, the session and the opt-out, and every Manalens project on a domain shares these cookies. The local state of a project keeps the key hash: `mn_<hash>_queue` (also the IndexedDB name), `mn_<hash>_first_open` and `mn_<hash>_game_state`. The domain probe cookie is `__mn_domain_probe`. The old `mana_<hash>_` names are not read or moved.
- d03c4eb: New `serverCookie` option (snippet: `data-server-cookie="true"`, P-3026). Your server sets `mn_anonymous_id` in a `Set-Cookie` header (for example with `ensureAnonymousId()` of `@manalens/node`), and the SDK only reads it, so Safari does not cap it at 7 days. Without the cookie, the SDK creates and stores the ID as before. `reset()`, `optOut()` and `setConsent(false)` still delete it.
- 1515501: Detailed device data (P-3031). Every event sends `context.screen.viewport_width` and `viewport_height`. Chromium sends `context.system.os_version`, `cpu_arch` and, on Android, `device_model` from the UA client hints (the first events of a page can lack them). Game mode also sends `cpu_cores`, `memory_mb`, `gpu` (the WebGL renderer) and `graphics_api`. Needs a collector that accepts them.

## 0.16.0

### Minor Changes

- 2615c6a: `link()` now posts to the `endpoint` by default (`https://events.manalens.dev/v0/link`), not to `https://api.manalens.dev` (Manalens P-2979). The ingest host passes the link to the API and returns its answer, so a page needs only `events.manalens.dev` in its Content Security Policy. Set `apiEndpoint` (snippet: `data-api-endpoint`) to keep the old host. With a reverse proxy as the `endpoint`, set `apiEndpoint: 'https://events.manalens.dev'`, so the link limit per IP address counts players, not your proxy. Needs the Manalens gateway that forwards `POST /v0/link`.

## 0.15.0

### Minor Changes

- 3de0e61: Breaking: `createAnalytics()` is replaced by `init()`. `init()` returns the same instance when it is called again (React strict mode, hot reload), until `destroy()` or `shutdown()`. The `endpoint` option and the snippet's `data-endpoint` are now optional and default to `https://events.manalens.dev` (exported as `DEFAULT_ENDPOINT`). Set them only for a proxy or a local collector. To migrate, replace `createAnalytics({ publishableKey, endpoint })` with `init({ publishableKey })`. The README has new "Verify the integration" and "Content Security Policy" sections.

## 0.14.0

### Minor Changes

- e301115: Device details: every event sends `context.screen` (screen width and height, pixel density) and `context.timezone` (the IANA name). Needs a collector that accepts them (Manalens P-2893).

## 0.13.0

### Minor Changes

- 2865ddb: Breaking: the `storeAppId` option is replaced by `app.store_app_id` (P-2905). The Steam App ID of the build is now a normal optional field of the `app` object, like `build` or `storefront`: `app: { platform: 'web', storefront: 'steam', store_app_id: '4001' }`. It is sent in website mode too. A whole number such as `480` becomes `"480"`. A bad value (not 1 to 10 digits) is dropped with one console warning; the other `app` fields and the events are kept, as the collector does. The snippet attribute `data-store-app-id` is replaced by `data-app-store-app-id`. The `storeAppId` option, its game-mode warning, and the refusal of an `app` object with `store_app_id` are removed.

## 0.12.0

### Minor Changes

- c157555: New `storeAppId` option (snippet: `data-store-app-id`, P-2905): in game mode, every event carries the Steam App ID of the build as `context.app.store_app_id`. Set the demo's own App ID in the demo build and the base game's App ID in the full game, so Manalens can count the demo players who later open the full game. 1 to 10 digits; any other value is dropped with a warning.

### Patch Changes

- c157555: A keepalive send that fails after `pagehide` is no longer sent again from memory (P-2909). The page is going away, so the fetch promise rejects although the browser keeps the request, and the collector most often has it. Before, the hidden-page send or a restore from the back/forward cache sent the same events again with the same message_ids. With `persistQueue`, the stored copy stays, and the next load sends it if the collector never accepted it.

## 0.11.0

### Minor Changes

- 5aa3347: `store_click`: the SDK sends this event when a visitor clicks a link to a Steam store page (`store.steampowered.com/app/<id>`, `s.team/a/<id>`, `steam://store/<id>`), with `store` (`steam`), `app_id`, and `url` (only UTM parameters kept, at most 512 characters). When the click leaves the page, the keepalive send on `pagehide` delivers it. On by default; `storeClicks: false` or `data-store-clicks="false"` turns it off.

## 0.10.0

### Minor Changes

- fa22c65: `getHandoffUrl(url)`: a link to your website that keeps this player (`mana_handoff=<anonymous ID>.<unix seconds>`), for a browser game on another domain such as the itch.io frame. The handoff parameter is now `mana_handoff` (was `mana_hid`), the same in the Godot, Unity and Unreal SDKs.

## 0.9.0

### Minor Changes

- 13b7e0a: `app.device`: send `steam_deck` on a Steam Deck (also `data-app-device`). Reports show it as Device `steam_deck`; `app.platform` stays the OS.

## 0.8.0

### Minor Changes

- da7fc8a: Page URLs keep the query string and the fragment, without the parameters that can hold a secret: built-in names (token, code, state, key, secret, password, session_id, owns and more), `tracking.excludeQueryParams`, and values that look secret (Stripe secret prefixes, JWTs and signed tokens, emails, SteamIDs, long random strings). The kept fragment is also sent as `page.hash`. Campaign parameters stay campaign fields.

## 0.7.0

### Minor Changes

- dd3e5e4: Installed-app pages: Electron `app://` and `file://`, Tauri, Capacitor and other custom schemes. When the page is not `http` or `https` and the `app` option is valid, the SDK sends app events: `channel: 'app'`, `context.app`, no `context.page`, referrer or campaign fields, and `sent_at` in each request for clock correction. There are no page views there: `autoPageviews` does nothing and `page()` sends nothing (one `console.warn`). Game mode works the same. No cookies are used on such a page: the anonymous ID and the session are in `localStorage`, the user ID in `sessionStorage`. Without a valid `app` option on such a page, the SDK writes one `console.warn` and sends web events as before. `http` and `https` pages do not change.

## 0.6.0

### Minor Changes

- e14fe67: Game mode: `game_crash` at the next load when a focused tab of the game closed without `pagehide` (for example out of memory), with `previous_session_id`, `previous_build` and `previous_app_version`. A normal close, reload or navigation is never a crash. Errors carry `breadcrumbs`: the names of the last 20 `track` events, cut to 1024 characters, as in the game SDKs. `reset()`, `setConsent(false)` and `optOut()` clear them.
- e14fe67: Game mode: hang detection. A main thread blocked for at least `hangThresholdMs` (default 5000, `0` turns it off) sends an `error` with `error_type` `game_hang` and `hang_duration_s` (seconds, one decimal) when it runs again (long-animation-frame or longtask entries where the browser has them, else a timer). Never while the page is hidden or just visible again. A `game_crash` after a hang has the hang's `message_id` in `hang_message_id`.

## 0.5.1

### Patch Changes

- eeb0a4d: The SDK works on plain http:// pages. `crypto.randomUUID` exists only in secure contexts (HTTPS and localhost), so the anonymous ID, session ID, and event `message_id` now fall back to a v4 UUID from `crypto.getRandomValues` when it is missing. Before, `new Analytics()` threw on such pages and no event was sent.

## 0.5.0

### Minor Changes

- a361197: New `shutdown(timeoutMs = 2000)` for browser and Electron games. In game mode it ends the open session with `session_end` (`duration_s`), then sends the queue with normal requests for at most `timeoutMs`, and stops the instance, like the Node SDK's `shutdown()`. Events not sent in time stay in the stored queue with `persistQueue`. Call `await analytics.shutdown()` before an Electron game quits.
  
  The send on `pagehide` and on a hidden page no longer goes over the browser's 64 KiB keepalive limit. Its keepalive request bodies in flight together are at most 60000 bytes (UTF-8). The events that do not fit stay queued (and stored with `persistQueue`) for the next send. One event over the limit is sent alone without keepalive.

### Patch Changes

- e74e0b1: A 413 (batch too large) no longer drops the batch. The SDK keeps every event, halves the batch, and sends again at once, without a backoff wait and without counting a retry. A 413 for a single event drops that event. After an accepted batch, the full batch size applies again.

## 0.4.0

### Minor Changes

- 3954739: Breaking: captured window errors and unhandled rejections now send `source: "auto"` (was `"web_window"`); `trackError()` still sends `source: "manual"`.

## 0.3.0

### Minor Changes

- c30dcc4: Add optional game mode (`game: true`: `game_open`, `session_start` / `session_end`, and captured window errors), a `trackError()` method for handled errors, and an optional persistent queue (`persistQueue`, IndexedDB with a localStorage fallback) for browser and Electron games.

## 0.2.0

### Minor Changes

- 036a52f: New `traits()` call (P-2814): set traits on a player with or without a user ID. The web SDK and Node app mode drop the protected traits (`email`, `itch_user_id`, `stripe_customer_id`, `paddle_customer_id`) with one warning; Node server mode sends them. New `link({ provider: 'steam', ticket })` call (P-2815): verify the Steam account of a player with a ticket from `GetAuthTicketForWebApi("manalens")`. It posts once to `/v0/link` on the API host, and tries once more only after a 429 with `Retry-After`.

## 0.1.1

### Patch Changes

- 3660d1f: Console values (P-2776) in the app context: `platform` accepts `ps5`, `xbox_series`, `xbox_one`, `switch`, and `switch2`; `storefront` accepts `psn`, `xbox`, and `nintendo`.
