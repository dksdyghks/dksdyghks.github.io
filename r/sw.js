/* 연구실: made by make_rooms.py from shelf/sw.js — its own cache names (shelfr-…). */
/* 책장 service worker: once opened online, the app itself also starts with no connection.
   - release.json (written by _src/sync-research.py) lists each file of the release with the SHA-256 of its content (10 hex
     digits); the page registers sw.js?v=<release>. Install saves those files (but UNSAVED), each checked against its hash (the
     same bytes saved for an earlier release are reused: only changed files are fetched), then the page: a saved release
     with its page is whole. A file that does not match (a deploy landing meanwhile, a cut download, a portal's page) fails
     the install; the installed release keeps working and the next visit tries again.
   - The page is the saved one, always and at once, and a newer release is looked for behind it: the open page registers its
     worker, which saves it whole for the next start. A page taken from the network before its parts are all here would start,
     on a weak line, with none of them.
   - Modules and styles are addressed by content (?v=<hash>; the entry app.js by the release, as <html data-v>): an
     address is served from any saved release, else from the network when the bytes are that file's, so one page never
     runs two releases' modules.
   - The PDF engine (vendor/…) and its maps never change under a given path: saved once, served from the copy.
   - Nothing else is saved: not the 책장 server (another origin), not a paper, not a file outside the release. */
'use strict';
const REL = new URL(self.location.href).searchParams.get('v') || 'dev';
const APP = 'shelfr-app-' + REL;
const VENDOR = 'shelfr-vendor';
const FONTS = 'shelfr-fonts';
const WAIT = 4000;
const ROOT = new URL('./', self.location.href).href;
// the indexes 연구실 reads from 연구실 1502호's folder (only these: the rest of /1502/ is never this worker's)
const DATA = ["prec/", "precq/", "hjq/", "kci/", "kciq/", "lawhist/", "lead/", "lawidx.json", "rulesidx.json"].map((p) => new URL('../1502/' + p, self.location.href).href);
// the name indexes refreshed every week outside the release: saved when valid, never required
const INDEXES = ['../1502/lawidx.json', '../1502/rulesidx.json'];
// what a page never asks for offline: 다듬기 while it is turned off (app.js WRITE_ON), and the icons the system takes
// through the manifest as it installs the app
const UNSAVED = /^(?:write\.js\?|icon(?!-192)[\w-]*\.)/;
const saves = (files) => Object.entries(files).filter(([path]) => !UNSAVED.test(path));
const VENDOR_CORE = ['../1502/vendor/pdfjs-4.10.38/pdf.min.js', '../1502/vendor/pdfjs-4.10.38/pdf.worker.min.js', '../1502/vendor/pdf-lib-1.17.1/pdf-lib.esm.min.js'];
// A single altered mapping can silently change the digits in a legal citation. The common Korean maps are warmed first;
// the others serve vertical text, legacy Korean and Japanese PDFs, the two fonts check marks and mathematical symbols.
const primaryMaps = [
  ['UniKS-UCS2-H', 25783, 'a1081396ab4adb6f4a5b6c15f896963c244c1c9bcb65ce5616d06096a1b9811c'],
  ['UniKS-UTF16-H', 26327, '42d35b396286499dfae1737a07adb3a64500df37b426580bfb1d3ea872938519'],
  ['Adobe-Korea1-UCS2', 23293, '857b723088be97255053562bfa41bd1075a7f7910d3bab59a0645c8bbc7060ff'],
  ['KSCms-UHC-H', 2787, '5b70d8f6a4fa9e2283dc649f0ff95d906d56efbee50a20e8d2faec3a8fed078e'],
  ['KSC-EUC-H', 1848, '6784e16dbc5861c036c23d3e55f0d4ba0975a3e464da0ee8e49bcfff0be070c4'],
];
const extraMaps = [
  ['KSCms-UHC-V', 166, '1631b531c9a40c8cbe24c2317dba107362e49fa6e18af620414d627c111d570c'],
  ['KSC-EUC-V', 164, 'fdb36bad85e9924823d49db374067988e024cf80fc894711f2c9178951cbbe95'],
  ['UniKS-UTF16-V', 164, '5bdb7390c80dcc136cb47d41dc7460082560969c17322ee739fe3020fb642410'],
  ['UniKS-UCS2-V', 178, '6cab547431958fbdc1d401d06ebd4dd61a73f5509a10f974df32bcbca11a2e43'],
  ['KSCpc-EUC-H', 2024, '709480682c55cedbb0124b9960d78e28febeee0df2e34607d61aac6601647ec7'],
  ['KSCms-UHC-HW-H', 2789, 'a5e6ba22aceb02fdedee11bfb9ed138463d89e85b87810b9f075b469d936f8ec'],
  ['KSC-Johab-H', 16791, '939993d213f68db763bf156217c217ae23af082b91a0eacecf3d11eb4ff8ef8c'],
  ['Adobe-Japan1-UCS2', 40951, '66c5d0dc4964f4093e77b194023f3a0f689324028ec8330e1e1d0570bcba7c2f'],
  ['UniJIS-UCS2-H', 25439, 'ad2352f40870880fbf7f8ee5abadff743fbd025fbf9830b8ada472d1c5e4da0b'],
  ['UniJIS-UTF16-H', 39443, 'f6a89c5688978548c83fcee990e205bc63c74274d5c69b49032a3bd4c49a05ee'],
  ['90ms-RKSJ-H', 721, 'c13e043e85ff715b75bb03801e8fd0fb8f3a75e4a48496faa6baaf92b5b48ba1'],
  ['FoxitSymbol.pfb', 16729, '47967d055530e7357088a08403115425643ec2cdfd6201ba8af0fbd7116c1539'],
  ['FoxitDingbats.pfb', 29513, '845c752392b6c914fb989c75a08b7792b88f542d2499042ef2889f8c814a16ed'],
];
const pdfAsset = (name) => new URL('../1502/vendor/pdfjs-4.10.38/' + (name.endsWith('.pfb') ? 'standard_fonts/' + name : 'cmaps/' + name + '.bcmap'), ROOT).href;
const TEXT_MAPS = new Map([...primaryMaps, ...extraMaps].map(([name, size, hash]) => [pdfAsset(name), { size, hash }]));

