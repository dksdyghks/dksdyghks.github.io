// The app's parts take each other in, and the browser runs first whichever arrives first. Whichever that is, the app comes up:
// a part that calls another while it is itself being taken in must find it there (after the PIN the screen stayed empty when
// app-memo-store.js was the first).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const RUN = `
import { browserDefaults } from ${JSON.stringify(new URL('lib-module-harness.mjs', import.meta.url).href)};
const [here, first, taken] = process.argv.slice(1), quiet = () => {};
const node = () => new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => '' : k === 'then' ? undefined : k === Symbol.iterator ? [][Symbol.iterator].bind([]) : node()), set: () => true, apply: () => node(), construct: () => node() });
const d = browserDefaults(); Object.assign(d.document, { createElement: node, createElementNS: node, createRange: node, fonts: node() });
for (const [k, v] of Object.entries({ ...d, indexedDB: { open: () => ({}) }, requestAnimationFrame: () => 0, SHELF: {}, visualViewport: null, devicePixelRatio: 1,
  ...Object.fromEntries(['ResizeObserver', 'IntersectionObserver', 'MutationObserver', 'HTMLElement', 'Element', 'Node', 'DOMParser', 'Highlight', 'CSSStyleSheet'].map((k) => [k, class { observe() {} disconnect() {} }])) })) Object.defineProperty(globalThis, k, { value: v, configurable: true, writable: true });
process.on('unhandledRejection', quiet);
await import(new URL('app.js', here).href);
try { const m = await import(new URL(first, here).href); for (const n of taken.split(', ')) if (n && m[n] === undefined) console.log('no ' + n); } catch (e) { console.log(String(e.stack).split('\\n').slice(0, 3).join(' ')); }
process.exit(0);`;
const run = (here, first, taken = '') => new Promise((ok) => execFile(process.execPath, ['--input-type=module', '-e', RUN, here.href, first, taken], { cwd: fileURLToPath(here), timeout: 60e3 }, (e, out, err) => ok(e ? String(err).slice(0, 400) : out)));

for (const dir of ['site/shelf/', '../1502/', '../0608/']) {
  const here = new URL(dir, import.meta.url);
  test(dir + ' whichever part is the first to arrive, the app comes up, and finds in it what it takes of it', async () => {
    const app = readFileSync(new URL('app.js', here), 'utf8'), rest = app.slice(app.indexOf('function loadRest'), app.indexOf('return restP'));
    const parts = [...rest.matchAll(/import\('\.\/(app-[\w-]+\.js|reader\.js)'\)(?:\.then\(\(m\) => { \({ (.+?) } = m)?/g)].map((m) => m.slice(1));
    assert.ok(parts.length > 20 && parts.filter((p) => p[1]).length > 10);
    const fell = {}, wait = [...parts];
    await Promise.all(Array.from({ length: 4 }, async () => { for (let f = wait.shift(); f; f = wait.shift()) { const said = await run(here, ...f); if (said) fell[f[0]] = said; } }));
    assert.deepEqual(fell, {});
  });
}
