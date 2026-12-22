---
"@manalens/node": patch
---

A `NaN` option, such as `retryCount`, uses its default. Before, a `NaN` `retryCount` retried without end. A queued event is a copy, so a later change of the object that you passed does not change the event.
