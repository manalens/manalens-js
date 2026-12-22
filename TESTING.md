# SDK tests

`pnpm typecheck`, `pnpm build`, and `pnpm test` at the root run every
package. GitHub Actions (`.github/workflows/tests.yml`) runs all three on pull
requests and main. `pnpm test` also runs `scripts/sync-versions.mjs --check`
and `scripts/zero-dependencies.test.mjs` (no runtime dependencies and no
install scripts in either package). `.github/workflows/security.yml` runs
`pnpm audit` and zizmor.

On 2026-12-22 (local run): `pnpm install --frozen-lockfile`, `pnpm typecheck`,
and `pnpm build` passed, and `pnpm test` passed 4 repository script tests, 217
web tests, and 66 Node SDK tests. On 2026-11-26: `npm publish --dry-run` passed for both packed tarballs,
and the packed `@manalens/node` loads with `require` and `import`.

## @manalens/web (packages/web)

`pnpm test` runs `pnpm test:example`. The examples build the actual ESM and browser bundles. Tests cover page/custom
events, the script snippet (including `data-cross-subdomain`), the first-party
`anonymous_id` cookie with localStorage and memory fallbacks, cookie migration
to the apex domain, the storage names (P-3025: the identity cookies `mn_anonymous_id`, `mn_session_id`, `mn_user_id` and `mn_opt_out` without a key hash, shared by two projects and kept after a key rotation; the probe cookie `__mn_domain_probe`; per-project local state `mn_<hash>_first_open`, `mn_<hash>_game_state` and `mn_<hash>_queue`, also the IndexedDB name), publishable-key checks (only `mana_pk_` keys pass), `serverCookie` and `data-server-cookie` (P-3026: a server-set `mn_anonymous_id` is read and never written, refreshed or moved; without it the SDK sets the ID itself and logs once at debug; `reset()`, `optOut()` and `setConsent(false)` delete it), the 30-minute `session_id` and its 24-hour maximum age (also a stored session of a pre-release SDK build, which is not continued), `getSessionId()`, the reason codes of a refused batch, a 413 that halves the batch (sent again at once without backoff or a counted retry, one event dropped, full size after a success, no second send from the pagehide keepalive send), identify
events with persisted `user_id`, cross-domain tracking (`getCrossDomainUrl()` sets `mn_aid`; on load `mn_aid` leaves the address bar, an invalid value is ignored, and one `alias` event with `previous_id` waits for consent, is dropped by `reset()`, `optOut()`, `setConsent(false)` and an excluded timezone, and is not sent for the browser's own ID), `reset()`, `optOut()` / `optIn()`, the
optional consent mode (`requireConsent`, `setConsent`, `data-require-consent`),
failed in-flight batches after `reset()`, `setConsent(false)` (also then `true`), `optOut()` (also then `optIn()`), deletion and
opt-out persistence before consent, sanitized
URLs/referrers, route changes, retry identity, disabled tracking (no storage
access) and validation, the `app` option and `data-app-*` attributes (valid,
invalid and dropped with a warning), `app.store_app_id` and `data-app-store-app-id` (P-2905: `context.app.store_app_id`; a whole number becomes a string; a bad value is dropped with one warning, and the events and the other app fields are kept), publishable key prefix checks, pagehide keepalive flush, a keepalive send that rejects after `pagehide` (P-2909: not sent again from memory; sent again after `pageshow` and for a normal request), the keepalive size
limit (30 events of about 4 KB on `pagehide`: each body and all keepalive
bodies in flight together at most 60000 bytes, measured as the UTF-8 bytes of
the exact body; the rest stay queued and stored and go with the next normal
send; a hidden page and `pagehide` share the budget; one event over the limit
goes alone without keepalive), `shutdown()` (game mode: `session_end` with
`duration_s`, sent with normal requests, then the instance is stopped; it
resolves within `timeoutMs` when the network hangs and the unsent events stay
stored; without game mode it only sends the queue; the snippet instance has
it), lifecycle cleanup, and store clicks (P-2903: `store_click` with `store`, `app_id`, and `url` for Steam store, age check, `s.team`, and `steam://store` links, sent with keepalive on `pagehide` (not from the click handler, so one request) and with the campaign of the visit; only UTM parameters kept in `url`, long or secret-looking values left out, at most 512 characters; middle click counts, a right click, other links, and a double click within 1 s do not; none with `storeClicks: false`, on an excluded path, after `optOut()` or `destroy()`; an error never reaches the site).
Saved consent and outbound clicks (P-2980, P-2978): `setConsent(true)` in consent mode saves `mn_<hash>_consent` and the next load starts with consent; the consent of another project (and the old name `mn_consent`) is not consent; without `crossSubdomainCookies` only localStorage counts, and a consent cookie on the parent domain is ignored; `setConsent(false)` and `optOut()` replace a saved consent with `0`, and save nothing without an earlier consent; an open tab and another subdomain with its own localStorage follow the withdrawal, and a new consent replaces it; nothing is saved without `requireConsent` or while opted out; Global Privacy Control ignores a saved consent but not a `setConsent(true)` call; `optOut()` sends nothing, also without an ID, and `optIn()` grants and saves consent. `store_click` for itch.io (`<user>/<game>`), Epic and GOG slugs. `outbound_click` with `url`, `domain` and `text` for left, middle and keyboard clicks; none for the same site (subdomains, `co.uk`), shared hosts such as `github.io` as separate sites, store links, `mn_aid` links, other schemes, a right click, a double click, `outboundClicks: false`, `data-outbound-clicks="false"`, `optOut()` and an excluded path. `game_updated` with `previous_version` and `previous_build` after `game_open` when the stored version or build changed (none on the first start), waiting for consent, and the stored version deleted by `setConsent(false)` and `optOut()`.
Game mode (`game: true`, P-2800): `session_start` and `game_open` on each start, the stored first open (and the key of the old setup snippet), `session_end` on `pagehide`, `reset()` and after 30 minutes idle, the flush timer that keeps a visible and focused session alive, consent mode, captured window errors and unhandled rejections without personal data, `trackError()`, the fingerprint of the game SDKs (checked against two Unity fixture fingerprints), the error limits and `errors_dropped`, the property limits, a 1 MB message and stack (cut to 4096 characters before any regular expression runs), `data-game`, game mode off without a valid `app`, `game_crash` at the next load (P-2835: a focused tab that closed without `pagehide`, in the old session with `previous_session_id`, `previous_build` and `previous_app_version`; none after `pagehide`, `shutdown()`, `destroy()`, or for a hidden or unfocused tab; a second look after 20 s for an entry that can be an open tab, skipped after `reset()`; dropped for another anonymous ID, sent with the saved user ID; one entry per tab; nothing saved before consent or in website mode; deleted by `setConsent(false)` and `optOut()`), and the breadcrumbs of errors (the last 20 `track` names without errors and page views, cut to the last 1024 characters, cleared by `reset()` and `setConsent(false)`, none from before consent), and hang detection (P-2833: `game_hang` with `hang_duration_s` from the 500 ms timer fallback with a mocked clock; none under the limit, while hidden, just after the page is visible again, or for a sleep of the computer; `hangThresholdMs` and `data-hang-threshold-ms`, 0 turns it off; none in website mode; `hang_message_id` on the next `game_crash`; with a `long-animation-frame` observer stand-in: the place and the stack from the longest script, without query). Persistent queue (`persistQueue`, G-2526): replay on the next load in order with the same `message_id` (localStorage and a small IndexedDB stand-in), removal only after the collector accepts, the 1000-event and 7-day caps, and consent and `optOut()` (nothing written, stored events deleted).
Reliability and privacy (P-3154): an event that JSON cannot hold (a circular object, a BigInt) is dropped alone, and a queued event is a copy; `optOut()` during the read of the stored queue takes no event back; an opt-out from another instance or subdomain deletes the local state and the stored events; UTM and `ref` values with an email, a SteamID or a secret key are left out, and long campaign names, 17-digit ad IDs and click IDs stay; each token after `reset`, `verify` and similar words in the page path becomes `:id`; a withdrawal in another window of an installed app forgets the user ID of this window; URLs with 200,000 characters or 100,000 slashes take less than 2 s; an element named `currentScript` does not start the snippet; a password in JSON text inside a JSON string is redacted.
Device details (P-2893, P-3031): `context.screen` with the viewport read at each event (a 0, NaN or over-100000 viewport is left out) and `context.timezone` on web and app events; Chromium client hints (`os_version` for Windows 10 and 11, macOS and Android, none for Windows 0.x, Linux and Chrome OS or a bad version; `cpu_arch`; the cleaned Android `device_model`), asked once, missing from the first page view, and failure-safe (a rejection, a throw, a missing function or getter); game mode only: `cpu_cores`, `memory_mb`, the cleaned WebGL renderer as `gpu` (one throwaway `webgl2` context, released with `WEBGL_lose_context`; `webgl` fallback; masked, empty and missing renderers; no WebGL) and `graphics_api`, on web and app pages; no WebGL context and no game values on a website; no empty `system` object.
Installed-app pages (`app://` and `file://` with the `app` option): app events with `channel: 'app'`, `context.app` and no `context.page`, referrer or campaign fields (no file path or query sent); `sent_at` in every request body (normal, keepalive on `pagehide`, and `shutdown()`); no page views (`autoPageviews` on, `page()`, back and forward, `manalens:navigate`; history not wrapped; one `console.warn` from `page()`); no cookie read or written, the anonymous ID and session in localStorage and kept on the next load, the user ID in sessionStorage and removed by `reset()`; game mode (`session_start`, `game_open` and the stored first open, captured and manual errors with breadcrumbs, `session_end` from `shutdown()`, `game_crash` at the next load, `game_hang`), all as app events. Without a valid `app` option on such a page: one `console.warn` and web events as before. `http` and `https` pages after an app page: channel `web`, `context.page`, page views, cookies, and no `sent_at`.

```sh
pnpm --filter @manalens/web typecheck
pnpm --filter @manalens/web test:example
```

`examples/keepalive-browser.mjs` is a real-browser check of P-2909 with
Playwright (not installed here; it is not part of `pnpm test`). It runs a mock
collector on :4789, starts a keepalive send, and leaves the page while the
request waits. Run it after `pnpm build` with
`PLAYWRIGHT_MODULE=<path to playwright/index.mjs> node examples/keepalive-browser.mjs chromium firefox webkit`.
On 2026-11-29 in Chromium: 2 POSTs with the event before the fix, 1 after.
Firefox and WebKit were not installed.

The examples simulate browser APIs (including a `document.cookie` jar with
domain scoping and public-suffix rejection) and use a local HTTP collector
where needed.
They do not establish real browser hydration or hosted collector behavior. The
analytics monorepo's `docs/TESTING.md` describes the separate collector → SQS →
worker → Tinybird Local integration suite and current verification limits.

## @manalens/node (packages/node)

`pnpm test` builds the package and runs `test/*.test.mjs` (node:test) against
`dist/esm`, the published code. A mocked `fetch` stands in for the collector;
there is no network. Tests cover key and mode checks (secret key in server
mode, publishable key in app mode, API keys refused), the event envelope of
both channels, app context, app sessions (30 minutes idle, 24 hours maximum),
batch limits (100 server, 50 app), `flushAt` and `flushInterval`, retries with
the same `message_id` (5xx, 408, 429, network errors), backoff, jitter and
`Retry-After`, a 413 that halves the batch (sent again at once, not counted as
a retry; one event is dropped), a `NaN` option that uses its default, a queued event that is a copy, refused events of an accepted batch, validation (events dropped,
never thrown), `shutdown()`, the web SDK cookie names (`SDK_COOKIES`, `sdkCookieName()`, and the contract's `web_cookies`), and the server-set anonymous ID cookie (P-3026: `anonymousIdCookie()` keeps a valid UUID v1 to v8 and sets it again with `Path=/`, `Max-Age`, `SameSite=Lax`, `Secure` and `Domain`, never `HttpOnly`; new IDs for a missing or invalid value; nothing after `mn_opt_out=true`; with `requireConsent`, nothing without the project's saved consent `mn_<hash>_consent=1` (`consentCookieName()`: FNV-1a of the publishable key, as the web SDK's storage keys), with another project's consent, or with Global Privacy Control (`Sec-GPC: 1` in `ensureAnonymousId()`), and a TypeError without `publishableKey`; bad `domain` and `maxAgeSeconds` throw; `ensureAnonymousId()` keeps other `Set-Cookie` headers, replaces its own, infers `Secure` from the request, skips a response whose headers are sent, and works with a real `node:http` server; `@manalens/node/cookies` loads in ESM and CJS without `node:` imports). App mode device details: `context.system` read once at construction (a test hook gives the SPEC fixture values; one test reads the real machine), the OS version rules (Windows first three numbers, Linux without the suffix, macOS ProductVersion, others none), the CPU text rules, `cpu_arch`, `cpu_cores` and `memory_mb` ranges, the `screen` option (rounded, a bad value dropped with one warning), `utc_offset` per event (a daylight saving time change with a mocked clock), `app.store_app_id` (a whole number becomes a string; a bad value dropped with one warning, the event kept) and `app.engine_version`, and the strict `screen` and `system` keys of the validator. `context.library_name` is `Manalens Node SDK`.

The contract tests read `packages/node/test/fixtures/collector-contract.json`:
the SDK must send the request bodies in it, and its app enums, key format, and
property limits must agree. The Manalens collector repository keeps the same
file (`tests/fixtures/node-sdk-contract.json`) and checks it against the
collector schemas and key rules. Change both copies together. The end-to-end
test against a local collector and Tinybird Local stays in that repository
(`pnpm test:node-sdk:local`).

## Release tooling

`packages/web/scripts/generate-sri.sh` was checked locally on 2026-11-08 against `npm pack`
output: its SHA-384 matches a direct `openssl` hash of
`dist/snippet.global.js` from the tarball, and repeated packs give the same
hash. It exits non-zero for an empty tarball, a missing or empty bundle, a
version mismatch, an invalid version, an unpublished version, and when npm or
the CDN never serve matching bytes. The registry and CDN success path was
checked against the published `@formo/analytics@1.42.1` (via the
`SRI_PACKAGE` / `SRI_FILE` test overrides). `npm publish --dry-run` on the
packed tarball succeeds. The workflow YAML parses; actionlint was not run
locally.
