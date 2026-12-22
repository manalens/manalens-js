import { init } from './index';
import { appInfoFromDataset } from './app';
import type { AnalyticsOptions } from './types';

declare global {
  interface Window { manalens?: ReturnType<typeof init>; }
}

if (typeof document !== 'undefined') {
  // An element named `currentScript` (`<img name="currentScript">`) can replace document.currentScript: use a real script only.
  const current = document.currentScript as HTMLScriptElement | null;
  const script = typeof current?.tagName === 'string' && current.tagName.toUpperCase() === 'SCRIPT' ? current : null;
  const publishableKey = script?.dataset.publishableKey;
  const endpoint = script?.dataset.endpoint;
  if (publishableKey) {
    window.manalens = init({
      publishableKey,
      // data-endpoint: only for a proxy or a local collector. Default: https://events.manalens.dev
      ...(endpoint ? { endpoint } : {}),
      // data-api-endpoint: the base URL of link(), when it is not the endpoint.
      ...(script?.dataset.apiEndpoint ? { apiEndpoint: script.dataset.apiEndpoint } : {}),
      // data-itch-link="false": no automatic itch.io link; linkItch() still works.
      ...(script?.dataset.itchLink === 'false' ? { itchLink: false } : {}),
      crossSubdomainCookies: script?.dataset.crossSubdomain !== 'false',
      // data-server-cookie="true": the site's server sets mn_anonymous_id; the SDK only reads it.
      serverCookie: script?.dataset.serverCookie === 'true',
      requireConsent: script?.dataset.requireConsent === 'true',
      // data-allow-automation="true": keep events from automated browsers (your own end-to-end tests only).
      ...(script?.dataset.allowAutomation === 'true' ? { allowAutomation: true } : {}),
      // data-auto-pageviews="false": no automatic page views; call page() yourself.
      autoPageviews: script?.dataset.autoPageviews !== 'false',
      // data-store-clicks="false": no store_click events for clicks on store page links.
      storeClicks: script?.dataset.storeClicks !== 'false',
      // data-outbound-clicks="false": no outbound_click events for clicks on links to other sites.
      outboundClicks: script?.dataset.outboundClicks !== 'false',
      // data-debug="true": console logs at every level.
      ...(script?.dataset.debug === 'true' ? { logger: { enabled: true } } : {}),
      // data-app-platform, data-app-storefront, data-app-version, data-app-build, data-app-engine, data-app-device, data-app-store-app-id
      app: appInfoFromDataset(script?.dataset ?? {}) as AnalyticsOptions['app'],
      // data-game="true": game mode (needs data-app-platform). data-persist-queue="true" or "false".
      game: script?.dataset.game === 'true',
      ...(script?.dataset.persistQueue === 'true' || script?.dataset.persistQueue === 'false' ? { persistQueue: script.dataset.persistQueue === 'true' } : {}),
      // data-hang-threshold-ms="0" turns hang detection off; a number of milliseconds changes the limit.
      ...(script?.dataset.hangThresholdMs !== undefined && script.dataset.hangThresholdMs !== '' && Number.isFinite(Number(script.dataset.hangThresholdMs)) ? { hangThresholdMs: Number(script.dataset.hangThresholdMs) } : {}),
    });
    // The snippet form of the ready option: listen on window for this event.
    if (typeof CustomEvent === 'function') window.dispatchEvent(new CustomEvent('manalens:ready', { detail: window.manalens }));
  }
}
