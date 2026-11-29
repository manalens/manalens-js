---
'@manalens/web': minor
---

Breaking: the `storeAppId` option is replaced by `app.store_app_id` (P-2905). The Steam App ID of the build is now a normal optional field of the `app` object, like `build` or `storefront`: `app: { platform: 'web', storefront: 'steam', store_app_id: '4001' }`. It is sent in website mode too. A whole number such as `480` becomes `"480"`. A bad value (not 1 to 10 digits) is dropped with one console warning; the other `app` fields and the events are kept, as the collector does. The snippet attribute `data-store-app-id` is replaced by `data-app-store-app-id`. The `storeAppId` option, its game-mode warning, and the refusal of an `app` object with `store_app_id` are removed.
