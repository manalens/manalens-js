---
"@manalens/web": minor
---

`getCrossDomainUrl()` now puts a new random link code in `mn_aid`, not the anonymous ID, and sends one `alias` event with `link_id`. Only the first browser that opens a link joins the player, so a shared link no longer joins other players. Calls in the same 60 seconds share one code. The website SDK reads both forms.
