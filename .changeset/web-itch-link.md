---
"@manalens/web": minor
---

The SDK links the itch.io account of the player once per launch (P-2856). It reads the key that the itch.io app gives the game: `window.Itch.env.ITCHIO_API_KEY` in an HTML5 game, or `process.env.ITCHIO_API_KEY` in an Electron or NW.js game. The link goes out only after consent and after the collector accepts the first event batch, so Manalens counts the itch.io revenue of the buyer. The SDK never stores or logs the key. The new `itchLink` option (default `true`, snippet `data-itch-link="false"`) turns it off. The new `linkItch(key?)` method links with a key that you pass.