const timeout = (ms) => new Promise((_, no) => setTimeout(() => no(new Error('timeout')), ms));
const sha = async (r) => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', await r.clone().arrayBuffer())), (b) => b.toString(16).padStart(2, '0')).join('');
const sum = async (r) => (await sha(r)).slice(0, 10);
// this room's saved releases, newest first (another room's caches are never touched)
const releases = async () => (await caches.keys()).filter((k) => k.startsWith('shelfr-app-')).reverse();
const validMap = async (r, want) => r?.status === 200 && (await r.clone().arrayBuffer()).byteLength === want.size && await sha(r) === want.hash;
const validScript = (r) => r?.status === 200 && r.headers.get('content-length') !== '0' &&
  /^(?:application|text)\/(?:x-)?(?:java|ecma)script(?:\s*;|$)/i.test(r.headers.get('content-type') || '');

// The release of a whole launch page of this room (<html data-v>); a portal's page, the other room's or one cut short has none.
function shell(html) {
  const number = /^\/(\d+)\/$/.exec(new URL(ROOT).pathname)?.[1], titleRoom = /<title>[^<]*연구실\s*(\d+)호/.exec(html)?.[1];
  return (!titleRoom || Number(titleRoom) === Number(number)) && /<\/html>\s*$/i.test(html) &&
    /<html\b[^>]*\bdata-v="([\w-]+)"/.exec(html)?.[1] || null;
}

// One file of the release, exactly the bytes the release lists: from any saved release (under any address), else the network.
async function keep(app, url, want) {
  const exact = await app.match(url);
  if (exact && await sum(exact) === want) return;
  for (const name of await releases()) {
    for (const r of await (await caches.open(name)).matchAll(url, { ignoreSearch: true })) if (await sum(r) === want) return app.put(url, r);
  }
  const r = await fetch(url, { cache: 'no-cache' });
  if (r.status !== 200 || await sum(r) !== want) throw new Error(url.slice(ROOT.length) + ' ' + r.status + ' is not this release');
  await app.put(url, r);
}

// A name index: the network's when whole (1.5 s at most), else the copy an earlier release saved. (lawidx: name → [title, …];
// rulesidx: its build date and tables.) An error page or a cut-off list never replaces a usable one.
async function index(app, url) {
  const whole = (d) => d && typeof d === 'object' && !Array.isArray(d) && Object.keys(d).length > 0 &&
    (typeof d.built === 'string' || Object.values(d).every((l) => Array.isArray(l) && typeof l[0] === 'string'));
  const valid = async (r) => (r?.status === 200 && whole(await r.clone().json()) ? r : null);
  let r = await Promise.race([fetch(url, { cache: 'no-cache' }).then(valid), timeout(1500)]).catch(() => null);
  for (const name of await releases()) r ||= await valid(await caches.match(url, { cacheName: name })).catch(() => null);
  if (r) await app.put(url, r);
}

const warm = (vendor, maps) => Promise.allSettled(maps.map(async ([name]) => {
  const url = pdfAsset(name);
  if (await validMap(await vendor.match(url), TEXT_MAPS.get(url)).catch(() => false)) return;
  const r = await fetch(url, { cache: 'reload' });
  if (await validMap(r, TEXT_MAPS.get(url))) await vendor.put(url, r);
}));

