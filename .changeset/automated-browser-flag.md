---
"@manalens/web": minor
---

Detect automated browsers (navigator.webdriver from Selenium, Puppeteer or Playwright, PhantomJS, Nightmare, Cypress) and send their events with `context.automation: true`. The ingestion API labels them as bots, so reports leave them out and the Device: bot filter shows them. Needs the matching ingestion API release (manalens P-2976), which accepts the new field.
