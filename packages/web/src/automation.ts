/**
 * An automated browser: WebDriver (Selenium, Puppeteer, Playwright set
 * navigator.webdriver), PhantomJS, Nightmare or Cypress. These run the SDK
 * and often send a normal Chrome user agent, so the user agent alone misses
 * them. The same checks as Plausible's tracker and PostHog's SDK.
 *
 * Events are still sent, with `context.automation: true`; the ingestion API
 * labels them device `bot`, so reports leave them out and the Device: bot
 * filter shows them (manalens P-2976). A customer's own end-to-end tests
 * therefore still see their events arrive.
 */
export function automatedBrowser(): boolean {
  try {
    if (typeof navigator !== 'undefined' && (navigator as Navigator & { webdriver?: boolean }).webdriver === true) return true;
    if (typeof window === 'undefined') return false;
    const w = window as unknown as Record<string, unknown>;
    return Boolean(w._phantom || w.callPhantom || w.__nightmare || w.Cypress);
  } catch {
    return false;
  }
}
