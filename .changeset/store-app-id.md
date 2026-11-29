---
'@manalens/web': minor
---

New `storeAppId` option (snippet: `data-store-app-id`, P-2905): in game mode, every event carries the Steam App ID of the build as `context.app.store_app_id`. Set the demo's own App ID in the demo build and the base game's App ID in the full game, so Manalens can count the demo players who later open the full game. 1 to 10 digits; any other value is dropped with a warning.
