// A room's service worker (1502/sw.js, 0608/sw.js) run in node against the room's real files: an in-memory Cache Storage
// (exact and ignoreSearch matches, as the browser's), a network that serves the repository and can be changed or cut, and
// the install / activate / fetch events. Used by test-offline*.mjs and test-module-update.mjs.
import { readFileSync, existsSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';

export const ORIGIN = 'https://reader.test';
export const file = (p) => readFileSync(new URL('../' + p, import.meta.url));
export const digest = (b) => createHash('sha256').update(b).digest('hex').slice(0, 10);
export const release = (room) => JSON.parse(file(room + '/release.json'));
const TYPES = { '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.html': 'text/html', '.json': 'application/json', '.png': 'image/png' };
const type = (p) => TYPES[(/\.[a-z]+$/.exec(p) || [''])[0]] || 'application/octet-stream';

class Cache {
  constructor() { this.m = new Map(); }
  key(r) { return typeof r === 'string' ? r : r.url; }
  async match(r, o = {}) { return (await this.matchAll(r, o))[0]; }
  async matchAll(r, { ignoreSearch } = {}) {
    const u = this.key(r), bare = (x) => x.split('?')[0];
    return [...this.m].filter(([k]) => (ignoreSearch ? bare(k) === bare(u) : k === u)).map(([, v]) => v.clone());
  }
  async put(r, res) { this.m.set(this.key(r), res.clone()); }
  async delete(r) { return this.m.delete(this.key(r)); }
  async keys() { return [...this.m.keys()].map((url) => ({ url })); }
}

// serve(url, init) may answer a request itself (a Response, a promise, or a throw); else the repository's file
export function worker(room, { serve, tabs = [ORIGIN + '/' + room + '/'], version, stores = new Map(), clock = 1 } = {}) {
  const root = ORIGIN + '/' + room + '/';
  const rel = version || release(room).v;
  const listeners = {}, requests = [], background = [], delays = [], told = [];
  const self = {
    location: new URL(root + 'sw.js?v=' + rel), navigator: { onLine: true },
    addEventListener(t, f) { listeners[t] = f; }, skipWaiting() { self.ready = true; },
    clients: { async claim() { self.claimed = true; }, async matchAll() { return tabs.map((url) => ({ url })); }, async get(id) { return id && { postMessage(m) { told.push(m); } }; } },
  };
  let offline = false;
  async function fetch(input, init = {}) {
    const url = input.url || input;
    requests.push({ url, cache: init.cache || input.cache });
    if (offline) throw new TypeError('offline');
    const own = serve && await serve(url, init);
    if (own) return own;
    let p = new URL(url).pathname.slice(1);
    if (p.endsWith('/')) p += 'index.html';
    const at = new URL('../' + p, import.meta.url);
    if (!existsSync(at) || statSync(at).isDirectory()) return new Response('<html>not found</html>', { status: 404, headers: { 'content-type': 'text/html' } });
    return new Response(readFileSync(at), { status: 200, headers: { 'content-type': type(p) } });
  }
  const caches = {
    async open(n) { if (!stores.has(n)) stores.set(n, new Cache()); return stores.get(n); },
    async match(u, { cacheName } = {}) { for (const c of cacheName ? [stores.get(cacheName)] : stores.values()) { const r = await c?.match(u); if (r) return r; } },
    async has(n) { return stores.has(n); }, async delete(n) { return stores.delete(n); }, async keys() { return [...stores.keys()]; },
  };
  const timer = (fn, ms) => { delays.push(ms); return setTimeout(fn, ms / clock); };
  Function('self', 'fetch', 'caches', 'setTimeout', file(room + '/sw.js').toString())(self, fetch, caches, timer);
  const run = (t) => { let p; listeners[t]({ waitUntil(w) { p = w; } }); return p; };
  return {
    root, self, stores, requests, delays, rel, told,
    cache: (name) => stores.get(name),
    app: () => stores.get((room === '1502' ? 'shelf' : 'shelf' + room) + '-app-' + rel),
    prefix: room === '1502' ? 'shelf' : 'shelf' + room,
    install: () => run('install'), activate: () => run('activate'),
    offline(on = true) { offline = on; self.navigator.onLine = !on; },
    // a request from a page: the worker's answer (a promise), or undefined when it leaves the request to the network
    open(url, { mode = 'cors', cache = 'default' } = {}) {
      let reply;
      listeners.fetch({ request: { url, method: 'GET', mode, cache }, resultingClientId: mode === 'navigate' ? 'page' : '', respondWith(p) { reply = p; }, waitUntil(p) { background.push(p); } });
      return reply;
    },
    // a form with these files posted to it (the manifest's share_target, or any web page's); null: one that does not come whole
    post(url, files, { referrer = '', headers = {} } = {}) {
      let reply; const form = new FormData(); for (const f of files || []) form.append('pdf', f);
      listeners.fetch({ request: { url, method: 'POST', mode: 'navigate', referrer, headers: new Headers(headers), formData: async () => files ? form : Promise.reject(new TypeError('cut')) }, respondWith(p) { reply = p; }, waitUntil() {} });
      return reply;
    },
    settle: () => Promise.all(background.splice(0)),
  };
}
// a saved cache with these [url, Response] entries, as an earlier worker left it
export function saved(entries) { const c = new Cache(); for (const [k, v] of entries) c.m.set(k, v); return c; }
export const bytes = async (r) => Buffer.from(await (await r).clone().arrayBuffer());
// the files of a release its service worker leaves to the network (sw.js UNSAVED)
export const UNSAVED = ['write.js', 'icon.svg', 'icon-512.png', 'icon-maskable-512.png'];