self.addEventListener('install', (event) => event.waitUntil((async () => {
  const list = await fetch(ROOT + 'release.json', { cache: 'no-cache' }), release = await list.clone().json();
  // (another release than the page's — a deploy landed meanwhile — is not saved as this one: the next registration does it)
  if (REL !== 'dev' && release.v !== REL) throw new Error('release ' + release.v + ', not ' + REL);
  const page = await fetch(ROOT, { cache: 'no-cache' });
  if (page.status !== 200 || shell(await page.clone().text()) !== release.v) throw new Error('launch page of another release');
  const app = await caches.open(APP), vendor = await caches.open(VENDOR);
  // A Korean CID paper may be opened offline before PDF.js has asked for its maps: optional, 1.5 s at most, Save-Data respected.
  const maps = Promise.race([warm(vendor, primaryMaps).then(() => self.navigator?.connection?.saveData || warm(vendor, extraMaps)), timeout(1500)]).catch(() => {});
  await Promise.all([
    ...saves(release.files).map(([path, want]) => keep(app, new URL(path, ROOT).href, want)),
    ...INDEXES.map((path) => index(app, new URL(path, ROOT).href).catch(() => {})),
    ...VENDOR_CORE.map(async (path) => {
      const url = new URL(path, ROOT).href;
      if (validScript(await vendor.match(url))) return;
      const r = await fetch(url, { cache: 'no-cache' });
      if (!validScript(r)) throw new Error(path + ' ' + r.status);
      await vendor.put(url, r);
    }),
  ]);
  await maps;
  await app.put(ROOT + 'release.json', list);
  await app.put(ROOT, page);
  self.skipWaiting();
})()));

// Drop other releases' copies; while a tab is open it may be of an earlier release and still import its modules: the newest
// three whole earlier releases stay (one is not enough: a window can stay open over several).
async function prune() {
  const tabs = (await self.clients.matchAll({ type: 'window', includeUncontrolled: true }).catch(() => [])).filter((t) => t.url.startsWith(ROOT));
  let spare = tabs.length ? 3 : 0;
  for (const k of await releases()) {
    if (k === APP) continue;
    if (spare && await caches.match(ROOT, { cacheName: k })) spare--;
    else await caches.delete(k);
  }
}
self.addEventListener('activate', (event) => event.waitUntil(prune().then(() => self.clients.claim())));

// A page of this release has started: put back what is missing from its saved copy (online only).
async function heal() {
  if (!(await caches.has(APP))) return;   // (an older worker still finishing never makes its dropped copy again)
  const app = await caches.open(APP), list = await app.match(ROOT + 'release.json');
  if (!list) return;
  await Promise.all(saves((await list.json()).files).map(async ([path, want]) => {
    const url = new URL(path, ROOT).href;
    if (!(await app.match(url))) await keep(app, url, want).catch(() => {});
  }));
  if (await app.match(ROOT)) return;
  const page = await fetch(ROOT, { cache: 'no-cache' });
  if (page.status === 200 && shell(await page.clone().text()) === REL) await app.put(ROOT, page);
}

// Another release at the site: the open page is told, and registers its worker.
async function newer(client) {
  const page = await fetch(ROOT, { cache: 'no-cache' }), v = page.status === 200 && shell(await page.text());
  if (!v || v === REL) return;
  (await self.clients.get(client))?.postMessage({ release: v });
}

async function launch(event) {
  const req = event.request, ordinary = req.cache !== 'reload' && req.cache !== 'no-cache';
  const saved = () => caches.match(ROOT, { cacheName: APP }).catch(() => null);
  if (ordinary) {
    const copy = await saved();
    if (copy) {
      if (self.navigator?.onLine !== false) event.waitUntil(newer(event.resultingClientId).catch(() => {}));
      return copy;
    }
  }
  // Bound the body read as well as the wait for headers.
  const net = fetch(req, { cache: 'no-cache' });
  try {
    return await Promise.race([net.then(async (r) => r.status === 200 && shell(await r.clone().text()) ? r : Promise.reject(r)), timeout(WAIT)]);
  } catch {
    return (await saved()) || net.catch(() => Response.error());
  }
}

// An address of one release's module or style: a saved copy, else the network's answer when its bytes are that file's.
async function addressed(event, req, name, v) {
  if (name === 'app.js' && v === REL) event.waitUntil(heal().catch(() => {}));
  for (const k of req.cache === 'reload' ? [] : await releases()) {   // (index.html's 다시 불러오기 asks the network)
    const hit = await caches.match(req.url, { cacheName: k });
    if (hit) return hit;
  }
  const r = await fetch(req).catch(() => Response.error());
  // (app.js is addressed by its release, every other file by its content)
  return r.status === 200 && name !== 'app.js' && await sum(r) !== v ? Response.error() : r;
}

