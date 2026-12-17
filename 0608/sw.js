/* 연구실 608호: made by make_rooms.py from shelf/sw.js — its own cache names (shelf0608-…). */
/* 책장 service worker: once opened online, the app itself also starts with no connection.
   - The page goes to the network first (so a new version arrives as soon as the device is online) and falls back to the copy
     saved at install. Each version's files are saved together at install, so an offline start never mixes two versions.
   - The app's own files carry their version (?v=, stamped by the build on index.html and on every import): such a file is
     served from that version's own copy, else from the network — never from another version's copy, which would mix two
     versions in one page (on a slow line, a new app.js with an old reader.js stopped the app at '여는 중…').
   - The PDF engine (vendor/…) and its font maps never change under a given path: saved once, served from the copy.
   - Requests to the 책장 server (another origin) are not touched here. */
'use strict';
const VER = new URL(self.location.href).searchParams.get('v') || 'dev';
// Module-only releases may keep the same reader version. A staging cache
// must never overwrite the installed worker's aliases before it succeeds.
const MODULE_TAG = new URL(self.location.href).searchParams.get('modules') || '';
const APP = 'shelf0608-app-' + VER + (/^[a-f0-9]{10}$/.test(MODULE_TAG) ? '-' + MODULE_TAG : '');
const VENDOR = 'shelf0608-vendor';
const FONTS = 'shelf0608-fonts';
const WAIT = 4000;
const ROOT = new URL('./', self.location.href).href;
// the indexes 연구실 608호 reads from 연구실 1502호's folder (only these: the rest of /1502/ is never this worker's)
const DATA = ["prec/", "precq/", "kci/", "kciq/", "lawhist/", "lawidx.json", "rulesidx.json"].map((p) => new URL('../1502/' + p, self.location.href).href);
const MODULES = ['labnext.js', 'lawtime.js', 'citemap.js', 'refs.js', 'refexport.js', 'docmodel.js', 'docxkit.js', 'hwpxkit.js', 'draftmodel.js', 'sidedraft.js', 'startlist.js', 'api.js', 'store.js', 'notebook-sync.js', 'evidence.js', 'evidence-backup.js', 'reader-loupe.js', 'pdfkit.js', 'analyze.js', 'reader.js', 'readview.js', 'annot.js', 'naming.js', 'cite.js', 'hanja.js', 'ocr.js', 'cases.js', 'laws.js', 'papers.js', 'research.js', 'biblio.js', 'bills.js', 'kci.js', 'moleg.js', 'rules.js', 'precq.js', 'verify.js', 'kciq.js', 'pfind.js', 'write.js', 'ccnews.js', 'nars.js', 'adjud.js', 'terms.js', 'zipkit.js', 'bulksave.js'];
const EXTRA = ['research.json', '../1502/lawidx.json', '../1502/rulesidx.json', 'kci-journals.json', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'icon-maskable-512.png', 'apple-touch-icon.png', 'favicon-32.png'];
const VENDOR_CORE = ['vendor/pdfjs-4.10.38/pdf.min.js', 'vendor/pdfjs-4.10.38/pdf.worker.min.js', 'vendor/pdf-lib-1.17.1/pdf-lib.esm.min.js'];

// A single altered mapping can silently change the digits in a legal citation.
// Warm the common Korean maps first. Extra maps support vertical text, legacy Korean and Japanese PDFs.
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
];
// These two built-in PDF fonts carry check marks and mathematical symbols.
// They are optional, share the existing warm-up budget and respect Save-Data.
const symbols = [
  ['FoxitSymbol.pfb', 16729, '47967d055530e7357088a08403115425643ec2cdfd6201ba8af0fbd7116c1539'],
  ['FoxitDingbats.pfb', 29513, '845c752392b6c914fb989c75a08b7792b88f542d2499042ef2889f8c814a16ed'],
];
const pdfAsset = name => new URL('vendor/pdfjs-4.10.38/' +
  (name.endsWith('.pfb') ? 'standard_fonts/'+name : 'cmaps/'+name+'.bcmap'), ROOT).href;
