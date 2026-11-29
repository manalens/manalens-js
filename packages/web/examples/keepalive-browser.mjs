// Real-browser check of the keepalive send on pagehide (P-2909). Not part of
// `pnpm test`: it needs Playwright and its browsers, which this repository
// does not install (no dependencies). Run it after `pnpm build`:
//
//   PLAYWRIGHT_MODULE=/path/to/node_modules/playwright/index.mjs node examples/keepalive-browser.mjs [chromium|firefox|webkit ...]
//
// A mock collector on :4789 answers each POST after COLLECTOR_DELAY_MS. The
// page tracks one event and goes to another page while the keepalive request
// of its pagehide send is in flight; then the browser goes back (a restore
// from the back/forward cache, when the browser keeps the page). The check
// counts the POSTs that carry the event's message_id: a request that rejects
// in the page after pagehide must not be sent again, so the answer is 1.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = dirname(fileURLToPath(import.meta.url));
const PORT = 4789;
const COLLECTOR_DELAY_MS = Number(process.env.COLLECTOR_DELAY_MS ?? 1500);
const posts = [];
const page = (title, body) => `<!doctype html><html><head><meta charset="utf-8"><title>${title}</title></head><body>${body}</body></html>`;
const pageA = page('A', `<a id="next" href="/b">Next</a>
<script src="/snippet.global.js" data-publishable-key="mana_pk_example" data-endpoint="http://localhost:${PORT}" data-auto-pageviews="false" data-debug="true"></script>
<script>window.__sdk = window.manalens;</script>`);
const pageB = page('B', '<p>Page B</p>');
const server = createServer(async (request, response) => {
  response.setHeader('access-control-allow-origin', '*');
  response.setHeader('access-control-allow-headers', 'content-type,x-publishable-key');
  response.setHeader('access-control-allow-methods', 'POST,OPTIONS');
  if (request.method === 'OPTIONS') { response.writeHead(204).end(); return; }
  if (request.url === '/v0/events' && request.method === 'POST') {
    let body = '';
    for await (const chunk of request) body += chunk;
    posts.push(JSON.parse(body).events.map(event => event.message_id));
    setTimeout(() => response.writeHead(202, { 'content-type': 'application/json' }).end(JSON.stringify({ accepted: 1, rejected: 0, errors: [] })), COLLECTOR_DELAY_MS);
    return;
  }
  if (request.url === '/snippet.global.js') { response.writeHead(200, { 'content-type': 'text/javascript' }).end(await readFile(join(root, '../dist/snippet.global.js'))); return; }
  if (request.url === '/') { response.writeHead(200, { 'content-type': 'text/html' }).end(pageA); return; }
  if (request.url === '/b') { response.writeHead(200, { 'content-type': 'text/html' }).end(pageB); return; }
  response.writeHead(404).end();
});
await new Promise(resolve => server.listen(PORT, resolve));

const playwright = await import(process.env.PLAYWRIGHT_MODULE ?? 'playwright');
const names = process.argv.slice(2).length ? process.argv.slice(2) : ['chromium'];
let failed = false;
for (const name of names) {
  posts.length = 0;
  let browser;
  try { browser = await playwright[name].launch(); } catch (error) { console.log(`${name}: not installed (${String(error.message).split('\n')[0]})`); continue; }
  const context = await browser.newContext();
  const tab = await context.newPage();
  const logs = [];
  tab.on('console', message => logs.push(`${message.type()}: ${message.text()}`));
  await tab.goto(`http://localhost:${PORT}/`);
  await tab.waitForFunction(() => window.__sdk);
  // A keepalive send in flight as the page goes away (the hidden-page send, or a send that a click started):
  // the page leaves in the same task, so pagehide and visibilitychange come while the request waits.
  const messageId = await tab.evaluate(() => {
    window.__sdk.track('keepalive_check');
    const id = window.__sdk.pending?.at?.(-1)?.message_id ?? null;
    void window.__sdk.flush(true);
    document.getElementById('next').click();
    return id;
  });
  await tab.waitForURL(`http://localhost:${PORT}/b`);
  await tab.waitForTimeout(COLLECTOR_DELAY_MS + 500);
  await tab.goBack();
  await tab.waitForTimeout(COLLECTOR_DELAY_MS * 2 + 1000);
  // Another event after the restore: its send carries the old batch too when the old batch was requeued.
  await tab.evaluate(() => window.__sdk?.track('after_restore')).catch(() => undefined);
  await tab.evaluate(() => window.__sdk?.flush()).catch(() => undefined);
  await tab.waitForTimeout(COLLECTOR_DELAY_MS + 1000);
  const carrying = messageId ? posts.filter(ids => ids.includes(messageId)).length : posts.filter(ids => ids.length).length;
  console.log(`${name}: ${posts.length} POST(s); ${carrying} carry the keepalive_check event (message_id ${messageId ?? 'unknown'})`);
  if (process.env.VERBOSE) console.log(logs.join('\n'));
  if (carrying !== 1) failed = true;
  await browser.close();
}
server.close();
process.exitCode = failed ? 1 : 0;
