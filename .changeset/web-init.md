---
"@manalens/web": minor
---

Breaking: `createAnalytics()` is replaced by `init()`. `init()` returns the same instance when it is called again (React strict mode, hot reload), until `destroy()` or `shutdown()`. The `endpoint` option and the snippet's `data-endpoint` are now optional and default to `https://events.manalens.dev` (exported as `DEFAULT_ENDPOINT`). Set them only for a proxy or a local collector. To migrate, replace `createAnalytics({ publishableKey, endpoint })` with `init({ publishableKey })`. The README has new "Verify the integration" and "Content Security Policy" sections.
