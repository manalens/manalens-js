---
"@manalens/node": minor
---

App mode sends device details, like the other Manalens SDKs. The SDK reads `context.system` once when you make the client: `os_version`, `cpu`, `cpu_arch`, `cpu_cores` and `memory_mb`. Each app event has `context.utc_offset`, the clock's offset from UTC in minutes. The new `screen` option sends `context.screen` (in Electron, from `screen.getPrimaryDisplay()`). The `app` option accepts `store_app_id` (the Steam App ID) and `engine_version`. A bad `store_app_id` is dropped with one warning, and the event is kept. Breaking: `context.library_name` is `Manalens Node SDK` in both modes, not `@manalens/node`.
