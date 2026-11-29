---
"@manalens/web": minor
---

`store_click`: the SDK sends this event when a visitor clicks a link to a Steam store page (`store.steampowered.com/app/<id>`, `s.team/a/<id>`, `steam://store/<id>`), with `store` (`steam`), `app_id`, and `url` (only UTM parameters kept, at most 512 characters). It goes at once in a keepalive request, so it arrives also when the click leaves the page. On by default; `storeClicks: false` or `data-store-clicks="false"` turns it off.