const TEXT_MAPS = new Map([...primaryMaps, ...extraMaps, ...symbols].map(([name,size,hash]) => [pdfAsset(name),{size,hash}]));

async function validMap(r, expected) {
  if (r?.status !== 200) return false;
  try {
    const data = await r.clone().arrayBuffer();
    if (data.byteLength !== expected.size) return false;
    const digest = await crypto.subtle.digest('SHA-256', data);
    return Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, '0')).join('') === expected.hash;
  } catch { return false; }
}

// A successful status can still be an HTML error page or a partial download.
function validScript(r) {
  return r?.status === 200 && r.headers.get('content-length') !== '0' &&
    /^(?:application|text)\/(?:x-)?(?:java|ecma)script(?:\s*;|$)/i.test(r.headers.get('content-type') || '');
}

async function verifiedModule(r, url) {
  const tag = /\.js\?v=([a-f0-9]{10})$/.exec(url)?.[1];
  if (!tag) return false;
  try {
    if (!validScript(r)) return false;
    const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', await r.clone().arrayBuffer()));
    return Array.from(hash.subarray(0,5), b => b.toString(16).padStart(2,'0')).join('') === tag;
  } catch { return false; }
}

// Reuse only an intact, content-addressed file from our own full or
// staging caches. A legacy group-versioned alias cannot be reused this way.
async function unchangedModule(app, url, previous) {
  if (await verifiedModule(await app.match(url), url)) return true;
  for (const name of previous) {
    const r = await caches.match(url, {cacheName:name}).catch(() => null);
    if (await verifiedModule(r, url)) {
      await app.put(url, r);
      return true;
    }
  }
  return false;
}

// Optional name lists are not statutes or article data. Never replace a usable
// list with an error document, or let one stalled list prevent offline startup.
async function installDirectory(app, url) {
  async function checked(r) {
    if (r?.status !== 200) return null;
    const rows = await r.clone().json();
    if (url === ROOT + 'kci-journals.json') {
      return Array.isArray(rows) && rows.length && rows.every(j => typeof j?.k === 'string' && j.k && typeof j.s === 'string' && j.s) ? r : null;
    }
    if (!rows || typeof rows !== 'object' || Array.isArray(rows)) return null;
    const laws = Object.values(rows);
    return laws.length && laws.every(l => Array.isArray(l) && typeof l[0] === 'string' && l[0] && typeof l[1] === 'string') ? r : null;
  }
  const fresh = await Promise.race([fetch(url, { cache: 'no-cache' }).then(checked), timeout(1500)]).catch(() => null);
  if (fresh) return app.put(url, fresh);
  if (await checked(await app.match(url)).catch(() => null)) return;
  // Activation drops old app caches. Rescue only this exact URL from our room.
  for (const name of (await caches.keys()).reverse()) {
    if (name === APP || !name.startsWith('shelf0608-app-')) continue;
    const prior = await checked(await caches.match(url, { cacheName: name })).catch(() => null);
    if (prior) return app.put(url, prior);
  }
}

