import { Analytics } from './index';
import { appInfoFromDataset } from './app';
import type { AnalyticsOptions } from './types';

declare global {
  interface Window { manalens?: Analytics; }
}

if (typeof document !== 'undefined') {
  const script = document.currentScript as HTMLScriptElement | null;
  const publishableKey = script?.dataset.publishableKey;
  const endpoint = script?.dataset.endpoint;
  if (publishableKey && endpoint) {
    window.manalens = new Analytics({
      publishableKey,
      endpoint,
      // data-api-endpoint: the API base URL of link(), when it is not the endpoint with events. changed to api.
      ...(script?.dataset.apiEndpoint ? { apiEndpoint: script.dataset.apiEndpoint } : {}),
      crossSubdomainCookies: script?.dataset.crossSubdomain !== 'false',
      requireConsent: script?.dataset.requireConsent === 'true',
      // data-auto-pageviews="false": no automatic page views; call page() yourself.
      autoPageviews: script?.dataset.autoPageviews !== 'false',
      // data-store-clicks="false": no store_click events for clicks on Steam store links.
      storeClicks: script?.dataset.storeClicks !== 'false',
      // data-debug="true": console logs at every level.
      ...(script?.dataset.debug === 'true' ? { logger: { enabled: true } } : {}),
      // data-app-platform, data-app-storefront, data-app-version, data-app-build, data-app-engine, data-app-device
      app: appInfoFromDataset(script?.dataset ?? {}) as AnalyticsOptions['app'],
      // data-game="true": game mode (needs data-app-platform). data-persist-queue="true" or "false".
      game: script?.dataset.game === 'true',
      // data-store-app-id="480": the Steam App ID of this build, in game mode (P-2905).
      ...(script?.dataset.storeAppId ? { storeAppId: script.dataset.storeAppId } : {}),
      ...(script?.dataset.persistQueue === 'true' || script?.dataset.persistQueue === 'false' ? { persistQueue: script.dataset.persistQueue === 'true' } : {}),
      // data-hang-threshold-ms="0" turns hang detection off; a number of milliseconds changes the limit.
      ...(script?.dataset.hangThresholdMs !== undefined && script.dataset.hangThresholdMs !== '' && Number.isFinite(Number(script.dataset.hangThresholdMs)) ? { hangThresholdMs: Number(script.dataset.hangThresholdMs) } : {}),
    });
    // The snippet form of the ready option: listen on window for this event.
    if (typeof CustomEvent === 'function') window.dispatchEvent(new CustomEvent('manalens:ready', { detail: window.manalens }));
  }
}
