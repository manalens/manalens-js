---
"@manalens/node": minor
---

Know the web SDK's saved consent cookie. New export `consentCookieName(publishableKey)` gives the per-project name `mn_<hash>_consent` (also in `@manalens/node/cookies`). `ensureAnonymousId()` and `anonymousIdCookie()` take `requireConsent` and `publishableKey`: for a site in consent mode, the anonymous ID cookie is then made or refreshed only with the project's saved consent, and not with Global Privacy Control on (`Sec-GPC: 1`).
