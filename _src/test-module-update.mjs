// An update from one release to the next, on the release's real files: an earlier release (this one with an older laws.js)
// is installed first. No server.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { worker, file, digest, release, bytes, ORIGIN, UNSAVED } from './lib-sw-harness.mjs';

for (const room of ['1502', '0608']) {
  const root = ORIGIN + '/' + room + '/', rel = release(room), html = file(room + '/index.html').toString();
  const law = Object.keys(rel.files).find((k) => k.startsWith('laws.js?'));
  const oldLaw = Buffer.from('export const syntheticLaw = "previous release";\n'), oldLawAt = 'laws.js?v=' + digest(oldLaw);
  const priorV = 'a0b1c2d3e4';
  const prior = {
    v: priorV,
    files: Object.fromEntries(Object.entries(rel.files).map(([k, h]) => (k === law ? [oldLawAt, digest(oldLaw)] : k.startsWith('app.js?') ? ['app.js?v=' + priorV, h] : [k, h]))),
  };
  const priorPage = html.replaceAll(rel.v, priorV).replace(law, oldLawAt);
  const js = (b) => new Response(b, { headers: { 'content-type': 'text/javascript' } });
  const servePrior = (u) => (u === root + 'release.json' ? Response.json(prior) : u === root ? new Response(priorPage) : u === root + oldLawAt ? js(oldLaw) : undefined);
  async function previous() {
    const stores = new Map(), sw = worker(room, { stores, version: priorV, serve: servePrior });
    await sw.install(); await sw.activate();
    assert.ok(sw.self.ready);
    return { stores, sw };
  }

  test(room + ' an update fetches only what changed: the list, the page and the changed module (the entry\'s bytes are reused)', async () => {
    const { stores } = await previous();
    const next = worker(room, { stores });
    await next.install(); await next.activate();
    assert.ok(next.self.ready);
    const asked = next.requests.map((r) => r.url.slice(root.length)).filter((u) => !u.includes('vendor/'));
    assert.deepEqual(asked.filter((u) => !u.endsWith('idx.json')).sort(), ['', 'release.json', law].sort());
    for (const [k, h] of Object.entries(rel.files)) if (!UNSAVED.includes(k.split('?')[0])) assert.equal(digest(await bytes(next.app().match(root + k))), h, k);
  });

  test(room + ' the earlier release\'s open tab keeps its own modules from its own copy after the update', async () => {
    const { stores } = await previous();
    const next = worker(room, { stores });
    await next.install(); await next.activate();
    next.requests.length = 0;
    assert.deepEqual(await bytes(next.open(root + oldLawAt)), oldLaw);
    assert.equal(digest(await bytes(next.open(root + law))), rel.files[law]);
    assert.equal(next.requests.length, 0);
    // with no tab left, only this release stays
    const alone = worker(room, { stores, tabs: [] });
    await alone.activate();
    assert.deepEqual([...stores.keys()].filter((k) => k.includes('-app-')), [next.prefix + '-app-' + rel.v]);
  });

  test(room + ' an update cut off midway keeps the earlier release whole and serving; the next try completes', async () => {
    const { stores, sw } = await previous();
    let cut = true;
    const next = worker(room, { stores, serve: (u) => (u === root + law && cut ? Promise.reject(new TypeError('network cut')) : undefined) });
    await assert.rejects(next.install(), /network cut/);
    assert.ok(!next.self.ready && !next.app().m.has(root));
    sw.offline();
    assert.equal(await (await sw.open(root, { mode: 'navigate' })).text(), priorPage);
    assert.deepEqual(await bytes(sw.open(root + oldLawAt)), oldLaw);
    cut = false; next.requests.length = 0;
    await next.install();
    assert.ok(next.self.ready);
    // (what the cut install had saved is kept: only the file that failed is fetched again)
    assert.deepEqual(next.requests.map((r) => r.url.slice(root.length)).filter((u) => !u.includes('vendor/') && !u.endsWith('idx.json')).sort(), ['', 'release.json', law].sort());
  });

  test(room + ' a stale file under the new address, or a list of another release, is never installed', async () => {
    const { stores } = await previous();
    const stale = worker(room, { stores, serve: (u) => (u === root + law ? js(oldLaw) : undefined) });
    await assert.rejects(stale.install(), /laws\.js/);
    assert.ok(!stale.self.ready);
    // the page (and so the worker) of one release, the list of the next: stop at once, the next registration does it
    const early = worker(room, { stores, version: priorV });
    await assert.rejects(early.install(), /release/);
    assert.deepEqual(early.requests.map((r) => r.url), [root + 'release.json']);
  });

  test(room + ' the page of the next release, opened before its worker is in, still gets its own bytes', async () => {
    const { sw } = await previous();
    // its changed module from the network (verified), its unchanged ones from the saved copy, the entry passed through
    assert.equal(digest(await bytes(sw.open(root + law))), rel.files[law]);
    assert.equal((await sw.open(root + 'app.js?v=' + rel.v)).ok, true);
    const same = Object.keys(rel.files).find((k) => k.startsWith('cite.js?'));
    sw.requests.length = 0;
    assert.equal(digest(await bytes(sw.open(root + same))), rel.files[same]);
    assert.equal(sw.requests.length, 0);
  });
}
