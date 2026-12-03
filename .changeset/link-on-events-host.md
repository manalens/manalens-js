---
'@manalens/web': minor
---

`link()` now posts to the `endpoint` by default (`https://events.manalens.dev/v0/link`), not to `https://api.manalens.dev` (Manalens P-2979). The ingest host passes the link to the API and returns its answer, so a page needs only `events.manalens.dev` in its Content Security Policy. Set `apiEndpoint` (snippet: `data-api-endpoint`) to keep the old host. With a reverse proxy as the `endpoint`, set `apiEndpoint: 'https://events.manalens.dev'`, so the link limit per IP address counts players, not your proxy. Needs the Manalens gateway that forwards `POST /v0/link`.
