// The rooms' service workers (and /r/'s, which serves every 연구실 made later) against their real release (release.json, index.html, the module graph), in node.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { shippedLoad } from './lib-module-harness.mjs';
import { worker, file, digest, release, bytes, saved, ORIGIN, UNSAVED } from './lib-sw-harness.mjs';

// not saved: 다듬기 while it is turned off, and the icons only the system's installer reads
for (const room of ['1502', '0608', 'r']) {
  const rel = release(room), kept = Object.keys(rel.files).filter((k) => !UNSAVED.includes(k.split('?')[0])), root = ORIGIN + '/' + room + '/';
  const html = file(room + '/index.html').toString(), peer = file((room === '1502' ? '0608' : '1502') + '/index.html').toString();
  const indexes = ['lawidx.json', 'rulesidx.json'].map((n) => ORIGIN + '/1502/' + n);
  const engine = room === 'r' ? '1502' : room;   // (whose folder holds the PDF engine: /r/ has none)
  const pdfjs = ORIGIN + '/' + engine + '/vendor/pdfjs-4.10.38/';
  const page = (s = html, status = 200) => new Response(s, { status, headers: { 'content-type': 'text/html' } });
  const installed = async (opts) => { const sw = worker(room, opts); await sw.install(); await sw.activate(); return sw; };

  test(room + ' install saves exactly the files of the release a page asks for, each with its listed bytes, and the page last', async () => {
    const sw = await installed();
    assert.equal(sw.self.ready, true);
    const keys = new Set([...sw.app().m.keys()]);
    const want = new Set([...kept.map((k) => root + k), root, root + 'release.json', ...indexes]);
    assert.deepEqual([...keys].sort(), [...want].sort());
    for (const k of kept) assert.equal(digest(await bytes(sw.app().match(root + k))), rel.files[k], k);
    assert.equal(kept.length, Object.keys(rel.files).length - UNSAVED.length);
    // (다듬기 turned on again: its module must be saved with the rest)
    assert.match(file(room + '/app.js').toString(), /^const WRITE_ON = false;$/m);
    // one request per file of the release (nothing twice), the list and the page once each
    const asked = sw.requests.map((r) => r.url).filter((u) => !u.includes('/vendor/'));
    assert.equal(asked.length, new Set(asked).size);
    assert.equal(asked.length, kept.length + 2 + indexes.length);
  });

  test(room + ' offline: the saved page, every address the page and its import map name, and the PDF engine', async () => {
    const sw = await installed();
    sw.offline();
    sw.requests.length = 0;
    for (const path of ['', 'index.html?ref=bookmark']) assert.equal((await (await sw.open(root + path, { mode: 'navigate' })).text()), html);
    const map = JSON.parse(/<script type="importmap">(.*?)<\/script>/.exec(html)[1]).imports;
    const addresses = [...html.matchAll(/\b(?:src|href)="([\w.-]+\?v=[^"]+)"/g)].map((m) => m[1]).concat(Object.values(map).map((t) => t.slice(2)).filter((a) => !a.startsWith('write.js')));
    assert.ok(addresses.length > 40);
    for (const a of addresses) assert.equal(digest(await bytes(sw.open(root + a))), rel.files[a], a);
    for (const lib of ['pdf.min.js', 'pdf.worker.min.js']) assert.ok((await sw.open(pdfjs + lib)).ok);
    assert.equal(sw.requests.length, 0);
    // an address of no release
    assert.equal((await sw.open(root + 'reader.js?v=0000000000')).ok, false);
  });

  test(room + ' refuses another release, a page of another release and a file whose bytes are not the listed ones', async () => {
    await assert.rejects(worker(room, { version: '0123456789' }).install(), /release/);
    await assert.rejects(worker(room, { serve: (u) => u === root && page(html.replace(/data-v="\w+"/, 'data-v="0123456789"')) }).install(), /launch page/);
    const name = Object.keys(rel.files).find((k) => k.startsWith('laws.js'));
    const sw = worker(room, { serve: (u) => u === root + name && new Response('export const law = "other release";', { headers: { 'content-type': 'text/javascript' } }) });
    await assert.rejects(sw.install(), /laws\.js/);
    assert.ok(!sw.self.ready && !sw.app()?.m.has(root));
  });

  test(room + ' keeps the newest three whole earlier releases while a tab is open, drops them otherwise, never another room\'s', async () => {
    const stores = new Map();
    const other = (room === '1502' ? 'shelf0608' : 'shelf') + '-app-old';
    const prefix = room === '1502' ? 'shelf' : 'shelf' + room;
    for (const [name, entries] of [[other, [[root, page()]]], [prefix + '-app-oldest', [[root, page()]]], [prefix + '-app-older', [[root, page()]]], [prefix + '-app-later', [[root, page()]]], [prefix + '-app-old', [[root, page()], [root + 'part.js?v=a12233bbcc', new Response('module')]]], [prefix + '-app-partial', []]]) {
      stores.set(name, saved(entries));
    }
    const sw = await installed({ stores });
    assert.deepEqual([...stores.keys()].filter((k) => k.includes('-app-')).sort(), [other, prefix + '-app-older', prefix + '-app-later', prefix + '-app-old', prefix + '-app-' + rel.v].sort());
    sw.offline();
    assert.equal(await (await sw.open(root + 'part.js?v=a12233bbcc')).text(), 'module');
    const closed = await installed({ stores, tabs: [] });
    assert.deepEqual([...stores.keys()].filter((k) => k.includes('-app-')).sort(), [other, prefix + '-app-' + rel.v].sort());
    assert.ok(closed.self.claimed);
  });

  test(room + ' an address is answered with its own bytes only: an earlier release\'s copy, else verified network bytes', async () => {
    const name = Object.keys(rel.files).find((k) => k.startsWith('cite.js'));
    const sw = await installed({ serve: (u) => u.includes('cite.js?v=1111111111') && new Response(file(room + '/cite.js'), { headers: { 'content-type': 'text/javascript' } }) });
    assert.equal(digest(await bytes(sw.open(root + name))), rel.files[name]);
    // the current cite.js under another release's address: refused (a page never runs two releases' modules)
    assert.equal((await sw.open(root + 'cite.js?v=1111111111')).ok, false);
    // the entry is addressed by its release: passed through, never saved
    assert.equal((await sw.open(root + 'app.js?v=1111111111')).ok, true);
    // nothing outside the release is saved, whatever was asked
    for (const u of [root + 'hanja-LICENSE.txt', root + 'app.js?v=1111111111', root + 'icon.svg?x=1', 'https://bookshelf.example/api/lib']) await sw.open(u);
    await sw.settle();
    for (const c of sw.stores.values()) for (const k of c.m.keys()) assert.ok(!/hanja-LICENSE|1111111111|icon\.svg\?x|\/api\//.test(k), k);
  });

  test(room + ' a page of this release puts back what is missing from its saved copy', async () => {
    const sw = await installed();
    const gone = Object.keys(rel.files).filter((k) => /^(?:reader|laws|naming|app)\.(?:js|css)\?|^icon-192/.test(k));
    for (const k of gone) sw.app().m.delete(root + k);
    sw.app().m.delete(root);
    sw.requests.length = 0;
    await sw.open(root + 'app.js?v=' + rel.v);
    await sw.settle();
    for (const k of [...gone, '']) assert.ok(sw.app().m.has(root + k), k);
    // fetched: the missing files and the page; nothing else
    const asked = new Set(sw.requests.map((r) => r.url.slice(root.length)));
    assert.deepEqual([...asked].sort(), [...gone, ''].sort());
  });

  // the launch page
  for (const [label, bad] of [['maintenance', () => page('<html>temporary outage</html>')], ['partial status', () => page(html, 206)],
    ['cut off', () => page(html.slice(0, -10))], ['wrong room', () => page(peer)]]) {
    test(room + ' recovers the saved launch page from ' + label, async () => {
      const sw = await installed();
      const bad2 = worker(room, { stores: sw.stores, serve: (u) => (/\/(?:index\.html)?$/.test(new URL(u).pathname) && u.startsWith(root) ? bad() : undefined) });
      for (const path of ['', 'index.html?bookmark=1']) {
        const r = await bad2.open(root + path, { mode: 'navigate', cache: 'reload' });
        assert.equal(r.status, 200);
        assert.equal(await r.text(), html);
      }
    });
  }
  for (const [label, stall] of [['no headers', () => new Promise(() => {})], ['no body', () => ({ status: 200, ok: true, clone() { return this; }, text: () => new Promise(() => {}) })]]) {
    test(room + ' bounded fallback on ' + label, async () => {
      const sw = await installed();
      const slow = worker(room, { stores: sw.stores, clock: 50, serve: (u) => (u === root ? stall() : undefined) });
      assert.equal(await (await slow.open(root, { mode: 'navigate', cache: 'reload' })).text(), html);
      assert.ok(slow.delays.includes(4000));
    });
  }
  test(room + ' a new page is taken; a slow one still comes with no saved copy or on reload; data, reloads and other pages pass', async () => {
    const next = html.replace(/data-v="\w+"/, 'data-v="aabb112233"');
    const sw = worker(room, { serve: (u) => (u === root ? page(next) : undefined) });
    assert.equal(await (await sw.open(root, { mode: 'navigate' })).text(), next);
    for (const cache of ['default', 'reload']) {
      const slow = worker(room, { clock: 50, serve: (u) => (u === root ? new Promise((r) => setTimeout(() => r(page(next)), 40)) : undefined) });
      assert.equal(await (await slow.open(root, { mode: 'navigate', cache })).text(), next);
    }
    const late = worker(room, { clock: 50, serve: (u) => (u === root + 'prec/2010.json' ? new Promise((r) => { setTimeout(() => r(Response.json({ came: 1 })), 160); }) : undefined) });   // (a file of an index, eight seconds on its way)
    assert.deepEqual(await (await late.open(root + 'prec/2010.json')).json(), { came: 1 });
    assert.equal(sw.open(root, { cache: 'reload' }), undefined);   // index.html's 다시 불러오기: the network only
    const other = worker(room, { serve: () => page('other') });
    assert.equal(await (await other.open(root + 'research.json')).text(), 'other');
  });
  test(room + ' opens the saved page, always and at once; a newer release is told to it, and is opened once its worker has saved it', async () => {
    const { stores } = await installed(), list = root + 'release.json', next = 'aabb112233', nav = { mode: 'navigate' };
    const at = (serve) => worker(room, { stores, serve }), text = async (sw) => (await sw.open(root, nav)).text();
    const site = (u) => (u === root ? page(html.replace(/data-v="\w+"/, `data-v="${next}"`)) : u === list ? Response.json({ v: next, files: {} }) : undefined);
    // a line that takes the question and says nothing, an outage, a portal's page: the saved page, and it goes on being trusted
    assert.equal(await text(at((u) => (u === root ? new Promise(() => {}) : undefined))), html);
    for (const serve of [undefined, (u) => (u === root ? page('gone', 503) : undefined), (u) => (u === root ? page('<html>sign in to the network</html>') : undefined)]) {
      const sw = at(serve); assert.equal(await text(sw), html); await sw.settle(); assert.deepEqual(sw.told, []); assert.ok(sw.app().m.has(list));
    }
    const sw = at(site);
    assert.equal(await text(sw), html); await sw.settle(); assert.deepEqual(sw.told, [{ release: next }]);
    // its worker did not save it (cut off, no room): the saved page still, whole, and it is told again
    await sw.open(root + 'app.js?v=' + rel.v); await sw.settle();
    assert.equal(await text(sw), html); await sw.settle(); assert.equal(sw.told.length, 2); assert.ok(sw.app().m.has(list));
  });
  test(room + ' a page of this release starting leaves the copy a newer worker has saved meanwhile', async () => {
    const sw = await installed(), newer = room === '1502' ? 'shelf-app-newer' : 'shelf' + room + '-app-newer'; sw.stores.set(newer, saved([[root, page()]]));
    await sw.open(root + 'app.js?v=' + rel.v); await sw.settle(); assert.ok(sw.stores.has(newer));
    // 다시 불러오기 asks the network for a part, not the copy
    sw.requests.length = 0; const part = root + Object.keys(rel.files).find((k) => k.startsWith('cite.js')); await sw.open(part); assert.equal(sw.requests.length, 0); await sw.open(part, { cache: 'reload' }); assert.equal(sw.requests.length, 1);
  });
  test(room + ' the icon of the first screen comes from the saved copy, without waiting for the line', async () => {
    const sw = await installed(); sw.requests.length = 0;
    assert.equal(digest(await bytes(sw.open(root + 'icon-192.png'))), rel.files['icon-192.png']);
    assert.equal(sw.requests.length, 0);
  });
  test(room + ' offline start skips the network only with its saved page; explicit refresh still asks it', async () => {
    const sw = await installed();
    sw.offline(); sw.requests.length = 0;
    assert.equal(await (await sw.open(root, { mode: 'navigate' })).text(), html);
    assert.equal(sw.requests.length, 0);
    for (const cache of ['reload', 'no-cache']) await sw.open(root, { mode: 'navigate', cache });
    assert.equal(sw.requests.length, 2);
    for (const url of [...indexes, root + 'kci-journals.json']) assert.ok((await sw.open(url)).ok, url);
    assert.equal(sw.requests.length, 2);
    for (const cache of ['no-cache', 'reload', 'no-store']) assert.ok((await sw.open(indexes[0], { cache })).ok);
    assert.equal(sw.requests.length, 5);
  });

  test(room + ' offline, what the worker has saved still answers the room; what it has not is told as offline', async () => {
    const sw = await installed(); sw.offline();
    const load = await shippedLoad({ navigator: sw.self.navigator, fetch: async (u) => { const r = await sw.open(String(u)); if (!r?.status) throw new TypeError('Failed to fetch'); return r; } });
    assert.ok((await (await load(indexes[0])).text()).length); await assert.rejects(load(ORIGIN + '/1502/kciq/none.json'), { code: 'offline' });
  });

  // the name indexes (refreshed every week outside the release)
  const copies = () => new Map(indexes.map((u) => [u, new Response(file(new URL(u).pathname.slice(1)))]));
  for (const [why, fail] of [['HTML', () => page('<html>temporary error</html>')], ['truncated', () => new Response('{"a":')],
    ['wrong schema', () => Response.json({ error: 'busy' })], ['missing', () => new Response('gone', { status: 404 })],
    ['stalled', () => new Promise(() => {})], ['offline', () => { throw new TypeError('offline'); }], ['partial', () => new Response('{}', { status: 206 })]]) {
    test(room + ' keeps its name indexes through ' + why, async () => {
      const prefix = room === '1502' ? 'shelf' : 'shelf' + room, stores = new Map();
      stores.set(prefix + '-app-old', saved([...copies()]));
      const sw = await installed({ stores, clock: 50, serve: (u) => (indexes.includes(u) ? fail() : undefined) });
      assert.ok(sw.self.ready);
      sw.offline();
      for (const u of indexes) assert.deepEqual(await bytes(sw.open(u)), file(new URL(u).pathname.slice(1)), u);
    });
  }
  test(room + ' installs without either index, and prefers a new valid one', async () => {
    const none = await installed({ serve: (u) => (indexes.includes(u) ? new Response('not json') : undefined) });
    assert.ok(none.self.ready);
    none.offline();
    for (const u of indexes) assert.equal((await none.open(u)).ok, false);
    const fresh = { 'lawidx.json': { 법전: ['법전', '법률'] }, 'rulesidx.json': { built: '2027-01-01', orgs: {} } };
    const sw = await installed({ serve: (u) => (indexes.includes(u) ? Response.json(fresh[u.split('/').pop()]) : undefined) });
    sw.offline();
    for (const u of indexes) assert.deepEqual(await (await sw.open(u)).json(), fresh[u.split('/').pop()]);
  });

  // the PDF engine and its maps (unchanged from the previous worker)
  test(room + ' symbols and Korean CID maps are there on the first offline open', async () => {
    const sw = await installed();
    sw.offline();
    for (const p of ['standard_fonts/FoxitSymbol.pfb', 'standard_fonts/FoxitDingbats.pfb', ...['UniKS-UCS2-H', 'UniKS-UTF16-H', 'KSCms-UHC-H', 'KSC-EUC-H', 'Adobe-Korea1-UCS2',
      'KSCms-UHC-V', 'KSC-EUC-V', 'UniKS-UTF16-V', 'UniKS-UCS2-V', 'KSCpc-EUC-H', 'KSCms-UHC-HW-H', 'KSC-Johab-H', 'Adobe-Japan1-UCS2', 'UniJIS-UCS2-H', 'UniJIS-UTF16-H', '90ms-RKSJ-H'].map((n) => 'cmaps/' + n + '.bcmap')]) {
      assert.deepEqual(await bytes(sw.open(pdfjs + p)), file(engine + '/vendor/pdfjs-4.10.38/' + p), p);
    }
  });
  test(room + ' optional maps never block the install; Save-Data fetches only the five common ones', async () => {
    for (const serve of [(u) => (/\.(bcmap|pfb)$/.test(u) ? Promise.reject(new TypeError('unavailable')) : undefined), (u) => (/\.bcmap$/.test(u) ? new Response('short') : undefined)]) {
      const sw = await installed({ serve });
      assert.ok(sw.self.ready);
      assert.ok(![...sw.cache((room === '1502' ? 'shelf' : 'shelf' + room) + '-vendor').m.keys()].some((k) => k.endsWith('.bcmap')));
    }
    const sw = worker(room); sw.self.navigator.connection = { saveData: true };
    await sw.install();
    const maps = sw.requests.filter((r) => r.url.endsWith('.bcmap'));
    assert.equal(maps.length, 5);
    assert.ok(!sw.requests.some((r) => r.url.endsWith('.pfb')));
  });
  test(room + ' a corrupt Korean map is never kept and a bad one left by an older worker does not win', async () => {
    const url = pdfjs + 'cmaps/KSC-EUC-H.bcmap', good = file(engine + '/vendor/pdfjs-4.10.38/cmaps/KSC-EUC-H.bcmap');
    const damaged = Buffer.from(good); damaged[damaged.length - 1] ^= 1;
    for (const bad of [() => new Response(damaged), () => new Response('error'), () => new Response(good, { status: 206 })]) {
      let broken = true;
      const sw = worker(room, { serve: (u) => (u === url && broken ? bad() : undefined) });
      assert.equal((await sw.open(url)).ok, false);
      const vendor = sw.cache((room === '1502' ? 'shelf' : 'shelf' + room) + '-vendor');
      assert.ok(!vendor.m.has(url));
      vendor.m.set(url, bad()); broken = false;
      assert.deepEqual(await bytes(sw.open(url + '?source=pdf')), good);
      assert.equal(sw.requests.at(-1).cache, 'reload');
    }
  });
  test(room + ' a PDF shared from the phone is kept for the shelf; one posted by another site is not, and one that hides its site waits for the owner', async () => {
    const pdf = new File(['%PDF-1.7 x'], '지어낸 글.pdf', { type: 'application/pdf' }), far = 'https://elsewhere.invalid', form = 'multipart/form-data; boundary=----WebKitFormBoundaryx', phone = 'multipart/form-data; boundary=----MultipartBoundary--x----';
    for (const [why, from, want] of [
      ['the phone, nothing said', { headers: { 'content-type': phone } }, ['?shared=1', '-']], ['the phone, a null origin', { headers: { 'content-type': phone, origin: 'null' }, referrer: 'android-app://com.example/' }, ['?shared=1', '-']],
      ['a site', { headers: { 'content-type': form, origin: far }, referrer: far + '/' }, ['']], ['its address alone', { headers: { 'content-type': form, origin: 'null' }, referrer: far + '/a' }, ['']], ['its origin alone', { headers: { origin: far } }, ['']],
      ['a page that hides its site', { headers: { 'content-type': form, origin: 'null' } }, ['?shared=1', '1']]]) {
      const sw = worker(room), r = await sw.post(root + 'share', [pdf], from), box = sw.cache('shelf-inbox:' + root), got = box ? await Promise.all([...box.m.keys()].map((u) => box.match(u))) : [];
      assert.deepEqual([r.status, r.headers.get('location').slice(root.length), ...got.map((x) => x.headers.get('x-ask') || '-')], [303, ...want], why);
      for (const x of got) assert.equal(decodeURIComponent(x.headers.get('x-name')), pdf.name);
    }
  });
  test(room + ' shared files that could not be kept: the rest are, and the shelf is told how many are missing', async () => {
    const phone = { headers: { 'content-type': 'multipart/form-data; boundary=----MultipartBoundary--x----' } }, pdf = (n, text = '%PDF-1.7 x') => new File([text], n + '.pdf', { type: 'application/pdf' });
    const share = async (files, { full = [], blocked, to = 'share', box = 'shelf-inbox:' + root + (to.split('=')[1] || '') } = {}) => {
      const cache = saved([]), put = cache.put, stores = new Map([[box, cache]]); if (blocked) stores.get = () => { throw new Error('blocked'); };
      cache.put = async function (u, r) { if (full.includes(decodeURIComponent(r.headers.get('x-name')).slice(0, -4))) throw Object.assign(new Error('x'), { name: 'QuotaExceededError' }); return put.call(this, u, r); };
      const r = await worker(room, { stores }).post(root + to, files, phone);
      return [r.status, r.headers.get('location').slice(root.length), [...cache.m.values()].map((x) => decodeURIComponent(x.headers.get('x-name')).slice(0, -4)).join()];
    };
    assert.deepEqual(await share([pdf('가'), pdf('큰 글'), pdf('나')], { full: ['큰 글'] }), [303, '?shared=1#unshared=1', '가,나']);
    assert.deepEqual(await share([pdf('가'), pdf('빈 글', '')]), [303, '?shared=1#unshared=1', '가'], 'one that came empty');
    assert.deepEqual(await share([pdf('가'), pdf('나')], { blocked: true }), [303, '?shared=1#unshared=2', '']);
    assert.deepEqual(await share(null), [303, '?shared=1#unshared=', ''], 'the post did not come whole: how many, nobody knows');
    assert.deepEqual(await share([pdf('가'), pdf('나')], { to: 'share?0305=hqzkwmpt', full: ['나'] }), [303, '?0305#unshared=1', '가']);
    assert.deepEqual([await share([pdf('가')]), await share([])], [[303, '?shared=1', '가'], [303, '?shared=1', '']]);
  });
  if (room === 'r') test('/r/ a PDF shared to a 연구실 waits in the inbox of that very room, and its number opens; an address that names none is no room\'s', async () => {
    const pdf = new File(['%PDF-1.7 x'], '지어낸 글.pdf', { type: 'application/pdf' }), from = { headers: { 'content-type': 'multipart/form-data; boundary=----MultipartBoundary--x----' } };
    const sw = worker(room), r = await sw.post(root + 'share?0305=hqzkwmpt', [pdf], from);
    assert.deepEqual([r.headers.get('location'), sw.cache('shelf-inbox:' + root + 'hqzkwmpt').m.size, sw.cache('shelf-inbox:' + root)], [root + '?0305', 1, undefined]);
    const far = await sw.post(root + 'share?0305=hqzkwmpt', [pdf], { headers: { origin: 'https://elsewhere.invalid' } });
    assert.deepEqual([far.headers.get('location'), sw.cache('shelf-inbox:' + root + 'hqzkwmpt').m.size], [root + '?0305', 1]);
  });
  test(room + ' a failed PDF engine download fails the install and keeps the previous release', async () => {
    const worker2 = pdfjs + 'pdf.worker.min.js';
    for (const status of [503, 206, 200]) {
      const failure = () => new Response('error', { status, headers: { 'content-type': status === 200 ? 'text/html' : 'application/javascript' } });
      const sw = worker(room, { serve: (u) => (u === worker2 ? failure() : undefined) });
      await assert.rejects(sw.install(), /pdf\.worker/);
      assert.ok(!sw.self.ready && !sw.app().m.has(root));
    }
  });
}