async function other(req) {
  const saved = () => caches.match(req.url, { cacheName: APP }).catch(() => null);
  if (req.cache === 'default' && (self.navigator?.onLine === false || req.url.endsWith('.png'))) {
    const hit = await saved();
    if (hit?.status === 200) return hit;
  }
  const net = fetch(req, { cache: 'no-cache' });
  try {
    const r = await Promise.race([net, timeout(WAIT)]);
    if (r.ok || r.status === 304) return r;
    throw new Error('status ' + r.status);
  } catch {
    return (await saved()) || net.catch(() => Response.error());
  }
}

async function engine(req, url) {
  const c = await caches.open(VENDOR), script = url.pathname.endsWith('.js'), path = url.origin + url.pathname;
  const want = TEXT_MAPS.get(path), key = script || want ? path : req;
  const hit = await c.match(key, { ignoreSearch: !script && !want });
  if (want) {
    if (await validMap(hit, want).catch(() => false)) return hit;
    // Retry only a corrupt 200 once, so a transient bad body need not interrupt this paper. Not network or HTTP failures.
    for (let attempt = 0; attempt < 2; attempt++) {
      const r = await fetch(req, { cache: 'reload' });
      if (r.status !== 200) return Response.error();
      if (await validMap(r, want).catch(() => false)) {
        await c.put(key, r.clone()).catch(() => {});
        return r;
      }
    }
    return Response.error();
  }
  if (hit && (!script || validScript(hit))) return hit;
  const r = await fetch(req, hit ? { cache: 'reload' } : {});
  if (script && !validScript(r)) return Response.error();
  if (r.ok) await c.put(key, r.clone()).catch(() => {});
  return r;
}

// A PDF shared to 연구실 from another app (the manifest's share_target: Android's 공유 → 연구실) comes as a form posted to
// ./share, which no server answers: the files wait in this folder's own inbox and the shelf takes them in when it opens
// (app-upload.js takeShared), as if they were dropped on it. A form on any web page can post here too: one that comes from
// another site is not taken; one that hides where it comes from (a phone's own post names nothing either) is told by the
// boundary a browser gives a page's form, and waits for the owner's word (x-ask).
// (/r/share?0305=<id>, by the manifest the server gives a room of /r/: into that room's own inbox, and to its number)
async function shared(req) {
  const [, no = '', id = ''] = /^\?(\d{4})=([a-z]{8})$/.exec(new URL(req.url).search) || [], home = ROOT + (no && '?' + no);
  if ([req.headers.get('origin'), req.referrer].some((u) => /^https?:/.test(u) && new URL(u).origin !== self.location.origin)) return Response.redirect(home, 303);
  const ask = /WebKitFormBoundary/.test(req.headers.get('content-type')) ? { 'x-ask': '1' } : {};
  let left = '';   // (how many could not be kept, '' when that is not known: the shelf says so, takeShared)
  try {
    const files = (await req.formData()).getAll('pdf').filter((f) => f && typeof f !== 'string');
    left = files.length;
    const c = await caches.open('shelf-inbox:' + ROOT + id);
    for (const [n, f] of files.entries()) {
      const kept = f.size && c.put(ROOT + 'inbox/' + Date.now() + '-' + n, new Response(f, { headers: { 'content-type': f.type || 'application/pdf', 'x-name': encodeURIComponent(f.name || '공유한 PDF.pdf'), ...ask } })).then(() => 1, () => 0);
      if (await kept) left--;
    }
  } catch (e) { /* none kept */ }
  return Response.redirect((no ? home : home + '?shared=1') + (left === 0 ? '' : '#unshared=' + left), 303);
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method === 'POST' && req.url.split(/[?#]/)[0] === ROOT + 'share') return event.respondWith(shared(req));
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin === self.location.origin && url.pathname.includes('/vendor/')) return event.respondWith(engine(req, url));
  if (url.origin === self.location.origin && url.pathname.startsWith('/fonts/')) {
    return event.respondWith(caches.open(FONTS).then(async (c) => (await c.match(req)) || fetch(req).then((r) => (r.ok && c.put(req, r.clone()), r))));
  }
  if (url.origin !== self.location.origin || !(url.href.startsWith(ROOT) || DATA.some((d) => url.href.startsWith(d)))) return;
  const name = url.href.slice(ROOT.length).split(/[?#]/)[0], v = url.searchParams.get('v') || '';
  // (the page fetched afresh by index.html's 다시 불러오기 goes to the network only: a saved copy would pass for an answer)
  if (name === '' || name === 'index.html') return req.mode === 'navigate' ? event.respondWith(launch(event)) : undefined;
  if (/^[\w.-]+\.(?:js|css)$/.test(name) && /^[a-f0-9]{10}$/.test(v)) return event.respondWith(addressed(event, req, name, v));
  event.respondWith(other(req));
});