// Only check the two app launch routes. A captive portal, the other room's
// HTML and a response cut off after the headers must not replace the shell.
function isShell(html) {
  const number = /^\/(\d+)\/$/.exec(new URL(ROOT).pathname)?.[1];
  const titleRoom = /<title>[^<]*연구실\s*(\d+)호/.exec(html)?.[1];
  const version = /<html\b[^>]*\bdata-v="([\w-]+)"/.exec(html)?.[1];
  const entry = /<script\b[^>]*\bsrc="app\.js\?v=([\w-]+)"/.exec(html)?.[1];
  return (!number || !titleRoom || Number(titleRoom) === Number(number)) &&
    version && version === entry && /<\/html>\s*$/i.test(html);
}

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const page = await fetch(ROOT, { cache: 'no-store' });
    if (page.status !== 200) throw new Error('page ' + page.status);
    const html = await page.clone().text();
    if (!isShell(html)) throw new Error('incomplete launch page');
    // (a page of another version — a deploy landed meanwhile — is not saved as this one's: the next registration does it)
    const appVer = (html.match(/data-v="([a-z0-9]+)"/i) || [])[1];
    const release = (html.match(/data-reader-v="([a-z0-9]+)"/i) || [])[1] || appVer;
    if (VER !== 'dev' && (!appVer || release !== VER)) throw new Error('page of another version');
    if (MODULE_TAG && html.match(/&modules=([a-f0-9]{10})['"]/i)?.[1] !== MODULE_TAG) throw new Error('page of another module version');
    const stamped = /^[0-9a-z]+$/i.test(VER) && VER !== 'dev';
    // A reader-only release may reuse the previous, byte-identical shared modules.
    const shared = (html.match(/data-shared-v="([a-z0-9]+)"/i) || [])[1] || appVer;
    const files = new Set([...EXTRA, ...MODULES.map((m) => stamped ? m + '?v=' + (m === 'reader.js' ? VER : ['pfind.js','kciq.js','store.js'].includes(m) ? appVer : shared) : m)]);
    // Cache the exact imports of an unchanged entry module for clients without import maps.
    const entry=(html.match(/data-entry-v="([a-z0-9]+)"/i)||[])[1];
    if(stamped && entry && entry!==VER) for(const m of ['reader','pfind','kciq','store']) files.add(m+'.js?v='+entry);
    if (stamped && VER !== shared) for (const name of ['store.js','kciq.js']) files.add(name+'?v='+shared);
    const mapped = new Set(), moduleAliases = new Map();
    // A lazy module can have its own version without a modulepreload.
    // Cache only known local scripts in the room's import map.
    if (stamped) {
      const map = html.match(/<script type="importmap">([\s\S]*?)<\/script>/);
      const imports = map ? JSON.parse(map[1]).imports || {} : {};
      // A cached reader can import a previous store URL even when the app
      // entry has moved on. Keep exact local aliases for older browsers.
      for (const spec of Object.keys(imports)) {
        const alias = /^\.\/([\w-]+\.js)\?v=[a-z0-9]{10}$/.exec(spec);
        if (alias && MODULES.includes(alias[1])) files.add(spec.slice(2));
        // Storage and evidence have legacy and hashed addresses. Reuse
        // a verified response only for the same path and this release's alias.
        const target = imports[spec];
        if (MODULE_TAG && alias && MODULES.includes(alias[1]) &&
            (alias[1] === 'store.js' || (/^evidence(?:-[a-z]+)?\.js$/.test(alias[1]) &&
              spec === './'+alias[1]+'?v='+shared)) && typeof target === 'string' &&
            target.startsWith('./'+alias[1]+'?v=') && /\?v=[a-f0-9]{10}$/.test(target) &&
            ![appVer,shared,entry].includes(target.split('?v=')[1])) {
          moduleAliases.set(spec.slice(2),target.slice(2));
        }
      }
      for (const target of Object.values(imports)) {
        const m = /^\.\/([\w-]+\.js)\?v=[a-z0-9]+$/.exec(target);
        if (m && MODULES.includes(m[1])) {
          files.add(target.slice(2));
          mapped.add(target.slice(2));
        }
      }
    }
    for (const m of html.matchAll(/\b(?:src|href)="([^"]+)"/g)) {
      const u = m[1];
      if (/^(?:[a-z][a-z0-9+.-]*:|\/\/|#|\/)/i.test(u)) continue;
      if (u.includes('?v=')) files.add(u);
    }
    for (const alias of moduleAliases.keys()) files.delete(alias);
    const app = await caches.open(APP);
    const previous = MODULE_TAG ? (await caches.keys()).reverse().filter(k => k !== APP && k.startsWith('shelf0608-app-')) : [];
    await Promise.all([...files].map(async (f) => {
      const url = new URL(f, ROOT).href;
      // Only reuse an exact local import if its bytes still match the
      // content-derived address. Ordinary release IDs are not content hashes.
      if (mapped.has(f) && await unchangedModule(app,url,previous)) return;
      if (url === ROOT + 'kci-journals.json' || url === new URL('../1502/lawidx.json', ROOT).href) {
        return installDirectory(app, url).catch(() => {});
      }
      const r = await fetch(url, { cache: 'no-cache' });
      if (!r.ok || (new URL(url).pathname.endsWith('.js') && !validScript(r))) throw new Error(f + ' ' + r.status);
      // Group identifiers (e.g. store.js?v=appVer) are not content hashes.
      // Verified import-map targets cannot contain old or partial JS bytes.
      const tag = new URL(url).searchParams.get('v');
      if (MODULE_TAG && mapped.has(f) && ![appVer, shared, entry].includes(tag) && !await verifiedModule(r, url)) throw new Error(f + ' content mismatch');
      await app.put(url, r);
    }));
    // Every target above has already passed the content hash check.
    await Promise.all([...moduleAliases].map(async ([alias,target])=>{
      const response=await app.match(new URL(target,ROOT).href);
      if (!response) throw new Error('missing cached module '+target);
      await app.put(new URL(alias,ROOT).href,response);
    }));
    // Publish the offline page only after all three PDF dependencies are usable.
    const vendor = await caches.open(VENDOR);
    // A downloaded Korean CID paper may be opened offline before PDF.js
    // has ever asked for its encoding or the CID-to-Unicode text mapping.
    // These immutable maps are optional. A slow mirror must not block install.
    const warm = maps => Promise.allSettled(maps.map(async ([name]) => {
      const url = pdfAsset(name);
      const expected = TEXT_MAPS.get(url);
      if (await validMap(await vendor.match(url), expected)) return;
      const r = await fetch(url, { cache: 'reload' });
      if (await validMap(r, expected)) await vendor.put(url, r);
    }));
    const mapsReady = Promise.race([warm(primaryMaps).then(() => {
      if (!self.navigator?.connection?.saveData) return warm([...extraMaps,...symbols]);
    }), timeout(1500)]).catch(() => {});
    await Promise.all(VENDOR_CORE.map(async (f) => {
      const url = new URL(f, ROOT).href;
      if (validScript(await vendor.match(url))) return;
      const r = await fetch(url, { cache: 'no-cache' });
      if (!validScript(r)) throw new Error(f + ' ' + r.status);
      await vendor.put(url, r);
    }));
    await mapsReady;
    await app.put(ROOT, page);
    self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    // Keep at most one complete prior release while a tab may still lazy-load
    // its exact module URLs. A failed installation has no page at ROOT.
    const tabs = await self.clients.matchAll?.({type:'window',includeUncontrolled:true}).catch(()=>[]);
    let preserve = tabs?.some(tab => tab.url.startsWith(ROOT));
    for (const k of (await caches.keys()).reverse()) {
      if (!k.startsWith('shelf0608-app-') || k === APP) continue;
      if (preserve && await caches.match(ROOT,{cacheName:k})) { preserve=false; continue; }
      await caches.delete(k);
    }
    await self.clients.claim();
  })());
});

