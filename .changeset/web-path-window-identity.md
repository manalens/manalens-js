---
"@manalens/web": patch
---

The page path hides each token after a word such as `reset` or `verify`, not only the next segment (`/reset/MQ/:id`, `/email/verify/1/:id`). In an installed app, a consent withdrawn in one window also deletes the user ID that another window keeps.
