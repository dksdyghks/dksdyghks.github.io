import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadPart } from './lib-module-harness.mjs';

// 즐겨찾기 of cases and articles as shipped (app-favs.js with app-law-favs.js): their keys, what is kept, the button, the lists,
// and what goes to a server that keeps them and to one from before them. DOM and storage are simulated; every case is invented.
const EXPOSE = ['FV', 'favSet', 'favPush', 'queuesSent', 'namesOf', 'favMerge', 'favList', 'favSec', 'caseFav', 'artFav', 'headOf', 'NOW'];
const wait = (ms = 0) => new Promise((r) => setTimeout(r, ms));
for (const dir of ['site/shelf', '../1502', '../0608']) {
  const [laws, cases] = await Promise.all(['laws', 'cases'].map((f) => import(new URL(`${dir}/${f}.js`, import.meta.url))));
  const setup = async (ctx = {}) => {
    const heard = [], toasts = [], asked = [], kept = new Map();
    const env = {
      laws, cases, precq: { nowOf: async (c, no) => ctx.now?.[no] || '' }, lead: async () => ctx.ix || null, hjq: { decision: async (no) => (ctx.found?.[no] ? { no, result: ctx.found[no] } : null) },
      UI: { q: ctx.ui || {} }, KH: { q: ctx.hidden || {} }, uiPush: async () => { asked.push('prefs'); }, kciPush: async () => { asked.push('hidden'); }, kciHiddenReady: async () => { asked.push('read'); },
      ROOM: '1502', LOCAL_KCI: true, window: { addEventListener() {} }, navigator: { onLine: true },
      document: { querySelector: () => null, querySelectorAll: () => [], addEventListener: (t, fn) => heard.push(fn) },
      matchMedia: () => ({ matches: true }), publicLinks: {}, I: { bookmark: '★' }, localStorage: { getItem: () => '1', setItem() {} },
      $: (q, el) => el.querySelector(q), esc: (s) => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;'),
      papers: { mainTitle: (s) => s, norm: (s) => s, doiKey: (s) => s }, kci: {}, kciq: {}, recSoon() {},
      store: { updateFavorites: async (ch) => { for (const k in ch) kept.set(k, ch[k]); } },
      api: { hasToken: () => true, putFavs: async (q) => { asked.push(q); return ctx.server(q); } },
      toast: (m, ms, act) => toasts.push({ m, act }), shelfTitles: () => new Map(), matchingFile: () => null, kciHidden: () => false,
      kciHouse: () => '', kciWhen: () => '', kciWho: () => '', kciIssue: () => '', titleHtml: (t, m) => t + (m || ''), byLine: () => '', paperShortcut: () => '',
      clearTimeout() {}, setTimeout: (fn, ms) => (ms === 800 ? 0 : setTimeout(fn, ms)),
    };
    const m = await loadPart(new URL(dir, import.meta.url), ['app-favs.js', 'app-law-favs.js'], env, { expose: EXPOSE });
    return { m, heard, toasts, asked, kept };
  };
  const button = (html) => { const at = (n) => (new RegExp(n + '="([^"]*)"').exec(html) || [])[1]; const b = { dataset: { fav: at('data-fav'), fx: at('data-fx').replace(/&quot;/g, '"').replace(/&amp;/g, '&') }, closest: () => null }; return { target: { closest: (q) => (q === '[data-fx]' ? b : null) }, stopPropagation() {} }; };
  const hj = { no: '2019헌바1', date: '20200227', name: '가상법 제3조 위헌소원', nick: '가상 사건' }, sup = { no: '2015다200000', court: '대법원', date: '20180322', name: '손해배상(기)' };

  test(`${dir} one key for one case and one article, however it is written`, async () => {
    const { m } = await setup(), k = (r) => m.caseFav(r)?.key, a = (r) => m.artFav(r)?.key;
    assert.deepEqual(m.caseFav(hj), { key: 'c:2019헌바1', x: { no: '2019헌바1', court: '헌법재판소', date: '2020-02-27', name: '가상 사건' } });
    assert.equal(k({ no: '1997헌마12' }), 'c:97헌마12');
    assert.equal(k({ no: '2015다200000,200017', court: '대법원' }), 'c:2015다200000');
    assert.equal(k({ no: '2018누12345', court: '서울고법' }), 'c:서울고등법원|2018누12345');
    assert.equal(k({ no: '사건' }), undefined);
    assert.equal(a({ law: '공직선거법', art: 59, sub: 0, para: 1 }), 'l:공직선거법|59|0');
    assert.equal(a({ law: '대한민국헌법', art: 21 }), a({ law: '헌법', art: 21, sub: 0 }));
    assert.equal(a({ law: '공직선거법', art: 250, sub: 2 }), 'l:공직선거법|250|2');
    assert.equal(a({ law: '공직선거법', art: '전문' }), undefined);
  });

  test(`${dir} a press keeps it, a second takes it away, 되돌리기 puts it back in its place`, async () => {
    const { m, heard, toasts, kept } = await setup();
    const press = async () => { for (const f of heard) f(button(m.caseRowFav('<i>', hj))); await wait(5); };
    await press(); assert.equal(m.FV.map['c:2019헌바1'].on, true); assert.equal(kept.get('c:2019헌바1').x.name, '가상 사건'); assert.equal(toasts.at(-1).m, '즐겨찾기에 넣었습니다');
    const since = m.FV.map['c:2019헌바1'].x.since; assert.ok(m.isFav({ no: '2019헌바1' }));
    assert.match(m.caseRowFav('<i>', hj), /aria-pressed="true"/);
    // (a screen reader hears whose button it is; in its own sheet the word is enough)
    assert.match(m.caseRowFav('<i>', hj), /aria-label="즐겨찾기: 가상 사건"/); assert.match(m.artRowFav('<i>', { law: '공직선거법', art: 250, sub: 2 }), /aria-label="즐겨찾기: 공직선거법 제250조의2"/);
    await press(); assert.equal(m.FV.map['c:2019헌바1'].on, false); assert.equal(toasts.at(-1).m, '즐겨찾기에서 뺐습니다'); assert.ok(!m.isFav(hj));
    toasts.at(-1).act.fn(); assert.equal(m.FV.map['c:2019헌바1'].x.since, since);
  });

  test(`${dir} each list holds its own kind; the papers' list none of the others; the seeds all, the last first`, async () => {
    const { m } = await setup();
    m.favSet('k:ART001000001', true, { t: '가상의 논문', kci: 'ART001000001', since: 1 });
    m.favSet('c:2019헌바1', true, { ...m.caseFav(hj).x, since: 3 }); m.favSet('l:공직선거법|59|0', true, { law: '공직선거법', art: 59, sub: 0, head: '선거운동기간', since: 2 });
    assert.deepEqual(m.favList().map((e) => e.k), ['k:ART001000001']); assert.deepEqual(m.CASES.list().map((e) => e.k), ['c:2019헌바1']); assert.deepEqual(m.ARTICLES.list().map((e) => e.k), ['l:공직선거법|59|0']);
    const s = m.lawSeeds(); assert.deepEqual(s.slice(0, 2), [{ no: '2019헌바1', name: '가상 사건' }, { law: '공직선거법', art: 59, sub: 0 }]); assert.equal(s[2].x.t, '가상의 논문');
  });

  test(`${dir} the list of cases: five, 모두 보기 with its unit, what changed one since said`, async () => {
    const { m } = await setup({ now: { '2015다200000': '2020다300000로 변경' } });
    for (let i = 1; i < 7; i++) m.favSet(`c:2019헌바${i}`, true, { no: `2019헌바${i}`, court: '헌법재판소', date: '2020-02-27', name: '사건 ' + i, since: i });
    m.favSet('c:2015다200000', true, { ...m.caseFav(sup).x, since: 9 });
    const span = { said: '', insertAdjacentHTML(w, h) { this.said += h; } }, row = { dataset: { fk: 'c:2015다200000' }, isConnected: true, querySelector: (q) => (q === '.lrow > span' ? span : null) };
    const sec = { innerHTML: '', querySelectorAll: () => [row] };
    m.FV.open.c = m.FV.open.l = true; m.favSec(sec, m.CASES); assert.equal(sec.innerHTML.match(/class="lrow /g).length, 5); assert.match(sec.innerHTML, /모두 보기 · 7건/); assert.doesNotMatch(sec.innerHTML, /원문 있는/);
    await wait(5); assert.match(span.said, /pq-now">2020다300000로 변경/);
    m.favSec(sec, m.CASES); assert.match(sec.innerHTML, /pq-now">2020다300000로 변경/);   // (drawn again, it is there at once)
    m.favSec(sec, m.ARTICLES); assert.equal(sec.innerHTML, ''); assert.equal(sec.hidden, true);
  });

  test(`${dir} the list of cases: how the court decided and what changed it, of one in no row of the index too; not reached, asked again`, async () => {
    const ctx = { ix: null, found: { '2020헌바8': '합헌', '2020헌바9': '헌법불합치, 각하' } }, { m } = await setup(ctx);
    for (const no of ['2020헌바7', '2020헌바8', '2020헌바9']) m.favSet('c:' + no, true, { no, court: '헌법재판소', date: '2020-02-27', name: '사건', since: 1 });
    const said = async () => { const out = {}, row = (no) => { const span = { insertAdjacentHTML(w, h) { out[no] = (out[no] || '') + h; } }; return { dataset: { fk: 'c:' + no }, isConnected: true, querySelector: (q) => (q === '.lrow > span' ? span : null) }; }; m.CASES.drawn({ querySelectorAll: () => ['2020헌바7', '2020헌바8', '2020헌바9'].map(row) }); await wait(5); return out; };
    assert.deepEqual(await said(), {});   // (the index is not to be had: nothing said — and nothing taken for unchanged)
    ctx.ix = { rows: [{ no: '2020헌바7', res: '합헌', now: '2022헌바1 위헌' }], at: new Map([['2020헌바7', 0]]), was: { '2020헌바8': '2023헌바2 헌법불합치' } };
    const out = await said(); assert.match(out['2020헌바7'], /<em>합헌<\/em>.*pq-now">2022헌바1 위헌/); assert.match(out['2020헌바8'], /<em>합헌<\/em>.*pq-now">2023헌바2 헌법불합치/); assert.match(out['2020헌바9'], /cn-hot">헌법불합치, 각하/);
    assert.match(m.CASES.row({ k: 'c:2020헌바8', x: { no: '2020헌바8', name: '사건' } }), /pq-now">2023헌바2 헌법불합치/);
  });
  test(`${dir} a judgment's row leads with the court's words on what it is about; one key for a number written with 등, (병합) or ·`, async () => {
    const { m } = await setup(), n = (name, o) => m.namesOf({ no: '2018다200000', name, ...o }), k = (no) => m.caseFav({ no, court: '대법원' })?.key;
    assert.deepEqual(n('손해배상(기)[가상의 표현으로 인한 책임이 문제된 사건]'), { name: '가상의 표현으로 인한 책임이 문제된 사건', under: '손해배상(기)' });
    assert.deepEqual(n('부당이득금반환(공개된 정보를 모아 제3자에게 제공한 사건)'), { name: '공개된 정보를 모아 제3자에게 제공한 사건', under: '부당이득금반환' });
    // (what the court says kept cut short, or opening with an old law's name: the case's own name leads, those words under it)
    for (const [s, name, words] of [['업무방해[가상 법리의 범위가 문제된', '업무방해', '가상 법리의 범위가 문제된'], ['과징금부과처분취소[구 「가상법」 제3조의 해석이 문제된 사건]', '과징금부과처분취소', '구 「가상법」 제3조의 해석이 문제된 사건']]) { assert.deepEqual(n(s), { name, under: '', words }); assert.match(m.caseLine({ ...sup, name: s }), new RegExp(`<b[^>]*>${name}</b>.*lr-o[^>]*>${words}<`)); }
    for (const s of ['손해배상(기)', '업무방해(인정된 죄명: 업무방해 방조)', '도시관리계획(체육시설)폐지결정취소청구', '등록무효(특)']) assert.deepEqual(n(s), { name: s, under: '' });
    assert.match(m.caseLine({ ...sup, name: '손해배상(기)[가상의 표현이 문제된 사건]' }), /<b>가상의 표현이 문제된 사건<\/b><span[^>]*>대법원 2018\.\s3\.\s22\. 선고 2015다200000 · 손해배상\(기\)/);
    for (const s of ['2018다200000 등', '2018다200000(병합)', '2018다200000(본소)', '2018다200000·200017', '2018다200000, 200017']) assert.equal(k(s), 'c:2018다200000', s);
  });
  test(`${dir} before a sign-out the choices, what is 관심 없음 and the bookmarks are sent, and what stays behind is counted`, async () => {
    const old = await setup({ server: () => null, ui: { watch: 1 }, hidden: { 'c:2019헌바7': 1 } }); await old.m.favSet('c:2019헌바1', true, hj);
    assert.equal(await old.m.queuesSent(), 3); assert.deepEqual(old.asked.slice(0, 3), ['prefs', 'read', 'hidden']);
    const all = await setup({ server: (q) => ({ fav: q }) }); for (let i = 0; i < 130; i++) await all.m.favSet(`c:2019헌바${i}`, true, { no: `2019헌바${i}` }); assert.equal(await all.m.queuesSent(), 0);
  });

  test(`${dir} a row always says what changed the case, and opens it`, async () => {
    const { m } = await setup();
    assert.match(m.caseLine({ ...hj, now: '2022헌가1로 변경', line: '까닭' }), /data-case-open="2019헌바1".*pq-now">2022헌가1로 변경.*lr-o[^>]*>까닭/);
    assert.match(m.caseLine(sup), /data-court-open="대법원 2018-03-22 2015다200000".*대법원 2018\.\s3\.\s22\. 선고 2015다200000/);
    assert.match(m.caseLine({ ...hj, now: '2022헌가1로 변경' }, false, '<i class="kci-x"></i>'), /pq-now">2022헌가1로 변경.*data-fav="c:2019헌바1".*<i class="kci-x"><\/i><\/div>$/);   // (추천's own button after it)
    assert.equal(m.keyOf({ law: '집회 및 시위에 관한 법률', art: 11 }), 'l:' + laws.lawId('집회 및 시위에 관한 법률') + '|11|0'); assert.match(m.keyOf({ law: '집회 및 시위에 관한 법률', art: 11 }), /^[cl]:\S{2,200}$/); assert.equal(m.keyOf(hj), 'c:2019헌바1');
    assert.match(m.artLine({ law: '헌법', art: 21, sub: 0, label: '헌법 제21조 제1항' }), /data-lq="헌법 제21조 제1항".*data-fav="l:헌법\|21\|0"/);
  });

  test(`${dir} a server that keeps them empties the queue; one from before them leaves them waiting, asked once`, async () => {
    const all = await setup({ server: (q) => ({ fav: q }) });
    await all.m.favSet('c:2019헌바1', true, hj); await all.m.favPush(); assert.deepEqual(Object.keys(all.m.FV.q), []);
    const old = await setup({ server: (q) => ({ fav: Object.fromEntries(Object.entries(q).filter(([k]) => /^[kndt]:/.test(k))) }) });
    for (let i = 0; i < 120; i++) await old.m.favSet(`c:2019헌바${i}`, true, { no: `2019헌바${i}` });
    await old.m.favSet('k:ART001000001', true, { t: '가상의 논문', kci: 'ART001000001' });
    await old.m.favPush(); await wait(20);
    assert.ok('k:ART001000001' in old.asked[0]);   // (the papers go first)
    assert.equal(Object.keys(old.m.FV.q).length, 120); assert.ok(!('k:ART001000001' in old.m.FV.q)); assert.ok(old.asked.length <= 2, 'asked ' + old.asked.length);
    assert.equal(old.m.CASES.list().length, 120);
  });

  test(`${dir} another device's cases and articles are taken in, the newest word winning`, async () => {
    const { m } = await setup();
    m.favMerge({ 'c:2019헌바1': { at: 5, on: true, x: { no: '2019헌바1', name: '가상 사건' } }, 'k:ART001000001': { at: 5, on: true, x: {} } });
    assert.ok(m.FV.map['c:2019헌바1'].on); assert.ok(!m.FV.map['k:ART001000001']);
    m.favMerge({ 'c:2019헌바1': { at: 4, on: false } }); assert.ok(m.FV.map['c:2019헌바1'].on);
    m.favMerge({ 'c:2019헌바1': { at: 6, on: false } }); assert.ok(!m.FV.map['c:2019헌바1'].on);
  });
}

test('the index of recommendations: not reachable is none, never an error; every room has a way to it', async () => {
  for (const d of ['site/shelf', '../1502', '../0608', '../0224']) {
    const { lead } = await loadPart(new URL(d, import.meta.url), 'lead.js', { openIndex: () => ({ version: async () => { throw new Error('off'); }, part: async () => { throw new Error('off'); } }) });
    assert.equal(await lead(), null, d);
  }
});

test('the list of what an index holds, never answered, is given up: the next question asks again', async () => {
  for (const d of ['site/shelf', '../1502', '../0608', '../0224']) {
    const waits = [], hung = []; const { openIndex } = await loadPart(new URL(d, import.meta.url), 'precq.js', { store: { get: async () => null, put: async () => {}, keys: async () => [], del: async () => {} }, laws: {}, terms: {}, navigator: { onLine: true },
      AbortSignal: { timeout: (ms) => { waits.push(ms); const c = new AbortController(); setTimeout(() => c.abort(), 5); return c.signal; } }, fetch: (u, o) => { hung.push(String(u)); return new Promise((_, no) => o.signal?.addEventListener('abort', () => no(new Error('timeout')))); } });
    const { version } = openIndex(new URL('https://home.invalid/lead/'), 'ld', async () => {}), first = await Promise.race([version(), wait(500).then(() => 'hangs')]);
    assert.equal(first, null, d); assert.ok(waits[0] >= 5000 && waits[0] <= 30000); await version(); assert.equal(hung.length, 2);
  }
});