function timeout(ms) { return new Promise((_, no) => setTimeout(() => no(new Error('timeout')), ms)); }

async function launch(req) {
  const ordinary = req.cache !== 'reload' && req.cache !== 'no-cache';
  const installed = () => caches.match(ROOT,{cacheName:APP}).catch(()=>null);
  if (ordinary && self.navigator?.onLine === false) {
    const copy = await installed();
    if (copy) return copy;
  }
  // Bound the body read as well as the wait for headers. Only shorten
  // the wait if this installation has its own complete offline page.
  const network = fetch(req,{cache:'no-cache'}).then(async r=>{
    if (r.status !== 200 || !isShell(await r.clone().text())) throw new Error('invalid launch');
    return r;
  });
  const pending = Promise.race([network,timeout(WAIT)]);
  try {
    if (ordinary) {
      const ready = await Promise.race([pending, timeout(1250).catch(()=>null)]);
      if (ready) return ready;
      const copy = await installed();
      if (copy) return copy;
    }
    return await pending;
  } catch {
    return (await installed()) || Response.error();
  }
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin === self.location.origin && url.pathname.includes('/vendor/')) {
    event.respondWith((async () => {
      const c = await caches.open(VENDOR);
      const script = url.pathname.endsWith('.js');
      const path = url.origin + url.pathname;
      const expected = TEXT_MAPS.get(path);
      const key = script || expected ? path : req;
      const hit = await c.match(key, { ignoreSearch: !script && !expected });
      if (expected) {
        if (await validMap(hit, expected)) return hit;
        // Retry only a corrupt 200 once, so a transient bad body need not
        // interrupt this paper. Do not retry network or HTTP failures.
        for (let attempt = 0; attempt < 2; attempt++) {
          const r = await fetch(req, { cache: 'reload' });
          if (r.status !== 200) return Response.error();
          if (await validMap(r, expected)) {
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
    })());
    return;
  }
  if (url.origin === self.location.origin && url.pathname.startsWith('/fonts/')) {
    event.respondWith((async () => {
      const c = await caches.open(FONTS);
      const hit = await c.match(req);
      if (hit) return hit;
      const r = await fetch(req);
      if (r.ok) c.put(req, r.clone());
      return r;
    })());
    return;
  }
  if (url.origin !== self.location.origin || !(url.href.startsWith(ROOT) || DATA.some((d) => url.href.startsWith(d)))) return;
  // the page fetched afresh by index.html's 다시 불러오기 goes to the network only (a saved copy would pass for an answer)
  const pageURL = url.origin + url.pathname;
  if (req.cache === 'reload' && req.mode !== 'navigate' && (pageURL === ROOT || pageURL === ROOT + 'index.html')) return;
  if (req.mode === 'navigate' && (pageURL === ROOT || pageURL === ROOT+'index.html')) {
    event.respondWith(launch(req));
    return;
  }
  const v = req.mode !== 'navigate' && url.searchParams.get('v');
  if (v) {   // one version's file: that version's copy, else the network (a ?v= address never changes, so no timeout race)
    event.respondWith((async () => {
      const hit = await caches.match(req.url,{cacheName:APP}).catch(()=>null);
      if (hit) return hit;
      if (v !== VER && /\.(?:js|css)$/.test(url.pathname)) {
        for (const k of await caches.keys()) if (k !== APP && k.startsWith('shelf0608-app-')) {
          const older = await caches.match(req.url,{cacheName:k});
          if (older) return older;
        }
      }
      try {
        const r = await fetch(req);
        if (r.ok && v === VER && (!url.pathname.endsWith('.js') || validScript(r))) { const c = r.clone(); caches.open(APP).then((a) => a.put(req.url, c)).catch(() => {}); }
        return r;
      } catch (e) {
        return Response.error();
      }
    })());
    return;
  }
  event.respondWith((async () => {
    const isPage = req.mode === 'navigate';
    const key = isPage ? ROOT : req.url;
    // Only the local name directories, never a statute, a paper or a forced refresh.
    if (!isPage && req.cache === 'default' && self.navigator?.onLine === false &&
        (key === ROOT + 'kci-journals.json' || key === new URL('../1502/lawidx.json', ROOT).href)) {
      const saved = await caches.match(key, { cacheName: APP }).catch(() => null);
      if (saved?.status === 200) return saved;
    }
    try {
      const r = await Promise.race([fetch(req, { cache: 'no-cache' }), timeout(WAIT)]);
      if (r.ok || r.status === 304) return r;
      throw new Error('status ' + r.status);
    } catch (e) {
      if (await caches.has(APP)) {   // (has: an old worker still running never makes its dropped copy again)
        const app = await caches.open(APP);
        const hit = (await app.match(key)) || (await app.match(key, { ignoreSearch: true }));
        if (hit) return hit;
      }
      return Response.error();
    }
  })());
});
