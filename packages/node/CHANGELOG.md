# @manalens/node

## 0.8.0

### Minor Changes

- c0e35b7: The platform values `android` and `ios` and the storefront value `play` are removed from `context.app`, because the ingestion API no longer accepts them. Manalens is for PC, console, and web games. The device and the operating system of a phone visitor to your website are still recorded.

## 0.7.1

### Patch Changes

- 78196a7: A `NaN` option, such as `retryCount`, uses its default. Before, a `NaN` `retryCount` retried without end. A queued event is a copy, so a later change of the object that you passed does not change the event.

## 0.7.0

### Minor Changes

- b7bffc4: Know the web SDK's saved consent cookie. New export `consentCookieName(publishableKey)` gives the per-project name `mn_<hash>_consent` (also in `@manalens/node/cookies`). `ensureAnonymousId()` and `anonymousIdCookie()` take `requireConsent` and `publishableKey`: for a site in consent mode, the anonymous ID cookie is then made or refreshed only with the project's saved consent, and not with Global Privacy Control on (`Sec-GPC: 1`).

## 0.6.0

### Minor Changes

- 4d9ab06: App mode sends device details, like the other Manalens SDKs. The SDK reads `context.system` once when you make the client: `os_version`, `cpu`, `cpu_arch`, `cpu_cores` and `memory_mb`. Each app event has `context.utc_offset`, the clock's offset from UTC in minutes. The new `screen` option sends `context.screen` (in Electron, from `screen.getPrimaryDisplay()`). The `app` option accepts `store_app_id` (the Steam App ID) and `engine_version`. A bad `store_app_id` is dropped with one warning, and the event is kept. Breaking: `context.library_name` is `Manalens Node SDK` in both modes, not `@manalens/node`.

## 0.5.0

Released 2026-12-03.

### Minor Changes

- b04c657: Breaking: `sdkCookieName(name)` takes only the cookie name (`anonymous_id`, `session_id`, `user_id`, `opt_out`) and returns the fixed web SDK name, for example `mn_anonymous_id` (P-3025). The names no longer depend on the publishable key. The two-argument form of 0.4 throws a `TypeError`. New `SDK_COOKIES` constant with the four names.
- d03c4eb: New `ensureAnonymousId(req, res, options?)` for Node.js and Express, and `anonymousIdCookie({ cookieHeader, secure, domain, maxAgeSeconds })` for any framework (P-3026): the site's server sets the web SDK's `mn_anonymous_id` cookie, which Safari does not cap at 7 days. A valid ID is kept and set again so the one-year expiry rolls; nothing is set after an opt-out. `@manalens/node/cookies` has these helpers without Node.js imports, for edge runtimes.

## 0.4.0

### Minor Changes

- 1237179: `sdkCookieName(publishableKey, name)`: the name of a web SDK cookie (`mana_<FNV-1a hash>_anonymous-id`), so a server can read the browser's anonymous ID without copying the hash.

## 0.3.0

### Minor Changes

- 13b7e0a: `app.device`: app mode sends `steam_deck` when the environment variable `SteamDeck` is `1` (Steam sets it on a Steam Deck). Server mode accepts `context.device` `steam_deck`.

## 0.2.1

### Patch Changes

- e74e0b1: A 413 (batch too large) no longer drops the batch. The SDK keeps every event, halves the batch, and sends again at once, without a backoff wait and without counting a retry. A 413 for a single event drops that event. After an accepted batch, the full batch size applies again.

## 0.2.0

### Minor Changes

- 036a52f: New `traits()` call (P-2814): set traits on a player with or without a user ID. The web SDK and Node app mode drop the protected traits (`email`, `itch_user_id`, `stripe_customer_id`, `paddle_customer_id`) with one warning; Node server mode sends them. New `link({ provider: 'steam', ticket })` call (P-2815): verify the Steam account of a player with a ticket from `GetAuthTicketForWebApi("manalens")`. It posts once to `/v0/link` on the API host, and tries once more only after a 429 with `Retry-After`.

## 0.1.1

### Patch Changes

- 3660d1f: Console values (P-2776) in the app context: `platform` accepts `ps5`, `xbox_series`, `xbox_one`, `switch`, and `switch2`; `storefront` accepts `psn`, `xbox`, and `nintendo`.
