---
'@manalens/web': patch
---

The page path hides email addresses: a path segment with an email address becomes `:id` (`/profile/name@example.com` is sent as `/profile/:id`). `link()` and the itch.io link refuse a redirect, so a Steam ticket or an itch.io key goes only to your endpoint.
