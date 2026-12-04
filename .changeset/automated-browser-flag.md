---
"@manalens/web": minor
---

Detect automated browsers (navigator.webdriver from Selenium, Puppeteer or Playwright, PhantomJS, Nightmare, Cypress) and send their events with `context.automation: 'detected'`, so the ingestion API drops them as bots. The new `allowAutomation` option (`data-allow-automation="true"` on the snippet) sends `'allowed'` instead, which keeps the events of your own end-to-end tests, even with a HeadlessChrome user agent. Needs the matching ingestion API release (manalens P-2976), which accepts the new field.
