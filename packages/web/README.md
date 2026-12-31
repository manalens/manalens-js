# Manalens Web SDK

## What is the Manalens Web SDK?

The Manalens Web SDK is an
[open source](https://github.com/manalens/manalens-js) JavaScript
library for first-party web analytics and attribution. Use it to track page
views, custom events and identified users in your website or web app, and to
capture UTM parameters, referrers and ad click IDs (Google, Meta, Microsoft,
TikTok, X, LinkedIn, Reddit, Snapchat) for marketing attribution.

It keeps the generic Formo event envelope and uses the same identity model as
the Formo Web SDK: it stores a persistent first-party anonymous ID in the
browser (see [Browser storage](#browser-storage)).

## Installation

There are two ways to install the SDK:
- [HTML snippet](#html-snippet-cdn) is recommended for static websites
- [npm](#npm) for React, Next.js and other bundled apps

### HTML snippet (CDN)

Add this tag to the `<head>` of every page. Pin the exact version and keep the
`integrity` attribute, so the browser refuses a changed file.

```html
<script
  src="https://cdn.manalens.dev/web@0.1.0"
  integrity="sha384-REPLACE_WITH_THE_HASH_FROM_THE_RELEASE_NOTES"
  crossorigin="anonymous"
  data-publishable-key="YOUR_PUBLISHABLE_KEY"
  defer
></script>
```

Get the `integrity` value in one of two ways:
- Copy the complete tag from the GitHub release notes for that version. The
  release workflow writes it after it checks that cdn.manalens.dev serves the
  published bytes.
- Run `bash packages/web/scripts/generate-sri.sh --version 0.1.0 --check-registry --check-cdn`
  from a clone of this repository.
  It downloads the published npm tarball, hashes `dist/snippet.global.js` from
  it, and checks that npm and cdn.manalens.dev serve the same bytes.

Change the version in the URL and the hash together. See
[Snippet attributes](#snippet-attributes) for options. The instance is
available as `window.manalens`.

### npm

```sh
npm install @manalens/web
```

```ts
import { init } from '@manalens/web';

const analytics = init({ publishableKey: 'YOUR_PUBLISHABLE_KEY' });
```

Call `init()` once, in the browser entry point. A later call returns the same
instance and ignores its options, so code that runs twice (React strict mode,
hot reload) does not start a second queue. After `destroy()` or `shutdown()`,
the next `init()` starts a new instance. To run more than one instance on a
page, use `new Analytics(options)`.

### Verify the integration

Turn on logging while you check the setup: `logger: { enabled: true }` with
npm, or `data-debug="true"` on the snippet.

1. Console: look for the start message and a `page` event on load, then your
   `track()` calls.
2. Network tab: look for `POST https://events.manalens.dev/v0/events`
   (or your proxy) with status 2xx. The SDK sends every 15 seconds, after 30
   events, and when the page is hidden.

Turn logging off before you ship.

### Content Security Policy

If your site sends a `Content-Security-Policy` header, allow the collector so
the SDK can send events:

```http
Content-Security-Policy: connect-src 'self' https://events.manalens.dev
```

| Directive | Source | When |
| --- | --- | --- |
| `connect-src` | `https://events.manalens.dev` | Always (events, and `link()`: see [Verify Steam ownership](#verify-steam-ownership)) |
| `script-src` | `https://cdn.manalens.dev` | Only for the [HTML snippet](#html-snippet-cdn) |

With a reverse proxy (the `endpoint` option), allow that origin instead;
`'self'` covers a same-origin path such as `/mana`. cdn.manalens.dev serves
only this SDK, so allowing it does not allow other scripts. The SDK needs no
`'unsafe-inline'` and no `'unsafe-eval'`: it runs no inline code, uses no
`eval()`, and adds no styles. The snippet is set up with `data-*` attributes,
so a nonce is needed only for your own inline scripts that call
`window.manalens`. Add these sources to the directives you already have: a
`connect-src` directive replaces `default-src` for requests.

## Browser storage

On first load the SDK creates a random UUID `anonymous_id` and stores it in a
first-party cookie (`mn_anonymous_id`, one year, `SameSite=Lax`, `Secure` on
HTTPS). If the browser rejects the cookie, the ID goes to `localStorage` under
the same key, and then to page memory. When a cookie later works again, the
SDK adopts the stored ID into the cookie and removes the `localStorage` copy.
Every event carries `anonymous_id`.

The identity keys have fixed names. They do not depend on the publishable key,
so a new publishable key keeps the visitor, the session and the opt-out. Every
Manalens project on a domain shares them: two projects on one site see the
same `anonymous_id`, and `reset()`, `optOut()` or `setConsent(false)` in one
of them clears the identity of both. The local state of a project (the stored
queue, the first open, the game session state) has a key with
`<hash>`, the FNV-1a hash of the publishable key as 8 hex characters.

| Key | Where | Lifetime | Purpose |
| --- | --- | --- | --- |
| `mn_anonymous_id` | cookie, else localStorage, else memory | 1 year, refreshed on each event | Persistent browser ID |
| `mn_session_id` | cookie, else localStorage, else memory | 30 minutes of inactivity, and at most 24 hours from the start of the session | `session_id` on each event |
| `mn_user_id` | cookie (browser session); sessionStorage on an installed-app page | Until the browser or app closes, or `reset()` | `user_id` set by `identify()` |
| `mn_opt_out` | cookie and localStorage | 1 year | Set by `optOut()`, removed by `optIn()` |
| `mn_<hash>_consent` | localStorage, and a cookie only with `crossSubdomainCookies` | 1 year | Consent mode only, per project: `1` after `setConsent(true)` (and `optIn()`), `0` after `setConsent(false)` or `optOut()` withdraws a consent. See [Optional consent mode](#optional-consent-mode) |
| `mn_<hash>_first_open` | localStorage, else memory | Until `optOut()` or `setConsent(false)` | Game mode only: the time of the first `game_open` |
| `mn_<hash>_version` | localStorage | Until `optOut()` or `setConsent(false)` | Game mode only: the `app_version` and `build` of the last start, for `game_updated` |
| `mn_<hash>_game_state` | localStorage | While a game session is open; removed on `pagehide`, `shutdown()`, `destroy()`, `reset()`, `optOut()` and `setConsent(false)` | Game mode only: one entry per open tab (session ID, last write time, focus, build, version), for `game_crash` |
| `mn_<hash>_queue` | IndexedDB (a database of that name), else localStorage | Until the collector accepts the events; at most 1000 events and 7 days | `persistQueue` only: unsent events |

The SDK also writes the short-lived cookie `__mn_domain_probe` (10 seconds,
deleted at once) to find the apex domain.

Like Formo, cookies are scoped to the apex domain (`.example.com`) by default
(`crossSubdomainCookies: true`), so `example.com` and `play.example.com` share
one `anonymous_id`. Set `crossSubdomainCookies: false` for host-only cookies. The apex is found by probing which
domain the browser accepts, so public suffixes such as `vercel.app` stay
host-only. With apex scope, these IDs are readable by every subdomain of the
apex domain (and are sent in the `Cookie` header to every subdomain's servers),
so use `crossSubdomainCookies: false` if you host untrusted content on a
subdomain. An existing host-only cookie on the current host (for example from
SDK 0.1 or from `crossSubdomainCookies: false`) migrates to the apex domain.

On an installed-app page (`app://`, `file://`, Tauri, Capacitor) with the
`app` option, the SDK uses no cookies: browsers often refuse them on a custom
scheme. `mn_anonymous_id` and `mn_session_id` go to `localStorage` (else
memory), and `mn_user_id` to `sessionStorage`. See
[Installed-app pages](#installed-app-pages-electron-tauri-capacitor).

By default identity is always on, like Formo. There is no remote
`attribution_enabled` check. To stop collection, pass `disabled: true` (the SDK
then reads and writes no browser storage) or call `optOut()`. Sites that need
consent before analytics storage can use the optional consent mode below.

### Device details

Every event carries device details (P-2893, P-3031). A value the browser does
not give is left out, and an empty object is not sent:

| Key | When | Value |
| --- | --- | --- |
| `context.screen.width`, `.height` | every event | `screen.width`, `screen.height` (CSS pixels) |
| `context.screen.density` | every event | `devicePixelRatio`, two decimals |
| `context.screen.viewport_width`, `.viewport_height` | every event | `innerWidth`, `innerHeight` at the event |
| `context.timezone` | every event | The IANA time zone, for example `Europe/Berlin` |
| `context.system.os_version` | Chromium | From the UA client hints: Windows `10` or `11`, the macOS or Android version |
| `context.system.cpu_arch` | Chromium | `x64`, `x86`, `arm64` or `arm` |
| `context.system.device_model` | Chromium on Android | The device model, for example `Pixel 8` |
| `context.system.cpu_cores` | game mode | `navigator.hardwareConcurrency` |
| `context.system.memory_mb` | game mode | `navigator.deviceMemory` × 1024 (the browser rounds it and caps it at 8 GB or less) |
| `context.system.gpu` | game mode | The WebGL renderer (`UNMASKED_RENDERER_WEBGL`), for example `ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 ...)`; browsers can mask it |
| `context.system.graphics_api` | game mode | `webgl2` or `webgl` |

The SDK asks Chromium for the client hints once at start
(`navigator.userAgentData.getHighEntropyValues`). They arrive a moment later,
so the first events of a page (the first page view, `session_start`) can lack
them. Other browsers send no `system` values outside game mode. In game mode
the SDK reads the CPU, memory and GPU once, at the first event; for the GPU
it makes a throwaway WebGL context and releases it at once. Websites (without
`game`) never make a WebGL context and send no CPU, memory or GPU.

Privacy: these are device facts only, sent so you can see what your players
run and triage crashes. Manalens never uses them for fingerprinting or to recognise a browser
(the anonymous ID does that) and never joins them into an ID. They hold no
serial numbers or hardware or advertising IDs. Manalens shows them as
filters and breakdowns (Resolution, OS version, GPU, memory, ...).

### Server-set anonymous ID cookie

Safari keeps a cookie that JavaScript writes (`document.cookie`) for at most 7
days, so a Safari visitor who comes back after a week gets a new
`anonymous_id`. A cookie that your site's own server sets in a `Set-Cookie`
header keeps its full lifetime. Set it with `@manalens/node`
(`ensureAnonymousId()` or `anonymousIdCookie()`, see its README for Next.js
and Express) and turn on `serverCookie`:

```ts
init({ publishableKey: 'YOUR_PUBLISHABLE_KEY', serverCookie: true });
```

```html
<script src="..." data-publishable-key="YOUR_PUBLISHABLE_KEY" data-server-cookie="true"></script>
```

With `serverCookie: true`, the SDK reads `mn_anonymous_id` and never writes,
refreshes or moves it from JavaScript (a write would make it a capped cookie
again). Your server sets it again on each response, so the one-year expiry
rolls. When the cookie is missing (a static page, or a page your server code
does not run on), the SDK creates and stores the ID itself, as without the
option, and logs it once at `debug`; your server keeps that ID on the next
request. `reset()`, `optOut()` and `setConsent(false)` still delete the
cookie. The session, user ID and opt-out cookies stay with the SDK.

Limits:

- The cookie must come from the server that serves your site. Safari 16.4
  and later also cap a server cookie when the responding server's IP address
  is not the site's, so a separate tracking subdomain on another host does not
  help.
- A static host (no server code) cannot set it, and neither can
  events.manalens.dev (another site).
- Do not set it on a response that a shared cache (a CDN) stores: every
  visitor of that cached page would get the same ID.

## Usage

```ts
import { init } from '@manalens/web';

const analytics = init({
  publishableKey: 'YOUR_PUBLISHABLE_KEY',
  // crossSubdomainCookies: false, // optional: host-only cookies (default true)
});
analytics.track('signup_completed', { plan: 'starter' });
```

### Options

| Option | Default | Notes |
| --- | --- | --- |
| `publishableKey` | required | The project publishable key (`mana_pk_...`). Safe to ship in a page or a game build. Any other value, such as a secret key (`mana_sk_`) or an API key (`mana_api_`), throws an error. Sent in the `x-publishable-key` header. |
| `endpoint` | `https://events.manalens.dev` | Collector base URL. Set it only for a reverse proxy (your own origin, or a path such as `/mana`) or a local collector. The SDK posts to `<endpoint>/v0/events`. Snippet: `data-endpoint` |
| `apiEndpoint` | `endpoint` | Base URL of `link()`. `https://events.manalens.dev` takes `POST /v0/link` too, so a page needs one Manalens host in its CSP. With a reverse proxy, set it to `https://events.manalens.dev`: the link limit per IP address would count every player as your proxy. Snippet: `data-api-endpoint` |
| `itchLink` | `true` | Link the itch.io account of the player once per launch when the itch.io app gives the game a key. See [itch.io](#itchio). `false` sends no automatic link. Snippet: `data-itch-link="false"` |
| `crossSubdomainCookies` | `true` | Apex-domain identity cookies; `false` for host-only |
| `serverCookie` | `false` | Your server sets `mn_anonymous_id`; the SDK only reads it. See [Server-set anonymous ID cookie](#server-set-anonymous-id-cookie). Snippet: `data-server-cookie="true"` |
| `autoPageviews` | `true` | Initial pageview, SPA navigation (`history.pushState` / `replaceState`), back and forward (`popstate`) and `manalens:navigate`; see [Pageviews](#pageviews). Snippet: `data-auto-pageviews="false"` |
| `storeClicks` | `true` | Send `store_click` when a visitor clicks a link to a store page (Steam, itch.io, Epic, GOG); see [Store clicks](#store-clicks). `false` sends none. Snippet: `data-store-clicks="false"` |
| `outboundClicks` | `true` | Send `outbound_click` when a visitor clicks a link to another site; see [Outbound clicks](#outbound-clicks). `false` sends none. Snippet: `data-outbound-clicks="false"` |
| `batchSize` | `30` | Events per request (the collector takes at most 50) |
| `flushIntervalMs` | `15000` | Flush timer; the page hiding or closing sends at once |
| `retryCount` | `3` | Retries after a server error (408, 429, 5xx), 0 to 10. Network errors (offline) and 413 responses are not counted. Other 4xx responses are not retried. |
| `maxQueueSize` | `512000` | Queue limit in bytes (200 to 500 KB). The oldest events are dropped first. |
| `requireConsent` | `false` | Consent mode; see below |
| `allowAutomation` | `false` | Keep events from automated browsers, for your own end-to-end tests only; see [Bots](#bots) |
| `tracking` | `true` | `false` is the same as `disabled: true`. An object sets rules: `{ excludeHosts, excludePaths, excludeTimezones, excludeQueryParams }`; see [Tracking rules](#tracking-rules) |
| `disabled` | `false` | No events and no browser storage |
| `logger` | off | `{ enabled: true, levels?: ['trace', 'debug', 'info', 'warn', 'error'] }`; see [Logging](#logging). Snippet: `data-debug="true"` |
| `ready` | none | `(analytics) => void`, called once at the end of the constructor (also when disabled). Snippet: the `manalens:ready` event |
| `errorHandler` | none | `(error) => void`, called when events are dropped: refused by the collector, or a server error after `retryCount` retries. See [Delivery errors](#delivery-errors) |
| `app` | none | App context for a browser or Electron game; see [Browser and Electron games](#browser-and-electron-games) |
| `game` | `false` | Game mode: `game_open`, `session_start` / `session_end` and captured errors. Needs `app`. See [Game mode](#game-mode). Snippet: `data-game="true"` |
| `persistQueue` | `true` in game mode, else `false` | Keep unsent events in IndexedDB (else localStorage) for the next load. Needs `app`. See [Persistent queue](#persistent-queue). Snippet: `data-persist-queue` |
| `hangThresholdMs` | `5000` | Game mode: a main thread blocked this many milliseconds is a hang (`game_hang`). `0` turns hang detection off; other values are kept between 1000 and 60000. See [Hangs](#hangs). Snippet: `data-hang-threshold-ms` |

**Delivery.** Events wait in memory and are sent in batches. They go to
browser storage only with the `persistQueue` option (a game with `app`; see
[Persistent queue](#persistent-queue)). After a failed send, the timer and full batches wait: 1 s, 2 s, 4 s ...
up to 30 s, with jitter, or longer when a `429` has `Retry-After` (up to 60 s).
A call to `flush()` sends at once. `pagehide`, and `visibilitychange` to
hidden, send with `keepalive`.

**Keepalive size.** Browsers refuse a `keepalive` request when its body, plus
the bodies of the page's other `keepalive` requests still in flight, is over
64 KiB. The send on `pagehide` (and on a hidden page) therefore keeps its
`keepalive` request bodies to at most 60000 bytes (UTF-8 of the exact body)
in flight together, in requests of at most `batchSize` events each. The events
that do not fit stay queued (and stored with `persistQueue`) and go with the
next send, or on the next load. One event whose body alone is over 60000
bytes is sent alone with a normal request, without `keepalive`: it completes
when the page is only hidden, and often also when it closes.

**Batch too large (413).** The collector answers `413` when a batch is too
large. The SDK keeps every event (same order, same `message_id`), halves the
batch, and sends again at once. This is not a failure: there is no backoff
wait, and it does not count toward `retryCount`. Each new `413` halves the
batch again. A `413` for a single event drops that event (`errorHandler` gets
`status` 413 and `dropped` 1). After an accepted batch, the full `batchSize`
applies again. A `413` to the `keepalive` send on `pagehide` does not send
again on that page: the events stay queued (and stored with `persistQueue`),
and the next send uses the smaller batch.

### Delivery errors

`errorHandler` gets a `SendError` (`name`, `message`, `status`, `dropped`,
`reasons`) when events are dropped:

- The collector refused the batch (a 4xx other than 408, 413 and 429, for example
  `401` for a wrong key or `403` for a page off the project domain). A refused
  batch is dropped and is not sent again. `reasons` has the reason codes of
  the collector, and `message` (also in the error log) has its text, for
  example `HTTP 400 INVALID_EVENT, SESSION_ID_REQUIRED: ...`.
- The collector answered `413` (too large) for a batch of one event. A larger
  batch is halved and sent again, not dropped.
- The collector accepted the batch (`202`) but refused some of its events,
  for example an event over a properties limit. The valid events are stored;
  the refused ones are dropped and are not sent again. `status` is `202`,
  `dropped` is the number of refused events, and `reasons` has their codes.
- A server error (408, 429, 5xx) repeated more than `retryCount` times.

Network errors (offline) do not call it: those events wait in memory and go
out when the network is back. An error thrown in the handler is caught.

```ts
init({ publishableKey, errorHandler: error => reportToSentry(error) });
```

### Logging

Logging is off by default. `logger: { enabled: true }` prints every level;
add `levels` to choose. The list is matched exactly, like Formo's SDK:
`levels: ['warn']` prints warnings only, not errors. The snippet attribute
`data-debug="true"` turns on every level.

| Level | What it prints |
| --- | --- |
| `info` | Start (with `autoPageviews` and consent mode), disabled, excluded timezone, opt-out |
| `debug` | Each queued event (type and event name), each sent batch (count), events not sent on an excluded host or path |
| `warn` | A failed send that will be retried (status or network error), a batch halved after a 413, a full queue that dropped an event |
| `error` | Events dropped (refused, or out of retries) |
| `trace` | Nothing at the moment |

Logs never contain property values, traits, user IDs or keys.

### Ready callback

`ready` runs once, at the end of the constructor, with the instance. It runs
also when the SDK is disabled. An error thrown in it is caught and logged.

```ts
init({ publishableKey, ready: analytics => analytics.track('app_loaded') });
```

The snippet makes `window.manalens` and then dispatches
`manalens:ready` on `window` (`event.detail` is the instance). Add
the listener before the snippet runs, or check `window.manalens`
first:

```html
<script>
  function onAnalytics(analytics) { analytics.track('app_loaded'); }
  if (window.manalens) onAnalytics(window.manalens);
  else window.addEventListener('manalens:ready', function (event) { onAnalytics(event.detail); }, { once: true });
</script>
```

### Tracking rules

Send nothing from some hosts, paths or timezones (adapted from Formo's SDK):

```js
init({
  publishableKey,
  tracking: {
    excludeHosts: ['localhost', 'staging.example.com', '*.vercel.app'],
    excludePaths: ['/admin/*', '/internal'],
    excludeTimezones: ['Europe/London'],
    excludeQueryParams: ['ref'],
  },
});
```

`tracking: false` turns the SDK off (the same as `disabled: true`), and
`tracking: true` is the default. For example, `tracking: process.env.NODE_ENV === 'production'`.

- `excludeHosts`: exact hostnames, or `*.` for every subdomain (`*.vercel.app`
  does not match `vercel.app` itself). Case-insensitive.
- `excludePaths`: exact paths, or a prefix ending in `/*` (`/admin/*` matches
  `/admin` and every path under it). Checked for each event, so a SPA that
  leaves an excluded path sends again.
- On an excluded host or path, no event is sent and no identity cookie is
  written. An identity written on an allowed page stays.
- `excludeTimezones`: IANA names, case-insensitive. A visitor in one of them is
  not tracked at all: no events, no browser storage, and an existing identity
  is deleted. This is best effort; a visitor can change the timezone. For
  strict geo rules, filter at the collector.
- Hosts are compared in lowercase punycode without a trailing dot, and paths
  after decoding escapes and collapsing repeated slashes. Timezone names match
  their renamed forms (for example `Asia/Kolkata` and `Asia/Calcutta`).
- An `identify()` on an excluded page is held and sent with the first event on
  an allowed page. A campaign from an excluded landing page is not carried.
- `excludeQueryParams`: query parameter names the SDK never sends,
  case-insensitive. Page URLs keep the query and the fragment (`#...`), without
  these names and without tokens, passwords, emails, SteamIDs and other values
  that look secret; `page.hash` is the kept fragment. The referrer is the full
  URL, cleaned the same way.
  A campaign parameter named here (see [Ad and campaign attribution](#ad-and-campaign-attribution))
  is not read either, for example `['ref']` or `['gclid']`. The project setting
  "Remove these query parameters" applies on the server too.
- The SDK tracks every host, **including `localhost`**. Manalens accepts
  `localhost` events only when the project domain allows them. Dev and live
  data go to the same project, so you can watch your own events in Activity
  as you test. In a browser game, set `build` in the
  [app context](#browser-and-electron-games) (for example `"dev"`) to tell
  local and staging runs apart, and filter by it. To send nothing from some
  environments, use `excludeHosts: ['localhost']` or `tracking: false`.

### Methods

`page(properties?)`, `track(event, properties?)`, `identify(userId, traits?)`,
`traits(traits)`, `link({ provider: 'steam', ticket })`, `linkItch(key?)`,
`trackError(errorOrMessage, options?)`, `reset()`, `setConsent(granted)`,
`optOut()`, `optIn()`, `isOptedOut()`, `getUserId()`, `getAnonymousId()`,
`getSessionId()`, `getCrossDomainUrl(url)`, `flush(keepalive?)`, `shutdown(timeoutMs?)`, `destroy()`.

| Method | Notes |
| --- | --- |
| `flush(keepalive?)` | Send one batch now (with `keepalive`: the queue, in requests of at most 60000 bytes together). Ignores the backoff wait. |
| `shutdown(timeoutMs = 2000)` | End the game and stop. In game mode, ends the open session with `session_end` (`duration_s`). Then sends the queue with normal requests for at most `timeoutMs`, and stops like `destroy()`: later calls send nothing. Events not sent in time stay in the stored queue with `persistQueue`. Never rejects. See [Quit an Electron game](#quit-an-electron-game). |
| `destroy()` | Stop at once: remove timers and listeners, and discard the events in memory. Stored events (`persistQueue`) stay. |

### Sessions

Each event with an identity has a `session_id`: a UUID that is never the
`anonymous_id`. A new session starts after 30 minutes without an event, and
when the session is 24 hours old (a page that stays active for more than a day
gets a new session each 24 hours). The collector refuses an event that has an
`anonymous_id` and no `session_id`, and a `session_id` that is equal to the
`anonymous_id`.

`getSessionId()` returns the session ID of the next event, or `undefined` when
the SDK sends no identity (before consent, after `optOut()`, on an excluded
page). A read does not count as activity. Send it to your backend with the
`anonymous_id`, and put both on the server events of that visitor (for example
a purchase), so that the server event is in the visitor's session:

```ts
await fetch('/api/checkout', {
  method: 'POST',
  body: JSON.stringify({ cart, anonymousId: analytics.getAnonymousId(), sessionId: analytics.getSessionId() }),
});
```

A session that a pre-release SDK build stored (it has no start time) is not
continued: the first event after the update starts a new session.

### Event envelope

Each event in `POST /v0/events` (`{ events: [...] }`) has `type` (`page`,
`track`, `identify` or `traits`), `event` (track only), `message_id`,
`channel: 'web'`, `version`, `original_timestamp`, `context`, `properties`,
`anonymous_id`, `session_id`, `user_id` (after `identify()`), and `traits`
(identify and traits only). In consent mode before consent, `anonymous_id`, `session_id`
and `user_id` are absent. On an installed-app page with the `app` option, the
events are app events: `channel: 'app'`, no `page` type, a `context` without
`page`, `referrer` or campaign fields, and the body is
`{ events: [...], sent_at }` (see
[Installed-app pages](#installed-app-pages-electron-tauri-capacitor)).

The API prefix is `/v0`. SDK builds before this change posted to `/v1/events`,
which the Manalens API no longer serves; use a build that posts to
`/v0/events` with an API that has the `/v0` routes.

## Store clicks

The SDK sends a `track` event `store_click` when a visitor clicks a link to
your game's store page. Manalens counts these clicks per campaign: how
many visitors of each channel went on to the store. No code is needed. Set
`storeClicks: false` (snippet: `data-store-clicks="false"`) to turn it off.

Links that count:

| Store | Links | `store` | `app_id` |
| --- | --- | --- | --- |
| Steam | `https://store.steampowered.com/app/<id>/...` (also the age check page `/agecheck/app/<id>`), `https://s.team/a/<id>`, `steam://store/<id>` | `steam` | The Steam App ID, as a string, for example `"1234560"` |
| itch.io | `https://<user>.itch.io/<game>/...` | `itch` | `<user>/<game>` in lower case, for example `"studio/my-game"` |
| Epic Games Store | `https://store.epicgames.com/p/<slug>`, also with a locale (`/en-US/p/<slug>`) | `epic` | The slug in lower case, for example `"my-game"` |
| GOG | `https://www.gog.com/game/<slug>`, also with a locale (`/en/game/<slug>`) | `gog` | The slug in lower case, for example `"my_game"` |

The creator page of itch.io (`https://<user>.itch.io/`) and other pages of
these stores (search, browse) do not count.

| Property | Value |
| --- | --- |
| `store` | `steam`, `itch`, `epic` or `gog` (the values of `app.storefront`) |
| `app_id` | The store's ID of the game, as a string (see above) |
| `url` | The link without its fragment and without query parameters other than `utm_source`, `utm_medium`, `utm_campaign`, `utm_term`, and `utm_content`. The path stops at the game (no locale, no later segments). A UTM value over 100 characters, or one that looks like an email, a SteamID, or a token, is left out. At most 512 characters. |
| `widget_id` | Only for a [Manalens store button widget](https://docs.manalens.dev/features/widgets#store-buttons): the 20-character widget ID from the link's `data-manalens-widget` attribute. A value in another format is left out. |

The event has the normal context: the page, the referrer, and the campaign of
the visit (UTM parameters and click IDs). A left click, a click with a
modifier key (a new tab), a middle click, and Enter on a focused link count.
A right click does not, and "Open in new tab" from the context menu cannot be
seen. A second click on the same link within 1 second is not sent again.

**Delivery before the page leaves.** The event is queued like any other
event. When the click leaves the page, the SDK sends the queue on `pagehide`
in a `keepalive` request, which completes after the page is gone. When the
link opens a new tab, the page stays and the normal timer sends it. The SDK
does not use `sendBeacon`, because a beacon cannot send the
`x-publishable-key` header. In a browser without `keepalive` fetch (Firefox
before 133), the request can stop when the page leaves.

**Not counted.** A click inside the Steam wishlist widget (an iframe from
Steam) never reaches your page. Links to steamcommunity.com are not store
pages. The consent mode, tracking rules, and `optOut()` apply as for any other
event.

## Outbound clicks

The SDK sends a `track` event `outbound_click` when a visitor clicks a link to
another site, for example your Discord, a trailer on YouTube, or a press
article. No code is needed. Set `outboundClicks: false` (snippet:
`data-outbound-clicks="false"`) to turn it off.

| Property | Value |
| --- | --- |
| `url` | The origin and the path of the link, with only the `utm_*` parameters and no fragment. A path segment that looks like an ID or a personal value becomes `:id`. At most 512 characters: a longer link loses its query, then its path. |
| `domain` | The host name of the link, for example `discord.gg` |
| `text` | The link text (else its `aria-label` or `title`), with white space joined, at most 100 characters. Left out when it is empty or looks like an email or a token. |

Rules:

- Only `http` and `https` links count. `mailto:`, `tel:`, `javascript:` and
  app links do not.
- A link to the same site does not count, also on another subdomain: from
  `www.game.com`, a link to `shop.game.com` is not outbound. The SDK compares
  the last two labels of the host name (three under a country code such as
  `co.uk`). On a shared host such as `github.io`, `itch.io`, `vercel.app` or
  `netlify.app`, each subdomain is its own site.
- A store link sends `store_click` instead (also with `storeClicks: false`,
  then nothing). A cross-domain link with `mn_aid` (see
  [Cross-domain tracking](#cross-domain-tracking)) sends nothing.
- The same clicks count as for store clicks: a left click, a click with a
  modifier key, a middle click, and Enter on a focused link. A second click on
  the same link within 1 second is not sent again. The `pagehide` keepalive
  send delivers it when the click leaves the page.

## Identify logged-in users

Call `identify()` after login. No wallet is needed. Use a stable ID from your
app; email is an optional trait, not the identity key. `identify()` queues an
`identify` event with `user_id` and `traits` and flushes it. Like Formo's
`user-id` key, the user ID is stored (`mn_user_id`) in a first-party browser-session cookie
and is restored on later page loads, so later events carry `user_id`. Events
sent before `identify()` share the same `anonymous_id`, so the collector can
link them to the user.

Call `reset()` on logout. It clears the user ID, the anonymous ID and the
session from every storage layer. The next event starts a new anonymous ID.

```ts
await analytics.identify('user_123', { email: 'person@example.com', plan: 'pro' });
analytics.track('subscription_started');
// On logout:
analytics.reset();
```

## Traits

`traits()` sets traits on the player of this browser. It needs no user ID:
before `identify()`, the traits belong to the anonymous ID of this browser;
after it, to the user. It queues a `traits` event. A `null` value clears a
trait.

```ts
analytics.traits({ level: 3, difficulty: 'hard', discord_id: '123456789012345678' });
```

- At most 50 keys and 2 KB as JSON. Values are strings, numbers, booleans or
  `null`. A bad call throws.
- The protected traits `email`, `itch_user_id`, `stripe_customer_id` and
  `paddle_customer_id` are not sent: the collector drops them from web
  events. The SDK prints one console warning. Set them from your server with
  `@manalens/node` and the secret key.
- Like `identify()`, it waits for consent and for an allowed page. Calls made
  before then are merged and sent together.

## Verify Steam ownership

A browser or Electron game on Steam can link the player's Steam account with a
Steam ticket. Manalens checks the ticket with Steam and reads which of your
apps the account owns. The player does not sign in.

Make the ticket with `GetAuthTicketForWebApi("manalens")` (the identity must be
`manalens`), wait for the ticket callback, and pass the ticket bytes as hex:

```ts
const result = await analytics.link({ provider: 'steam', ticket: ticketHex });
if (!result.linked) console.warn('Steam link failed', result.status, result.code);
```

- The SDK posts once to `<apiEndpoint>/v0/link` with the anonymous ID. A
  refused ticket is not sent again. After a `429` with `Retry-After` (up to
  60 s), it tries once more.
- It returns `{ linked, status, code? }` and never throws for an HTTP or
  network error. `code` is the API error code (for example
  `STEAM_TICKET_INVALID` or `STEAM_NOT_CONNECTED`) or `DISABLED`,
  `CONSENT_REQUIRED`, `EXCLUDED`, `NETWORK_ERROR` or `IDENTITY_CHANGED`.
- During the `Retry-After` wait, `reset()`, `setConsent(false)`, `optOut()`
  or a move to an excluded page stops the second try: the old ticket and
  anonymous ID are not sent again.
- A bad provider or ticket throws.

See [Steam ownership](https://docs.manalens.dev/features/steam-ownership) and
the [Link API](https://docs.manalens.dev/api/link).

## itch.io

The SDK can link the itch.io account of the player. It needs no code. The
player must start the game from the itch.io app. Add these lines to the
`.itch.toml` file of your game:

```toml
[[actions]]
name = "play"
path = "index.html"
scope = "profile:me"
```

Manalens then marks itch.io buyers as owners with no server code.

How it works:

- The itch.io app gives the game an API key. An HTML5 game reads it from
  `window.Itch.env.ITCHIO_API_KEY`. An Electron or NW.js game with Node access
  reads it from `process.env.ITCHIO_API_KEY`. In a normal browser and on the
  itch.io web page, there is no key and the SDK sends nothing.
- The SDK posts the key once per launch to `<apiEndpoint>/v0/link` with the
  anonymous ID. It waits until the collector accepts the first event batch
  with the anonymous ID. Manalens counts itch.io revenue only for an install
  that sent events before the link.
- The rules of `link()` apply: no link before consent, after `optOut()`, or
  on an excluded page. In consent mode, the link goes out after
  `setConsent(true)` and the next accepted event batch.
- The SDK never stores or logs the key, and never puts it in an event or a
  trait.
- If your studio has no itch.io connection in Manalens, the API returns `409`
  (`ITCH_NOT_CONNECTED`). The SDK stops and does not try again.
- To turn the automatic link off, set `itchLink: false`.

An Electron game with context isolation has no `process` in the page. Read
the key in the main process or the preload script and pass it yourself:

```ts
const result = await analytics.linkItch(key);
if (!result.linked) console.warn('itch.io link failed', result.status, result.code);
```

A call to `linkItch()` sends at once and does not wait for events. Call it
after the game sends its first events, so that Manalens counts the revenue.
`linkItch()` with no key uses the key that the SDK finds. It returns
`{ linked, status, code? }`. If it finds no valid key, `code` is `NO_KEY`. A
key argument in the wrong format throws.

## Opt-out

`optOut()` does what `setConsent(false)` does (it clears all identity and
withdraws a saved consent), and more: it drops queued events, sends no events at
all (also none without an ID), and stores an opt-out flag (`mn_opt_out`) for
one year, so later page loads send nothing. `optIn()` removes the flag, then
does what `setConsent(true)` does: it creates a new anonymous ID, and in
consent mode it grants and saves the consent. `setConsent(true)` alone does
not lift an opt-out. `isOptedOut()` tells whether the browser opted out.
`disabled: true` turns the SDK off for one instance and does not touch browser
storage.

## Cross-domain tracking

A game or another domain can open your website with a link that keeps its player. The link has a `mn_aid` parameter that holds a link code: a new random UUID. The SDK that makes the link sends one `alias` event with `link_id`, so Manalens knows which player the code belongs to. Make the link with `getCrossDomainUrl(url)` in this SDK (for example in a browser game on another domain, such as the itch.io frame). The game SDKs have the same function: `get_cross_domain_url(url)` in Godot and `GetCrossDomainUrl(url)` in Unity and Unreal.

When the page loads, the SDK:

1. Removes `mn_aid` from the address bar (`history.replaceState`). Other parameters and the hash stay.
2. Sends one `track` event `alias` with `previous_id` (the code from the link). The browser keeps its own anonymous ID.

Manalens then counts the browser and the game install as one player, without `identify()`. Only the first browser that opens a link joins the player, so a shared link does not join other players. Only a UUID counts. In consent mode the event waits for `setConsent(true)`. `setConsent(false)`, `optOut()` and `reset()` drop it. No event is sent when the ID is the browser's own ID. No setup is needed on the website.

From a browser game:

```js
button.onclick = () => window.open(manalens.getCrossDomainUrl('https://yourgame.com/buy'), '_blank');
```

Call it when the player clicks: calls in the same 60 seconds share one code and one event. An existing `mn_aid` in the URL is replaced. Before consent, after `optOut()` or on an excluded page it returns the URL unchanged. Redirects on your site must keep the `mn_aid` parameter.

## Bots

Manalens does not store events from bots. The ingestion API drops events from
bot user agents (search engines, AI crawlers, link previews, HTTP libraries,
HeadlessChrome), and the SDK marks events from automated browsers
(`navigator.webdriver` from Selenium, Puppeteer and Playwright, PhantomJS,
Nightmare, Cypress) so that they are dropped too. The Data quality page counts
them.

Your own end-to-end tests run in an automated browser, so their events are
dropped as well. To see them, set `allowAutomation: true` (snippet:
`data-allow-automation="true"`) in the build that your tests load. It keeps
automated browsers only: crawlers such as Googlebot are still dropped. Do not
set it on your live site.
## Optional consent mode

Default behaviour is the persistent first-party ID above. EU sites, or any site
that shows a consent banner before analytics storage, should set
`requireConsent: true` (snippet: `data-require-consent="true"`). Then:

- Until consent, the SDK reads and writes no cookies or localStorage, except
  the saved consent (`mn_<hash>_consent`) and the opt-out flag (`mn_opt_out`), which
  it reads at start. Page and track events are still sent, with no
  `anonymous_id`, `session_id` or `user_id`.
- An `identify()` or `traits()` call made before consent is held in memory and
  sent when consent is granted. `link()` sends nothing before consent.
- `setConsent(true)` creates or restores the persistent ID and saves the
  consent for one year in `mn_<hash>_consent`, a key of this project only
  (another project on the domain does not see it). It is kept in
  localStorage, which only this origin can write. With
  `crossSubdomainCookies` (the default) it is also a cookie with the same
  scope as the `mn_anonymous_id` cookie, so subdomains of your site share it
  as they share the visitor ID. With `crossSubdomainCookies: false` the SDK
  never writes or reads a consent cookie, so a cookie that another subdomain
  set on the parent domain is never taken as consent. Later page
  loads start with consent, without a call. Your page can still call
  `setConsent()` on each load to override it, for example from your consent
  manager.
- `setConsent(false)` clears all identity storage, drops the user ID, removes
  identity fields from queued events, and discards queued identify and traits
  events. If there was a consent, it saves the withdrawal
  (`mn_<hash>_consent=0`). Other open tabs stop the use of identity before
  their next event. With `crossSubdomainCookies`, the open tabs and the next
  loads on your other subdomains do the same. If there was no consent, it
  saves nothing.
- Global Privacy Control: when the browser sends it
  (`navigator.globalPrivacyControl === true`), a saved consent is not used,
  and the page starts without consent. A call to `setConsent(true)` on the
  page still grants consent, because it is the visitor's own choice on your
  banner.
- `optOut()` and `optIn()` work as `setConsent(false)` and `setConsent(true)`,
  and also set or remove the opt-out; see [Opt-out](#opt-out).

```ts
const analytics = init({ publishableKey, requireConsent: true });
consentManager.onChange(granted => analytics.setConsent(granted));
```

`setConsent()` also works without `requireConsent`: `setConsent(false)` then
turns identity off for that instance. Without `requireConsent`, the SDK saves
no consent and ignores Global Privacy Control.

## Browser and Electron games

A game that runs in a browser or in Electron (three.js, Phaser, PixiJS,
Babylon) can set the `app` option. On an `http` or `https` page, every event
then carries `context.app` next to `context.page`, and the channel stays
`web`. On an installed-app page (Electron `app://` or `file://`, Tauri,
Capacitor), the events are app events; see
[Installed-app pages](#installed-app-pages-electron-tauri-capacitor). The App
filters and breakdowns (platform, storefront, version, build, engine) and
"errors by build" read it. Device, OS and browser still come from the browser
user agent.

```ts
const analytics = init({
  publishableKey: 'YOUR_PUBLISHABLE_KEY',
  app: { platform: 'web', storefront: 'itch', app_version: '1.4.0', build: '571', engine: 'other' },
});
analytics.track('game_open', { is_first_open: true });
```

| Field | Values |
| --- | --- |
| `platform` | required: `windows`, `macos`, `linux`, `web`, `ps5`, `xbox_series`, `xbox_one`, `switch`, `switch2`, `other` |
| `storefront` | `steam`, `itch`, `epic`, `gog`, `app_store`, `psn`, `xbox`, `nintendo`, `other` |
| `app_version` | 1 to 32 characters: letters, digits, `.`, `_`, `+`, `-` and space |
| `build` | 1 to 64 characters, same characters as `app_version` |
| `engine` | `godot`, `unity`, `unreal`, `other` |
| `device` | `steam_deck` on a Steam Deck. Reports show it as Device `steam_deck`; `platform` stays the OS. An Electron app can read `process.env.SteamDeck === '1'` in its main process, or add ` SteamDeck` to its user agent. |
| `store_app_id` | The Steam App ID of this build: 1 to 10 digits, as a string (a whole number such as `480` also works). See [Steam App ID](#steam-app-id). |

These are the collector's own rules. An invalid object would make the collector
refuse every event, so the SDK drops it, writes one `console.warn`, and sends
plain web events. The SDK sends a copy: later changes to the object do nothing.

Snippet: `data-app-platform` (required for the others to apply),
`data-app-storefront`, `data-app-version`, `data-app-build`, `data-app-engine`, `data-app-device`,
`data-app-store-app-id`.

### Steam App ID

`app.store_app_id` sends `context.app.store_app_id` on every event: the
Steam App ID of the running build. Set the demo's own App ID in the demo build
and the base game's App ID in the full game. Manalens then counts the demo
players who later open the full game ("Played the demo, then bought", also for
players with no Steam link). The Godot, Unity, and Unreal SDKs read the App ID
from the Steam API; a browser has none, so set it by hand.

```js
init({ publishableKey, app: { platform: 'web', storefront: 'steam', store_app_id: '4001' }, game: true });
```

The value is 1 to 10 digits, as a string (a whole number such as `480` also
works). Any other value is dropped with one `console.warn`; the other `app`
fields stay, and the events are sent without it (the collector has the same
rule). Snippet: `data-app-store-app-id="4001"`.

With `game: true` the SDK sends `game_open`, `session_start`, `session_end`,
`error` and `game_crash` for you; see [Game mode](#game-mode). For the other
standard game events (`game_updated`), see the analytics docs
`docs/sdks/app-events.mdx`, section "Browser and Electron games".

### Installed-app pages (Electron, Tauri, Capacitor)

Electron with `app://` (or `file://`) now works directly in the renderer, and
so do Tauri, Capacitor and other custom schemes. When the page is not `http`
or `https` and the `app` option is valid, the SDK sends **app events**, as the
Godot, Unity and Unreal SDKs do:

- `channel: 'app'` and `context.app` on every event. The context has no
  `page`, `referrer` or UTM and click ID fields: the collector refuses a page
  URL that is not on the project domain. It has `locale` and `utc_offset`.
- No page views. `autoPageviews` does nothing, and `page()` sends nothing
  (one `console.warn` the first time). Use `track()`, for example
  `track('screen_view', { screen: 'menu' })`.
- Each request has `sent_at` (the device clock when it is sent). The collector
  then corrects a device clock that is fast or slow.
- No cookies: identity is in `localStorage` (see [Browser storage](#browser-storage)).
- Game mode works the same: `game_open`, `session_start`, `session_end`,
  `error` with breadcrumbs, `game_hang` and `game_crash`.

Set `app` with the right `platform` and `storefront`. For a Steam build on
Windows:

```ts
const analytics = init({
  publishableKey: 'YOUR_PUBLISHABLE_KEY',
  app: { platform: 'windows', storefront: 'steam', app_version: '1.4.0', build: '571', engine: 'other' },
  game: true,
});
```

Use `macos` or `linux` for those builds (in Electron, map
`process.platform` from the preload: `win32` to `windows`, `darwin` to
`macos`). The collector accepts an `Origin` with an installed-app scheme.

Without a valid `app` option on such a page, the SDK sends web events as on
any page and writes one `console.warn`: the collector refuses those events,
because the page host is not on the project domain. `http` and `https` pages
(a website, a web export on your domain or a game portal) do not change.

### Game mode

```ts
const analytics = init({
  publishableKey: 'YOUR_PUBLISHABLE_KEY',
  app: { platform: 'web', storefront: 'itch', app_version: '1.4.0', build: '571', engine: 'other' },
  game: true,
});
```

`game: true` needs a valid `app` option. Without one, game mode stays off and
the SDK writes one `console.warn`. Websites leave it off. The events match the
Godot, Unity and Unreal SDKs, so the Game KPIs and Game health dashboards count
them:

| Event | Properties | When |
| --- | --- | --- |
| `session_start` | none | Before `game_open`, and before the first event of each new session |
| `game_open` | `is_first_open`, `first_open_at` (ISO 8601) | Each start (page load) |
| `game_updated` | `previous_version`, `previous_build` (each left out when it was empty) | After `game_open`, when the `app_version` or `build` of the `app` option differs from the last start. Not on a start with no stored values (the first start, or the first start after an update to this SDK version). The SDK keeps the last values in `mn_<hash>_version` |
| `session_end` | `duration_s`, and `errors_dropped` when errors were dropped | `pagehide`; `shutdown()`; `reset()`; or, after 30 minutes without events or at 24 hours, with the next event (it then has the time of the last activity) |
| `error` | `severity`, `message`, `error_type`, `handled`, `source`, `fingerprint`, and `file`, `line`, `function`, `stack`, `breadcrumbs` when known | A window `error` or `unhandledrejection` (`source: "auto"`, `handled: false`), or `trackError()` (`source: "manual"`) |
| `game_crash` | `previous_session_id`, and `previous_build`, `previous_app_version` when the `app` option has them, and `hang_message_id` when the session had a `game_hang` | At the next load, when a tab of the game closed without `pagehide` (for example a tab that ran out of memory) while it was visible and had focus. It is sent in the session that crashed, with the time of its last saved state |

- **Sessions** use the web session rules above (30 minutes idle, 24 hours at
  most), with no second clock. Each start is a new session. While the page is
  visible and focused, the flush timer keeps the open session alive, as the
  game SDKs do while the game has focus.
- **First open** is kept in the SDK storage (key `mn_<hash>_first_open`). A player who
  has the `first_open_at` key of the earlier hand-written setup snippet is not
  counted as new.
- **Consent mode:** `game_open`, `game_updated` and the sessions wait for
  consent; nothing is stored before. `setConsent(false)` and `optOut()` delete
  the first open and the stored version. `reset()` sends `session_end` with the old identity; the next
  event starts a new session.
- **Crashes:** while a game session is open, each tab keeps an entry in
  localStorage (key `mn_<hash>_game_state`): its session ID, whether the page is visible
  and has focus, and the time. It writes the entry every 5 seconds and on
  `focus`, `blur` and visibility changes. `pagehide` (a close, a reload or a
  navigation), `shutdown()`, `destroy()` and `reset()` remove it, so a normal
  close is never a crash. An entry that is still there at the next load, of a
  tab that was visible and had focus, gives `game_crash`, as the game SDKs do
  ("only when the last saved session was open and focused"). A tab that the
  browser closed in the background is not a crash. Several tabs of the same
  game each have their own entry: an entry written in the last 20 seconds can
  be a tab that is still open, so the SDK looks at it again 20 seconds later
  and sends `game_crash` only when it was not written since. `game_crash` goes
  with the anonymous ID and user ID of the session that crashed, and only when
  that anonymous ID is still the current one: after `reset()` or a new
  identity, the old crash is dropped. In consent mode, nothing is saved before
  `setConsent(true)`.
- **Breadcrumbs:** each `error` has `breadcrumbs`, the names of the last 20
  `track` events (not `error` events and not page views; none from before
  consent or from an excluded page), oldest first,
  joined with commas, as in the game SDKs. The string is cut to its last 1024
  characters: the collector refuses an event with a longer property string.
  `reset()`, `setConsent(false)` and `optOut()` clear the breadcrumbs, so the
  event names of the old player never reach a later error.

### Quit an Electron game

A browser tab ends the session on `pagehide`. An Electron game that quits from
its own menu should call `shutdown()` before it closes the window, as the game
SDKs do on quit: `session_end`, then send for at most 2 seconds.

```ts
// Renderer: the quit button of the game.
quitButton.addEventListener('click', async () => {
  await analytics.shutdown(); // session_end, then send for at most 2 s
  window.close();
});
```

When the main process starts the quit (the window close button, `app.quit()`),
send an IPC message to the renderer and let it call `shutdown()` before the
window closes. `shutdown(timeoutMs = 2000)` never rejects. It sends with normal requests (not
`keepalive`), so the requests are not limited to 64 KiB. Events that are not
sent in time stay in the stored queue (`persistQueue`, on by default in game
mode) and go on the next start. After `shutdown()` the instance is stopped,
like the Node SDK after its `shutdown()`: later calls send nothing. Create a
new instance to track again. Without game mode, `shutdown()` only sends the
queue and stops. With the snippet, call `await window.manalens.shutdown()`.

### Errors

Captured errors (window `error` and `unhandledrejection`) lose personal data
before they are queued: URLs lose their user, query and fragment, emails
become `[email]`, home folders become `~`, and token values and long IDs become
`[redacted]`. `file` is the script path, without origin and query.

```ts
try { await saveGame(slot); } catch (error) {
  analytics.trackError(error, { severity: 'critical', properties: { slot } });
}
analytics.trackError('Save failed for slot 3', { errorType: 'SaveFailed', handled: false });
```

`trackError(errorOrMessage, options?)` works in every mode. An `Error` gives
the message, `error_type` (its `name`), the stack and the place in the code.
Options: `severity` (`debug`, `info`, `warning`, `error` (default),
`critical`), `errorType`, `handled` (default `true`), `fingerprint`, `stack`,
`file`, `line`, `function`, `properties`. The text you pass is sent as it is.

- **Grouping** is the rule of the game SDKs: `fingerprint` is a hash of
  `error_type`, `file` and `function` (not the line). Without a file or
  function, it is a hash of the message with numbers and quoted text removed,
  so `Save failed for slot 3` and `Save failed for slot 4` are one group. Pass
  `fingerprint` to group in your own way.
- **Limits:** the same fingerprint at most once a second, at most 20 errors in
  10 seconds, and at most 50 captured errors in one session (`trackError()`
  skips only this last limit). The next `session_end` has the number of
  dropped errors in `errors_dropped`. `message` and `stack` are at most 1024
  characters; the properties at most 50 keys and 8 KB of JSON.

### Hangs

In game mode the SDK watches the main thread. When it was blocked for at
least `hangThresholdMs` (default 5000 ms), the SDK sends an `error` when the
thread runs again: `error_type` `game_hang`, `severity` `error`, `handled`
`false`, `source` `auto`, the message `The main thread was blocked for 6.2 s`,
and `hang_duration_s` (seconds, one decimal, for example `6.2`). The error limits of other captured errors apply.

- Where the browser has `long-animation-frame` entries (Chromium), the script
  that ran longest gives `file` and `function`, and `stack` lists the scripts
  of the frame (without query and fragment). Where it has only `longtask`
  entries, or neither (Firefox, Safari: a timer every 500 ms that runs late),
  there is no place and no stack: the hangs then group by their message.
- Background tabs throttle and freeze timers, so no hang is reported while
  the page is hidden or frozen, or in the first second after it becomes
  visible. A gap of more than 10 minutes, or one where the wall clock and the
  monotonic clock do not agree, is a sleep of the computer, not a hang.
- A hang that never ends cannot be reported: a blocked page runs no code. If
  the tab then crashes, the next load sends `game_crash` without
  `hang_message_id`. If the game crashes after a hang that ended, the
  `game_crash` has the `message_id` of that `game_hang` error in
  `hang_message_id`.

### Persistent queue

By default, unsent events wait in memory: a crash, a lost GPU context or a tab
closed offline loses them. With `persistQueue` (on by default in game mode,
allowed only with `app`), the SDK also keeps each event in IndexedDB (else
localStorage), as the Godot and Unity SDKs keep a disk queue:

- At most 1000 events and 7 days; older events are dropped first.
- On the next load, the stored events are sent first, in order, before the new
  events. Each keeps its `message_id`, so an event sent twice counts once.
- A stored event is removed only when the collector accepts its batch (or
  refuses it for good).
- Consent mode: nothing is stored before consent. `setConsent(false)` and
  `optOut()` delete the stored events. `reset()` keeps them, as it keeps the
  events in memory.
- Two tabs of the same game can both send a stored event; the `message_id`
  makes it count once.

Set `persistQueue: false` to keep game mode without browser storage for events.

### Game portals (itch.io, CrazyGames)

The collector accepts events from a page on your project domain, one of its
subdomains, or a host in **Project settings > Allowed origins**. itch.io serves
HTML5 builds from `html.itch.zone` and `html-classic.itch.zone`. A new project
lists `*.itch.zone`, so an itch.io build works with no change. If you removed
it, add `*.itch.zone` again (or click **Restore default**). For CrazyGames, add
`*.crazygames.com`. A page on any other host gets `403`. See
[Game portals](https://docs.manalens.dev/sdks/web#game-portals).

## Snippet attributes

`data-publishable-key` is required. Add `data-endpoint` only for a proxy or a local collector. The snippet shares identity across subdomains by default. Add
`data-cross-subdomain="false"` to set `crossSubdomainCookies: false`. Add
`data-require-consent="true"` for consent mode and call
`window.manalens.setConsent(true)` from your banner. Add
`data-auto-pageviews="false"` to send no automatic page views (call
`window.manalens.page()` yourself). Add `data-debug="true"` for
console logs. Add the `data-app-*` attributes for a browser game (see above).

| Attribute | Option |
| --- | --- |
| `data-publishable-key` | `publishableKey` (required) |
| `data-endpoint` | `endpoint` (default `https://events.manalens.dev`) |
| `data-api-endpoint` | `apiEndpoint` |
| `data-itch-link="false"` | `itchLink: false` |
| `data-cross-subdomain="false"` | `crossSubdomainCookies: false` |
| `data-server-cookie="true"` | `serverCookie: true` |
| `data-require-consent="true"` | `requireConsent: true` |
| `data-allow-automation="true"` | `allowAutomation: true` |
| `data-auto-pageviews="false"` | `autoPageviews: false` |
| `data-store-clicks="false"` | `storeClicks: false` |
| `data-outbound-clicks="false"` | `outboundClicks: false` |
| `data-debug="true"` | `logger: { enabled: true }` |
| `data-app-platform`, `data-app-storefront`, `data-app-version`, `data-app-build`, `data-app-engine`, `data-app-device`, `data-app-store-app-id` | `app` |
| `data-game="true"` | `game: true` (needs `data-app-platform`) |
| `data-persist-queue="true"` or `"false"` | `persistQueue` |

Other options (`tracking`, `batchSize`, `ready`, `errorHandler` ...) need the
npm package.

## Pageviews

`page(properties?)` tracks the current page. Without properties, it sends
nothing when the path and query are the same as the last page view. With
properties, it always sends.

With `autoPageviews: true` (the default) the SDK sends:

- **First load**: one page view at once, with the current title.
- **`history.pushState` / `replaceState`**: the SDK wraps both (once, however
  many instances there are). It waits one tick so the router can set the new
  `document.title`, then sends a page view only when the **path** changed. A
  query-only `replaceState` (filters, tabs) and a same-URL `replaceState`
  send none.
- **Back and forward (`popstate`)**: the URL is new at once, but the framework
  (Astro View Transitions, Next.js) swaps the page later. The SDK waits until
  `document.title` changes, checked every 50 ms, for at most 1 second, then
  reads the page fields and sends. It sends nothing when the path and query
  are the same as the last page view (for example a hash-only change). While
  this page view waits, a `pushState` / `replaceState` adds no page view.
  When the page hides (`pagehide`, or `visibilitychange` to hidden), a
  waiting page view is sent at once with the flush, so it is never lost.
- **`manalens:navigate`**: dispatch `window.dispatchEvent(new Event('manalens:navigate'))`
  after your router has shown the new page. The SDK sends at once (same
  path-and-query rule as `page()`).

Next.js, React Router, Vue Router and SvelteKit work without code. For a
framework with its own page-load event (Astro `astro:page-load`), you can set
`autoPageviews: false` (snippet: `data-auto-pageviews="false"`) and call
`page()` on each event, including the first. `destroy()` clears pending
events and listeners.

Page URLs keep the query and the fragment without the parameters that can
hold a secret (built-in names, `excludeQueryParams`, and a value check);
campaign parameters are sent as sanitized campaign fields, not in the URL.

This repository is derived from the MIT-licensed Formo Web SDK. It does not
include wallet or chain code. The anonymous ID, storage fallback and cookie
domain logic are adapted from Formo's `generateAnonymousId`, `CookieStorage`
and `cookiePolicy`.

## Releasing

Releases use Changesets and `.github/workflows/release.yml`. See
[RELEASING.md](https://github.com/manalens/manalens-js/blob/main/RELEASING.md). The web release also checks that the npm
registry serves the published tarball, hashes `dist/snippet.global.js` from it,
waits until cdn.manalens.dev serves identical bytes, and adds the pinned snippet
tag to the GitHub release notes (tag `web-vX.Y.Z`).

Locally, `bash scripts/generate-sri.sh` (in `packages/web`) packs this package
and prints the tag without publishing.

## Local example and smoke check

In `packages/web`, `pnpm example` builds the browser bundle and serves a self-contained example at
`http://localhost:4317`. Its local collector records page and button events at
`/captured`. `pnpm test:example` exercises the built ESM package and browser
snippet against a local collector, including URL sanitization, cookie and
localStorage identity, and cross-subdomain cookie checks. No Formono or cloud services are needed.

In the page path, each token after a word such as `reset`, `verify`, or `invite`
becomes `:id` (`/reset-password/:id`). A path segment with an email address
always becomes `:id` (`/profile/:id`). If other paths of your site hold a
secret, add them to `tracking.excludePaths`.

## Ad and campaign attribution

Automatically captures the five standard UTM fields plus `utm_id`,
`utm_source_platform`, `utm_creative_format`, `utm_marketing_tactic`; external
referrers (the full URL, with secrets, campaign parameters, and identifier
segments removed) and Android app referrers (`android-app://com.google.android.youtube`); `ref` / `referral` / `referral_code`; Google `gclid`, `gbraid`,
`wbraid`, `gad_source`; Meta `fbclid`; Microsoft `msclkid`; TikTok `ttclid`;
X `twclid`; LinkedIn `li_fat_id`; Reddit `rdt_cid`; Snapchat `ScCid`. All
network IDs are preserved. A UTM or `ref` value that holds an email address, a
SteamID, or a secret key is not sent. `gad_source` marks the source but is not a click ID.
Derived `paid_source` and a deterministic `click_id` remain compatible with
Formo-style event context. Paid UTMs classify as `paid_utm` without a network ID.
The collector classifies each event into an acquisition `channel_type` (for example
Organic Video or Paid Video for YouTube). Every event also carries
`context.library_name` and `context.library_version`.

Every event also carries `context.utc_offset`: the clock's offset from UTC in
minutes (480 for UTC+8). The collector uses it only to match a game install to
a website visit (install attribution) and does not store it on events. The
collector must be a version that accepts this field; an older collector
refuses the event.

A coherent campaign is carried **in memory** across SPA routes and subsequent
track/identify calls, replaced when a new tagged acquisition arrives, and
cleared at UTC midnight. Reloading or creating another instance clears it; the
campaign itself is not written to browser storage. Page URLs keep
the query and fragment without secrets; campaign parameters are sent as
bounded, sanitized campaign fields.

Conversion-credit models run in Analytics' Tinybird backend, not in the SDK.
The persistent `anonymous_id` lets anonymous journeys join across days, and
`identify(userId, traits)` links them to a known user. The backend supports
first/last, last non-direct, linear, position-based and time decay; it does not
capture impressions or ad spend. Never send private provider/webhook secrets to
the browser; pass customer IDs such as `stripe_customer_id` as traits.
