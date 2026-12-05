---
"@manalens/web": minor
---

The referrer keeps the path of the page that linked to the site, for example `https://www.reddit.com/r/IndieDev/comments/:id/my_game`. The SDK removes the query, the fragment, and the trailing slash. Each identifier segment of the path becomes `:id`. The browser sends only the origin when the linking page sets a strict `Referrer-Policy`, and that policy is the default.
