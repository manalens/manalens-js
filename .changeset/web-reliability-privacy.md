---
"@manalens/web": minor
---

Privacy and reliability fixes:

- `setConsent(false)` now reaches other open tabs, and your other subdomains when `crossSubdomainCookies` is on. The saved consent becomes `0`.
- A UTM or `ref` value that holds an email address, a SteamID, or a secret key is not sent.
- In the page path, a token after a word such as `reset` or `verify` becomes `:id`.
- An event with a circular object or a BigInt is dropped alone. Before, it stopped every later send.
- A queued event is a copy. A later change of the object that you passed does not change the event.
- A very long URL value does not block the page.
- An opt-out from another subdomain deletes the stored events of this one. An opt-out during the start does not bring stored events back.
- Captured errors hide a password in JSON text inside a JSON string.
- The snippet ignores a page element with the name `currentScript`.
