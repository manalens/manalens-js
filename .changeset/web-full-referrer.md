---
"@manalens/web": minor
---

The referrer is the full URL of the page that linked to the site, with its query and fragment. The SDK cleans them like the page URL: it removes values that look secret, campaign parameters, and `tracking.excludeQueryParams`. Each identifier segment of the path still becomes `:id`.
