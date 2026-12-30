// A room's own modules, import map and sheet in a real browser, with nothing of the app started: for what only an engine can
// answer (PDF.js, layout, pointers, IndexedDB). skip: no Playwright here. No request leaves the machine.
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const chromium = [import.meta.url, join(process.execPath, '../../lib/node_modules/')].map((from) => { try { return createRequire(from)('playwright').chromium; } catch { return null; } }).find((c) => c && existsSync(c.executablePath()));
export const skip = !chromium && 'no Playwright here';
const TYPES = { '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.wasm': 'application/wasm' };
const at = (p) => fileURLToPath(new URL('../1502' + p, import.meta.url));
// a room's page without its first script, which only sends one on to the new address (sync-research.py redirect_tag)
export const stays = (html) => html.replace(/(<meta charset="utf-8">\n)<script>function go\(\).*?<\/script>\n/s, '$1');

export async function roomPage(t, { width = 390, height = 820 } = {}) {
  const browser = await chromium.launch(); t.after(() => browser.close());
  const c = await browser.newContext({ viewport: { width, height }, hasTouch: width < 500, serviceWorkers: 'block' }), p = await c.newPage();
  p.setDefaultTimeout(8000); p.wrong = []; p.on('pageerror', (e) => p.wrong.push(String(e)));
  await c.route('**/*', (r) => {
    const u = new URL(r.request().url()), f = at(u.pathname);
    if (u.hostname !== 'localhost') return r.abort();
    if (u.pathname === '/') return r.fulfill({ contentType: 'text/html', body: stays(readFileSync(at('/index.html'), 'utf8')).split('</script>', 1)[0] + '</script><link rel="stylesheet" href="app.css"></head><body></body>' });
    return r.fulfill(existsSync(f) ? { body: readFileSync(f), contentType: TYPES[extname(f)] || 'application/octet-stream' } : { status: 404, body: '' });
  });
  await p.goto('http://localhost/');
  return p;
}
