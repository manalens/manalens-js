---
"@manalens/web": minor
---

Breaking: the handoff link is now cross-domain tracking. `getHandoffUrl` is renamed `getCrossDomainUrl`. The parameter is `mana_aid=<anonymous id>`, with no timestamp. The website sends an `alias` track event with `previous_id` instead of `identity_handoff`. The browser keeps its own anonymous ID. The game SDKs use the same names: `get_cross_domain_url()` in Godot, `GetCrossDomainUrl()` in Unity and Unreal.
