# @manalens/node

Manalens for Node.js ([open source](https://github.com/manalens/manalens-js)). It sends `track`, `identify` and `traits` events to `POST /v0/events` with batching, a flush timer and retries (exponential backoff with jitter, `Retry-After`). No dependencies. Node.js 20.3 or newer.

Ported from `@formo/analytics-node` without the wallet code.

Delivery: network errors, `408`, `429` and `5xx` are retried (`retryCount`,
default 3). A `413` (batch too large, for example a server batch over 256 KB)
is not a failure: the SDK keeps every event, halves the batch, and sends again
at once, without a backoff wait and without counting a retry. A `413` for a
single event drops that event. After an accepted batch, full batches apply
again. Other `4xx` responses drop the batch. With `debug: true`, drops and
retries go to the logger.

## Modes

- `server` (default): a backend or a dedicated game server. Uses the **secret key** (`mana_sk_...`). Events have `channel: 'server'`. At most 100 events in a batch.
- `app`: the Electron main process, or a process on the player's machine. Uses the **Publishable key** (`mana_pk_...`), sent in the `x-publishable-key` header. API keys (`mana_api_`, `mana_mcp_`) are refused in both modes. Events have `channel: 'app'` and `context.app`. At most 50 events in a batch.

> Never put the secret key in a game build, a web page or an Electron app. The SDK refuses a secret key in app mode.

## Use

```ts
import { Manalens } from '@manalens/node';

const analytics = new Manalens(process.env.MANALENS_SECRET_KEY!, { endpoint: 'https://collect.example.com' });

analytics.track({ event: 'purchase_confirmed', userId: 'player_123', properties: { sku: 'dlc_1' }, context: { ip: req.ip, userAgent: req.get('user-agent') } });
analytics.identify({ userId: 'player_123', traits: { plan: 'supporter' } });

// Before the process exits. The SDK adds no exit hooks.
await analytics.shutdown();
```

App mode:

```ts
const analytics = new Manalens('mana_pk_...', {
  endpoint: 'https://collect.example.com',
  mode: 'app',
  app: { platform: 'windows', storefront: 'steam', app_version: '1.4.0' },
  anonymousId: savedPlayerUuid,
});
```

### App context

Every app event has these `context` fields:

| Field | Value |
| --- | --- |
| `app` | The `app` option: `platform`, and optionally `storefront`, `app_version`, `build`, `engine`, `device`, `store_app_id`, `engine_version`. |
| `locale` | The `locale` option, when you set it. |
| `utc_offset` | The clock's offset from UTC in minutes at the event, for example `480` for UTC+8 (-720 to 840). |
| `system` | Device details. The SDK reads them once, when you make the client. |
| `screen` | The `screen` option, when you set it. |
| `library_name`, `library_version` | `Manalens Node SDK` and the SDK version. |

`app.store_app_id` is the Steam App ID of this build: 1 to 10 digits. A whole
number also works (`480` is sent as `"480"`). Set the demo's own App ID in the
demo build. The SDK drops a bad value with one warning and keeps the event.
`app.engine_version` is the engine version, for example the Electron version
(`process.versions.electron`).

`context.system` has these values:

- `os_version`: the numeric OS version. Windows `10.0.22631` (the first three
  numbers of `os.release()`), macOS `14.5` (from SystemVersion.plist), Linux
  `6.5.0` (the kernel version without its suffix). Other systems send none.
- `cpu`: the CPU model name, at most 128 characters.
- `cpu_arch`: `x64`, `x86`, `arm64`, `arm` or `other` (from `process.arch`).
- `cpu_cores`: the number of logical processors (`os.availableParallelism()`).
- `memory_mb`: the physical memory in MB (1 MB = 1048576 bytes).

The values are device facts only: no serial numbers and no hardware IDs.
Node.js cannot read the GPU, the graphics API or the screen, so the SDK does
not send them. A value that the SDK cannot read is left out.

Node.js has no screen. In Electron, pass the primary display as the `screen`
option after the app is ready:

```ts
import { app as electronApp, screen } from 'electron';

await electronApp.whenReady();
const display = screen.getPrimaryDisplay();
const analytics = new Manalens('mana_pk_...', {
  endpoint: 'https://collect.example.com',
  mode: 'app',
  app: { platform: 'windows', storefront: 'steam', store_app_id: 480, engine: 'other', engine_version: process.versions.electron },
  screen: {
    width: Math.round(display.size.width * display.scaleFactor),
    height: Math.round(display.size.height * display.scaleFactor),
    dpi: Math.round(display.scaleFactor * 96),
    refresh_rate: display.displayFrequency,
  },
});
```

`width` and `height` are integers 1 to 100000. The SDK rounds `dpi` to an
integer (1 to 10000) and `refresh_rate` to two decimals (1 to 1000 Hz). It
drops a value outside these ranges with one warning and keeps the other values.

The SDK has no hook that changes an event before it is sent. A per-call
`context` can set only `app` and `locale`: it cannot change `utc_offset`,
`system` or `screen`. Server mode sends none of the device fields.

## Traits

`traits()` sets traits on a player, with or without a user ID. Without
`userId`, the traits belong to the anonymous ID (one game install or browser).
A `null` value clears a trait.

```ts
analytics.traits({ anonymousId: installId, traits: { level: 3, discord_id: '123456789012345678' } });
analytics.traits({ userId: 'player_123', traits: { email: 'ana@example.com' } });
```

Server mode can set the protected traits `email`, `itch_user_id`,
`stripe_customer_id` and `paddle_customer_id`. App mode drops them with one
warning, because the collector drops them from app events.

## Read the web SDK cookie

To join a checkout or a sign-in to the browser's visitor, read the web SDK's anonymous ID cookie on your server. The names are fixed and do not depend on the publishable key (every Manalens project on a domain shares them):

| Constant | Cookie |
| --- | --- |
| `SDK_COOKIES.anonymousId` | `mn_anonymous_id` |
| `SDK_COOKIES.sessionId` | `mn_session_id` |
| `SDK_COOKIES.userId` | `mn_user_id` |
| `SDK_COOKIES.optOut` | `mn_opt_out` |

```js
import { SDK_COOKIES, sdkCookieName } from '@manalens/node';

const anonymousId = req.cookies[SDK_COOKIES.anonymousId];
// The same: req.cookies[sdkCookieName('anonymous_id')]
```

Sending `getAnonymousId()` from the page with the request is better when you can. See https://docs.manalens.dev/sdks/server#read-the-anonymous-id-from-the-cookie.

The web SDK's saved consent (consent mode, `requireConsent: true`) is per
project: `mn_<hash>_consent=1`, where `<hash>` is a hash of the publishable
key. `consentCookieName(publishableKey)` gives the name. The web SDK keeps it
in localStorage, and as a cookie only with `crossSubdomainCookies`, so only
then does your server see it.

```js
import { consentCookieName } from '@manalens/node';

const consented = req.cookies[consentCookieName('mana_pk_...')] === '1';
```

## Set the anonymous ID cookie on your server

Safari keeps a cookie that JavaScript writes for at most 7 days, so the web
SDK's anonymous ID of a Safari visitor resets after a week. A cookie that your
site's own server sets in a `Set-Cookie` header keeps its full lifetime. Set
`mn_anonymous_id` in a middleware, and turn on `serverCookie: true` in the web
SDK (snippet: `data-server-cookie="true"`), so the SDK only reads it.

- `ensureAnonymousId(req, res, options?)`: Node.js `http` and Express. Reads
  `req.headers.cookie`, adds the cookie to `res` (other `Set-Cookie` headers
  stay) and returns the anonymous ID. `secure` defaults to whether the
  request came over HTTPS (`req.secure`, a TLS socket or
  `X-Forwarded-Proto: https`).
- `anonymousIdCookie({ cookieHeader, secure, domain, maxAgeSeconds, requireConsent, publishableKey, globalPrivacyControl })`: any
  framework. Returns `{ anonymousId, setCookie }`, where `setCookie` is the
  `Set-Cookie` header value. `secure` defaults to true.

A valid ID in the cookie (a UUID, as the web SDK makes) is kept; otherwise a
new `crypto.randomUUID()` is made. The cookie is set again on every response,
so its one-year expiry rolls: `Path=/`, `Max-Age=31536000`, `SameSite=Lax`,
`Secure`, and `Domain` when you pass `domain` (`example.com` shares the ID
with every subdomain, like the web SDK's default `crossSubdomainCookies`). It
is not `HttpOnly`: the web SDK reads it. After `optOut()` in the browser
(`mn_opt_out=true`), nothing is made or refreshed and both return undefined
for the ID. The cookie is only in the response: in the same request, use the
returned ID.

Consent mode: if the web SDK runs with `requireConsent: true`, pass
`requireConsent: true` and your `publishableKey` to `ensureAnonymousId()` or
`anonymousIdCookie()`. The cookie is then made or refreshed only when the
request has the project's saved consent (`mn_<hash>_consent=1`), and not
with Global Privacy Control on (`ensureAnonymousId()` reads the `Sec-GPC`
header; for `anonymousIdCookie()`, pass `globalPrivacyControl`). Without
consent, both return undefined for the ID. The server sees the consent only
when the web SDK has `crossSubdomainCookies` on. Without it, the server sets
nothing, and the web SDK stores the ID itself after `setConsent(true)`.

```js
app.use((req, res, next) => {
  req.anonymousId = ensureAnonymousId(req, res, {
    domain: 'example.com',
    requireConsent: true,
    publishableKey: process.env.MANALENS_PUBLISHABLE_KEY,
  });
  next();
});
```

`@manalens/node/cookies` has these helpers and the cookie names without the
rest of the SDK and without Node.js imports, so it runs in edge runtimes too.

Next.js middleware:

```ts
// middleware.ts
import { NextResponse, type NextRequest } from 'next/server';
import { anonymousIdCookie, SDK_COOKIES, ANONYMOUS_ID_MAX_AGE_SECONDS } from '@manalens/node/cookies';

export function middleware(request: NextRequest) {
  const response = NextResponse.next();
  const secure = request.nextUrl.protocol === 'https:';
  const { anonymousId } = anonymousIdCookie({ cookieHeader: request.headers.get('cookie'), secure });
  if (anonymousId) {
    response.cookies.set(SDK_COOKIES.anonymousId, anonymousId, {
      path: '/',
      maxAge: ANONYMOUS_ID_MAX_AGE_SECONDS,
      sameSite: 'lax',
      secure,
      httpOnly: false,
      // domain: '.example.com', // to share it with every subdomain
    });
  }
  return response;
}

export const config = { matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'] };
```

Express:

```js
import express from 'express';
import { ensureAnonymousId } from '@manalens/node';

const app = express();
app.set('trust proxy', true); // behind a proxy or a load balancer, so req.secure is right
app.use((req, res, next) => {
  req.anonymousId = ensureAnonymousId(req, res, { domain: 'example.com' });
  next();
});
```

Limits:

- It must run on the server that serves your site's pages. Safari 16.4 and
  later also cap a server cookie when the responding server's IP address is
  not the site's.
- A static host (no server code) cannot set it. events.manalens.dev cannot
  set it either: it is another site.
- Do not set it on a response that a shared cache (a CDN) stores: every
  visitor of that cached page would get the same ID.

## Verify Steam ownership

`link()` links the Steam account of a player with a Steam ticket. The game
makes the ticket with `GetAuthTicketForWebApi("manalens")` and sends you the
ticket bytes. Manalens checks the ticket with Steam and reads which of your
apps the account owns.

```ts
const result = await analytics.link({ provider: 'steam', ticket: ticketHex, anonymousId: installId, userId: 'player_123' });
if (!result.linked) console.warn('Steam link failed', result.status, result.code);
```

- It posts once to `<apiEndpoint>/v0/link`. `apiEndpoint` defaults to the
  `endpoint` with an `events.` host changed to `api.`.
- Server mode sends the secret key and may send `userId`. App mode sends the
  publishable key and its own anonymous ID, and never sends `userId`.
- A refusal is not sent again. After a `429` with `Retry-After` (up to 60 s),
  it tries once more. It returns `{ linked, status, code? }` and never throws
  for an HTTP or network error. A bad call throws.

See [Steam ownership](https://docs.manalens.dev/features/steam-ownership) and
the [Link API](https://docs.manalens.dev/api/link).

Full guide: [docs.manalens.dev/sdks/node](https://docs.manalens.dev/sdks/node).

## Install

```sh
npm install @manalens/node
```

## Develop

From the repository root (a pnpm workspace):

```bash
pnpm --filter @manalens/node build      # dist/esm and dist/cjs
pnpm --filter @manalens/node typecheck
pnpm --filter @manalens/node test       # builds, then runs test/*.test.mjs against dist/esm
```

The tests use a mocked `fetch` and no network. `test/fixtures/collector-contract.json`
is the collector contract: the request bodies the SDK must send, the app enums,
the key format and the property limits. The Manalens collector repository keeps
the same file and checks it against the collector schemas, so change both
copies together.

## Releasing

Releases use Changesets. See [RELEASING.md](https://github.com/manalens/manalens-js/blob/main/RELEASING.md).
The tag of a Node SDK release is `node-vX.Y.Z`.

## Layout

- `src/Manalens.ts`: client, key and mode checks, event envelope.
- `src/queue/EventQueue.ts`: batching, flush timer, retries.
- `src/utils/keys.ts`: the key format of the collector (prefixes, CRC32 checksum). The contract test checks it.
- `src/validators/`: the collector's rules, so a bad event is dropped and never fails a batch.
