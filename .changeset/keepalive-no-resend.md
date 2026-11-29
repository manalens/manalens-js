---
'@manalens/web': patch
---

A keepalive send that fails after `pagehide` is no longer sent again from memory (P-2909). The page is going away, so the fetch promise rejects although the browser keeps the request, and the collector most often has it. Before, the hidden-page send or a restore from the back/forward cache sent the same events again with the same message_ids. With `persistQueue`, the stored copy stays, and the next load sends it if the collector never accepted it.
