// 설정 › 초기화. 화면 설정 되돌리기 puts back what was chosen of the look and nothing a person made; 이 기기 초기화 clears this
// room's copies on this device only once the server has everything. The shipped app-reset.js, app.js, store.js and drafts.js run
// as they are, over a small IndexedDB, localStorage and cache storage; the server and the screen are played.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadPart } from './lib-module-harness.mjs';

const later = (r, result) => { r.result = result; queueMicrotask(() => r.onsuccess && r.onsuccess({ target: r })); return r; };
class Request {}
class Range { constructor(a, z) { this.a = a; this.z = z; } static bound(a, z) { return new Range(a, z); } has(k) { return k >= this.a && k <= this.z; } }
// a database whose transactions are written whole or not at all; cut: how many more it writes before the power goes. blind: it cannot
// tell the names of what it holds; broken: how many more it gives up at their end
function database() {
  const disk = {}, opened = new Set(), power = { cut: Infinity, blind: false, broken: 0 };
  const db = { close() {}, transaction(names, mode) {
    if (power.cut <= 0) throw Object.assign(new Error('no power'), { name: 'InvalidStateError' });
    if (mode === 'readwrite') power.cut--;
    const now = Object.fromEntries([].concat(names).map((n) => [n, new Map(disk[n] ||= new Map())])), t = { error: null };
    if (mode === 'readwrite' && power.broken > 0) { power.broken--; t.error = new Error('broken off'); }
    t.objectStore = (n) => { const its = now[n], all = (r) => [...its].filter(([k]) => !r || r.has(k)).sort(([a], [b]) => (a < b ? -1 : 1)); return {
      get: (k) => later(new Request(), structuredClone(its.get(k))), put: (v, k) => { its.set(k, structuredClone(v)); return later(new Request(), k); }, delete: (k) => { its.delete(k); return later(new Request()); }, clear: () => { its.clear(); return later(new Request()); },
      count: (k) => later(new Request(), its.has(k) ? 1 : 0), getAllKeys: (r) => { if (power.blind) { t.error = new Error('blind'); return new Request(); } return later(new Request(), all(r).map(([k]) => k)); }, getAll: (r) => later(new Request(), all(r).map(([, v]) => structuredClone(v))),
      openCursor: (r) => { const q = new Request(), rows = all(r); let i = 0; const go = () => later(q, i < rows.length ? { key: rows[i][0], value: rows[i][1], continue: () => { i++; go(); } } : null); go(); return q; },
    }; };
    t.abort = () => { t.off = true; };
    setTimeout(() => { if (t.error) t.onerror?.({ target: t }); if (t.off || t.error) return t.onabort?.(); if (mode === 'readwrite') Object.assign(disk, now); t.oncomplete && t.oncomplete(); }, 0);
    return t;
  } };
  return { disk, opened, power, indexedDB: { open: (n) => { opened.add(n); const r = {}; setTimeout(() => { r.result = db; r.onsuccess(); }, 0); return r; }, deleteDatabase: (n) => assert.fail('deleted ' + n) } };
}
const memory = (o) => ({ o, getItem: (k) => (k in o ? o[k] : null), setItem: (k, v) => { o[k] = String(v); }, removeItem: (k) => { delete o[k]; }, key: (i) => Object.keys(o)[i] ?? null, get length() { return Object.keys(o).length; } });

const LOOK = { 'shelf.mode': 'dark', 'shelf.railFold': '1', 'shelf.favs.open': '1', 'shelf.markFilter': 'star', 'shelf.paperView': 'list', 'shelf.citedYears': '3', 'shelf:cn-tab': 'main', 'shelf:ct-area': '민사', 'hwp:zoom': '1.4' };
// what other rooms, the Log and the homepage keep in the same browser
const OTHERS = { 'r0608:shelf.railFold': '1', 'r0608:shelf-owed': '[".",{}]', 'r0608:hwp:zoom': '2', 'log:list': '[1]', 'log:draft:1': '쓰던 글', 'log:token': 't', lang: 'ko', 'shelf:api': '' };
const ROW = ['쟁점', '판례', 'x'], ROWID = JSON.stringify(ROW);

for (const [dir, room] of [['site/shelf', '1502'], ['../0608', '0608']]) {
  const name = (s) => dir + ' ' + s;
  const FILE = 'a'.repeat(24), memoKey = `reading-memos:["${room}","${FILE}"]`, NEW = `evidence-sync:${room}:new`, evKey = `evidence:v1:["${room}",${ROWID}`, draftKey = `side-draft:v1:["${room}","d1"]`;
  const note = { id: 'm1', rev: 'v1', p: 0, end: 0, y: 0.5, category: '생각', body: '메모', quote: '', created: 1, updated: 1 };
  const draft = { v: 1, id: 'd1', title: '원고', blocks: [{ id: 'b', kind: 'body', text: '글', links: [] }], rev: 'r1', at: 1 };
  const PREFS = { textSize: 'l', fitText: false, paper: 'sepia', contrast: 'soft', cjFold: true, toc: false, side: 'marks', tocHalf: true, sideHalf: 'memos', rdV: 2, sort: 'name', lockAfter: '5', keep: 'recent', autoName: false, hl: '#FFE461' };

  // a device with everything on it and nothing unsent; answers: to each question in turn
  async function device({ answers = [], online = true, view = 'list', local = {}, kv = {}, uploads = [], stuck = {}, logout, me, others = false, inbox = [], plus = [], more = {}, own = {} } = {}) {
    const left = []; globalThis.SHELF_CONFIG = { room, api: 'https://server.invalid', leave: (day) => left.push(day) };
    const base = database(), log = [], asked = [], said = [], sheets = [], P = room === '1502' ? 'shelf-' : `shelf${room}-`;
    const here = `https://home.invalid/${room}/`;
    Object.assign(base.disk, {
      kv: new Map(Object.entries({ token: 'tk', prefs: PREFS, index: { files: [] }, state: { files: {} }, tabs: [{ id: FILE }], srcRecent: ['집회의 자유'], lockv: { h: 'x' }, uiPrefs: { v: { markNames: { 1: '꼭 인용' }, folderColor: { f: [1, 'red'] }, watch: [] } },
        [memoKey]: [note], ['notebook-sync:' + room]: { enabled: true, epoch: 'e', tag: 't', base: [[FILE, 'm1', 'v1']], pending: null, generation: 1 },
        [evKey]: { issue: ROW[0], kind: ROW[1], identity: ROW[2], rev: 'e1' }, ['evidence-sync:' + room]: { tag: 't', base: { [ROWID]: 'e1' } },
        [draftKey]: draft, ['side-draft-sync:' + room]: { base: { d1: ['r1'] } }, 'law:헌법': { d: 1 }, 'write:draft': '다듬던 글', ...kv }).filter(([, v]) => v !== undefined)),
      files: new Map([[FILE, { size: 3 }]]), thumbs: new Map([[FILE, 1]]), texts: new Map([[FILE, 1]]), marks: new Map([[FILE, { marks: [{ id: 'k', t: 1 }], pending: !!stuck.marks }]]),
    });
    const localStorage = memory({ ...LOOK, ...OTHERS, ['sd-last:' + room]: 'd1', ['lab-draft-type:' + room]: 'paper', 'shelf:write:from': 'x', ...local }), sessionStorage = memory({ 'shelf:down': '{}', 'log:s': '1' });
    const cached = new Map([[P + 'app-1', []], [P + 'app-2', []], [P + 'vendor', []], [P + 'fonts', []], ['shelf-inbox:' + here, inbox?.map((url) => ({ url }))], ...['shelf-app-9', 'shelf0608-app-9', 'shelf0224-vendor'].filter((n) => !n.startsWith(P)).map((n) => [n, []]), ['shelf-inbox:https://home.invalid/0224/', []], ['log-7', []]]);
    const caches = { keys: async () => [...cached.keys()], has: async (n) => cached.has(n), open: async (n) => ({ keys: async () => cached.get(n) || Promise.reject(new Error('blocked')), match: async () => new Response('%PDF-', { headers: { 'x-name': encodeURIComponent('받은 글.pdf') } }) }), delete: async (n) => { if (base.power.cut <= 0) throw new Error('no power'); return cached.delete(n); } };
    const workers = [here, 'https://home.invalid/log/', 'https://home.invalid/0224/'].map((scope) => ({ scope, on: true, unregister: async () => { base.power.cut > 0 && (workers.find((w) => w.scope === scope).on = false); } }));
    let bus; class BroadcastChannel { constructor(n) { this.n = n; if (n === 'shelf-reset-' + room) bus = this; } postMessage(m) { log.push('bus:' + m); if (m === 'who' && others) queueMicrotask(() => this.onmessage({ data: 'me' })); } }
    globalThis.localStorage = localStorage;   // (drafts.js is taken in by itself)
    let signed = true;
    const api = { base: () => 'https://server.invalid', hasToken: () => signed, after() {}, isOffline: (e) => e.code === 'offline', setLockedHandler() {}, setSignedOutHandler() {}, setReachHandler() {}, loadToken: () => new Promise(() => {}),
      me: async (ms) => { log.push('me'); assert.equal(ms, 8000); if (me) await me(); },
      logout: async (sure) => { log.push('logout'); m.sure = sure; if (logout) await logout(m); signed = false; } };
    const classes = new Set(['rail-folded']), els = { '.app': { classList: { remove: (c) => classes.delete(c), contains: (c) => classes.has(c) }, inert: false } };
    const document = { documentElement: { dataset: {}, classList: { toggle() {} }, style: { size: '1.1', setProperty(k, v) { this.size = v; } } }, body: {}, querySelector: (s) => els[s] || null, querySelectorAll: () => [], addEventListener() {} };
    const location = { href: here, origin: 'https://home.invalid', reload: () => log.push('reload') };
    const drafts = await import(new URL(dir + '/drafts.js', import.meta.url).href);
    // (the last modules of the app are not needed here: each one asked for answers with quiet functions)
    const quiet = (over = {}) => new Proxy(over, { get: (t, k) => (k in t ? t[k] : k === 'then' ? undefined : () => {}), has: () => true });
    const push = (k, fn) => async () => { log.push(k); if (online && !stuck[k]) await fn(); };
    const rest = {
      './app-marks.js': quiet({ syncMarksAll: push('marks', () => m.store.updateMarks(FILE, (r) => ({ ...r, pending: false }))) }), './app-list.js': quiet({ flushOps: push('ops', () => m.store.del('kv', 'pendingOps')) }),
      './app-places.js': quiet({ stateDirty: new Set(stuck.places ? [FILE] : []), pushState: push('places', () => {}) }),
      './evidence.js': { syncEvidence: async (o) => { log.push('evidence'); return m.evidenceRound ? m.evidenceRound(o) : online && !stuck.evidence ? (await m.store.put('kv', 'evidence-sync:' + room, { tag: 't', base: Object.fromEntries((await m.store.entries('kv', evKey)).map(([, r]) => [ROWID, r.rev])) }), 'complete') : 'retry'; } },
      './drafts.js': { ...drafts, syncDrafts: async () => { log.push('drafts'); if (online && !stuck.drafts) await m.store.put('kv', drafts.syncKey(room), { base: Object.fromEntries((await drafts.readAll(m.store, room)).map((d) => [d.id, [d.rev]])) }); return { status: 'complete' }; } },
      './app-favs.js': quiet({ queuesSent: async () => { log.push('queues'); return stuck.prefs ? 1 : 0; } }),
      './app-ui.js': quiet({ toast: (t) => said.push(t), hideToast() {}, confirmBox: async (...a) => { asked.push(a); return answers.shift() ?? false; }, rid: () => 'r' }),
    };
    const env = { ...Object.fromEntries((await import('node:fs')).readdirSync(new URL(dir, import.meta.url)).filter((f) => /\.js$/.test(f)).map((f) => ['./' + f, quiet()])), ...rest,
      api, FV: { q: {}, open: true },
      asIcons: () => view === 'icon', setFolderView: (v) => log.push('folders:' + v), setMarkFilter: (v) => { log.push('filter:' + v); delete localStorage.o['shelf.markFilter']; }, exportAllMarks() {}, openFile: (id) => log.push('open:' + id), afterSheet: (fn) => fn(),
      confirmBox: rest['./app-ui.js'].confirmBox, toast: rest['./app-ui.js'].toast, hideToast() {}, sheet: (html) => { const box = { html, querySelector: () => (box.list ||= {}) }; sheets.push(box); return box; },
      setTimeout: (fn, ms) => { const t = setTimeout(fn, ms === 400 ? 5 : ms); if (ms > 2000) t.unref(); return t; },   // (the answer of another window is waited for no longer than it takes here)
      runNotebookSync: async () => ({ status: 'complete' }), indexedDB: base.indexedDB, IDBRequest: Request, IDBKeyRange: Range, localStorage, sessionStorage, caches, BroadcastChannel, document, location, window: { caches, __shelfMode: (mode) => { m.mode = mode; } }, navigator: { onLine: online, userAgent: '', maxTouchPoints: 0, serviceWorker: { addEventListener() {}, getRegistrations: async () => workers } } };
    const m = { mode: 'dark', base, left, els, log, asked, said, sheets, local: localStorage.o, signIn: () => { signed = true; }, hear: (data) => bus.onmessage({ data }), session: sessionStorage.o, cached, workers, document, classes, kvNow: () => Object.fromEntries(base.disk.kv) };
    const mod = await loadPart(new URL(dir, import.meta.url), ['store.js', 'app.js', 'app-reset.js', ...plus], { ...env, ...more }, { expose: ['loadRest', 'signOutHere', 'resetLook', 'resetDevice', 'notebookInit', 'syncEvidenceNow'], importsFor: { 'app.js': { api }, 'app-given.js': own } });
    m.mod = mod; m.store = Object.fromEntries(['get', 'put', 'del', 'entries', 'updateMarks', 'replaceEvidence'].map((k) => [k, mod[k]]));
    await mod.loadRest();
    Object.assign(mod.S, { prefs: structuredClone(PREFS), sort: 'name', uploads, index: { folders: [], files: [{ id: FILE, name: '논문.pdf' }] } });
    mod.sizeText(); await mod.notebookInit(); log.length = 0;   // (as a started shelf is)
    m.all = () => JSON.stringify([Object.entries(base.disk).map(([k, v]) => [k, [...v].map(([a, b]) => [a, b])]), m.local, m.session, [...cached.keys()], workers.map((w) => w.on)]);
    return m;
  }
  const others = (m) => {
    for (const [k, v] of Object.entries(OTHERS)) assert.equal(m.local[k], v, k);
    assert.equal(m.session['log:s'], '1');
    for (const n of ['shelf-inbox:https://home.invalid/0224/', 'log-7', 'shelf0224-vendor', room === '1502' ? 'shelf0608-app-9' : 'shelf-app-9']) assert.ok(m.cached.has(n), n);
    assert.deepEqual(m.workers.slice(1).map((w) => w.on), [true, true]); assert.deepEqual([...m.base.opened], ['bookshelf']);
  };

  test(name('화면 설정 되돌리기: nothing before 되돌리기, nor after 취소'), async () => {
    const m = await device({ answers: [false] }), was = m.all();
    await m.mod.resetLook();
    assert.deepEqual([m.asked.length, m.asked[0][3], m.all() === was, m.log, m.mod.S.sort], [1, undefined, true, [], 'name']);
  });
  test(name('화면 설정 되돌리기: the look as at the start, at once; what was made, the lock, the names and the sign-in stay'), async () => {
    const m = await device({ answers: [true] }), was = m.kvNow();
    await m.mod.resetLook();
    assert.match(m.asked[0][1], /올린 파일, 표시, 메모는 그대로입니다\. 폴더는 다른 기기에서도 아이콘으로 보입니다\.$/);
    assert.deepEqual(Object.keys(LOOK).filter((k) => k in m.local), []);
    assert.deepEqual([m.mod.S.sort, m.classes.size, m.document.documentElement.style.size, m.mode, m.log], ['added', 0, 1, undefined, ['folders:icon', 'filter:']]);
    await new Promise((ok) => setTimeout(ok, 5));
    const { prefs, ...rest } = m.kvNow(), { prefs: old, ...before } = was;
    assert.deepEqual(rest, before);
    assert.deepEqual(prefs, { rdV: 2, lockAfter: old.lockAfter, keep: old.keep, autoName: old.autoName, hl: old.hl });
    assert.equal(m.local['sd-last:' + room], 'd1'); others(m);
    assert.equal(m.log.pop(), 'bus:look');
    const beside = await device(); beside.log.length = 0;   // (another window of the room: it takes the look over, and does not write the old one back with its next choice)
    await beside.store.put('kv', 'prefs', { ...prefs });
    await beside.hear('look');
    assert.deepEqual([beside.mod.S.prefs, beside.document.documentElement.style.size], [prefs, 1]);
    const icons = await device({ answers: [true], view: 'icon' });
    await icons.mod.resetLook();
    assert.deepEqual([/다른 기기/.test(icons.asked[0][1]), icons.log], [false, ['filter:']], 'nothing is said or sent of other devices when nothing changes there');
  });

  test(name('동기화 끄기 that cannot be read as the shelf opens is no 켜기: nothing goes until it can, and it is still off'), async () => {
    const off = { enabled: false, epoch: 'e', tag: '', base: [] }, waits = [];
    const m = await device({ kv: { ['notebook-sync:' + room]: off }, more: { setTimeout: (fn, ms) => { if (ms === 5000) waits.push(fn); return ms === 5000 ? 0 : setTimeout(fn, ms).unref(); } } });
    m.base.power.cut = 0; await m.mod.notebookInit(); m.base.power.cut = Infinity;
    await m.mod.syncEvidenceNow();
    assert.deepEqual([m.log, m.kvNow()['notebook-sync:' + room], waits.length], [[], off, 1]);
    assert.equal(m.mod.notebookInfo(), '동기화하지 못했습니다 · 잠시 뒤 다시 합니다');
    await waits.pop()(); await m.mod.syncEvidenceNow();
    assert.deepEqual([m.log, m.kvNow()['notebook-sync:' + room], m.mod.notebookInfo()], [[], off, '동기화 꺼짐']);
    // (a device that never chose and cannot note that it is on: likewise)
    await m.store.del('kv', 'notebook-sync:' + room); m.base.power.broken = 1; await m.mod.notebookInit();
    assert.deepEqual([m.mod.notebookInfo(), waits.length], ['동기화하지 못했습니다 · 잠시 뒤 다시 합니다', 1]);
    await waits.pop()(); assert.deepEqual([m.mod.notebookInfo(), m.kvNow()['notebook-sync:' + room].enabled], ['', true]);
  });

  test(name('이 기기 초기화: without internet it is said before anything is asked; 취소 changes nothing'), async () => {
    const off = await device({ online: false }), a = off.all();
    await off.mod.resetDevice();
    assert.deepEqual([off.asked.length, off.said, off.all() === a, off.log], [0, ['인터넷에 연결되면 초기화할 수 있습니다'], true, []]);
    const no = await device({ answers: [false] }), b = no.all();
    await no.mod.resetDevice();
    assert.deepEqual([no.asked[0][0], no.asked[0][3], no.all() === b, no.log], ['이 기기 초기화', true, true, []]);
  });
  test(name('이 기기 초기화: all sent, the device let go by the server, and only this room\'s things cleared'), async () => {
    const m = await device({ answers: [true], stuck: {}, kv: { pendingOps: [{ op: 'updateFile' }], [draftKey]: { ...draft, rev: 'r2' }, [evKey]: { issue: ROW[0], kind: ROW[1], identity: ROW[2], rev: 'e2' } } });
    await m.mod.resetDevice();
    assert.deepEqual([m.asked.length, m.sheets.length, m.sure, m.log.at(-1)], [1, 0, true, 'reload']);
    for (const k of ['marks', 'places', 'ops', 'evidence', 'drafts', 'queues']) assert.ok(m.log.indexOf(k) >= 0 && m.log.indexOf(k) < m.log.indexOf('logout'), k);
    assert.ok(m.log.indexOf('logout') < m.log.indexOf('bus:gone'));
    assert.deepEqual(m.kvNow(), { 'write:draft': '다듬던 글', [NEW]: 1 });   // (다듬기 is put away and has no way to the server from here: its words are left)
    assert.deepEqual(['files', 'thumbs', 'texts', 'marks'].map((s) => m.base.disk[s].size), [0, 0, 0, 0]);
    assert.deepEqual(Object.keys(m.local).sort(), [...Object.keys(OTHERS), 'shelf:write:from'].sort());
    assert.deepEqual([Object.keys(m.session), m.cached.size, m.workers[0].on], [['log:s'], 4, false]);
    others(m);
  });

  const FAR = 'b'.repeat(24);
  for (const [what, given, words] of [
    ['표시', { stuck: { marks: true } }, '논문 1편의 표시'],
    ['a memo not agreed with the server', { kv: { [memoKey]: [{ ...note, rev: 'v2' }] } }, '메모 1개'],
    ['a memo deleted here and not there', { kv: { [memoKey]: undefined } }, '메모 1개'],
    ['memos with their sync turned off', { kv: { ['notebook-sync:' + room]: { enabled: false, base: [] } } }, '메모 1개 (동기화 꺼짐)'],
    ['a memo kept under an issue', { stuck: { evidence: true }, kv: { [evKey]: { rev: 'e9' } } }, '메모 1개'],
    ['one memo of a paper, kept under an issue too', { stuck: { evidence: true }, kv: { [memoKey]: [{ ...note, rev: 'v2' }], [`evidence:v1:["${room}",${JSON.stringify(['쟁점', 'PDF', JSON.stringify([FILE, 0, 0, null, 'm1'])])}`]: { rev: 'e2' } } }, '메모 1개'],
    ['words of the 메모 screen that could not be stored', { local: { ['memo-late:' + room]: '[{"text":"쓰던 말"}]' } }, '메모 1개'],
    ['원고', { stuck: { drafts: true }, kv: { [draftKey]: { ...draft, rev: 'r9' } } }, '원고 1편'],
    ['the last words of a draft, kept late', { stuck: { drafts: true }, local: { [`shelf.draft-late:${room}:d2:w`]: JSON.stringify({ draft: { ...draft, id: 'd2' }, over: [''] }) } }, '원고 1편'],
    ['reading places', { stuck: { places: true } }, '읽던 위치 1편'],
    ['shelf changes', { stuck: { ops: true }, kv: { pendingOps: [{}, {}] } }, '책장 변경 2건'],
    ['choices', { stuck: { prefs: true } }, '즐겨찾기와 설정 변경 1건'],
    ['a file on its way up', { uploads: [{ status: 'up' }, { status: 'done' }] }, '올리는 중인 파일 1개'],
    ['a file refused, waiting for 다시 (one that cannot be taken at all is not)', { uploads: [{ status: 'error' }, { status: 'error', bad: true }] }, '올리지 못한 파일 1개'],
    ['a PDF shared to the app and not taken in', { inbox: ['https://home.invalid/x'] }, '올리지 못한 파일 1개'],
    ['a 한글 document not saved', { kv: { ['hwp:draft:' + FILE]: { at: 1 } } }, '저장 전 한글 문서 1개'],
    ['a memo being written', { local: { [`memo-draft:${memoKey}`]: '{"0":{}}' } }, '쓰던 메모가 있는 논문 1편'],
  ]) test(name('이 기기 초기화 stops for what is only here, and names it: ' + what), async () => {
    const m = await device({ answers: [true, true], ...given }), rows = () => [...m.base.disk.kv.keys()].sort();
    const before = rows(), local = { ...m.local };
    await m.mod.resetDevice();
    assert.deepEqual([m.asked.length, m.sheets.length, m.log.includes('logout'), m.log.includes('reload')], [1, 1, false, false], JSON.stringify(m.said));
    assert.deepEqual([...m.sheets[0].html.matchAll(/<li><span>(.*?)<\/span>/g)].map((x) => x[1]), [words]);
    assert.deepEqual([rows().filter((k) => k !== 'pendingOps' && !/"d2"/.test(k)), m.kvNow().token, m.workers[0].on, m.base.disk.files.size], [before.filter((k) => k !== 'pendingOps'), 'tk', true, 1]);
    for (const k of Object.keys(local)) if (!k.startsWith('shelf.draft-late')) assert.equal(m.local[k], local[k]);
    assert.equal(m.document.querySelector('.app').inert, false);
  });

  test(name('이 기기 초기화 with files shared to the app that cannot be counted: nothing is touched'), async () => {
    const m = await device({ answers: [true], inbox: null }), was = m.all();
    await m.mod.resetDevice();
    assert.deepEqual([m.said.at(-1), m.log.includes('logout'), m.log.includes('reload'), m.all() === was], ['초기화하지 못했습니다. 잠시 뒤 다시 해 주세요.', false, false, true]);
  });
  test(name('a 한글 document whose file is off the shelf has a question of its own, and stays on 취소'), async () => {
    const kv = { ['hwp:draft:' + FAR]: { at: 1 } }, no = await device({ answers: [true, false], kv });
    await no.mod.resetDevice();
    assert.deepEqual([no.asked.length, no.asked[1][3], no.log.includes('logout'), 'hwp:draft:' + FAR in no.kvNow()], [2, true, false, true]);
    assert.match(no.asked[1][1], /한글 문서 1개에 저장하지 않은 내용이 있습니다/);
    const yes = await device({ answers: [true, true], kv });
    await yes.mod.resetDevice();
    assert.deepEqual([yes.log.at(-1), 'hwp:draft:' + FAR in yes.kvNow()], ['reload', false]);
  });
  test(name('with no word from the server, or with another window open, nothing is touched'), async () => {
    const gone = await device({ answers: [true], logout: () => { throw Object.assign(new Error('x'), { code: 'offline' }); } });
    const kv = Object.keys(gone.kvNow()), local = { ...gone.local };
    await gone.mod.resetDevice();
    assert.deepEqual([gone.said.at(-1), Object.keys(gone.kvNow()), gone.local, gone.log.includes('reload')], ['서버에 닿지 않습니다 · 잠시 뒤 다시 해 주세요', kv, local, false]);
    assert.equal(gone.said[0], '이 기기에만 있는 것을 서버에 올리는 중입니다…');
    const silent = await device({ answers: [true], me: () => { throw Object.assign(new Error('x'), { code: 'offline' }); } }), as = silent.all();
    await silent.mod.resetDevice();
    assert.deepEqual([silent.said.at(-1), silent.all() === as, silent.log.slice(1)], ['서버에 닿지 않습니다 · 잠시 뒤 다시 해 주세요', true, ['me']], 'asked once, with a short limit, before anything long');
    const refused = await device({ answers: [true], logout: () => { throw Object.assign(new Error('x'), { code: 'http_500', status: 500 }); } });
    await refused.mod.resetDevice();
    assert.deepEqual([refused.said.at(-1), refused.log.includes('reload')], ['초기화하지 못했습니다. 잠시 뒤 다시 해 주세요.', false]);
    const two = await device({ answers: [true], others: true }), was = two.all();
    await two.mod.resetDevice();
    assert.deepEqual([two.said.at(-1), two.all() === was, two.log], ['다른 창에도 연구실이 열려 있습니다. 그 창을 닫고 다시 해 주세요.', true, ['bus:who']]);
  });
  test(name('a round of the 근거함 that ends after the wipe, in this window or another, deletes nothing on the server at the next sign-in'), async () => {
    const { syncEvidence } = await import(new URL(dir + '/evidence.js', import.meta.url));
    for (const beside of [false, true]) {
      const row = { issue: ROW[0], kind: ROW[1], identity: ROW[2], cite: 'x', rev: 'e1', at: 1 }, puts = []; let end;
      const request = async (path, body) => { if (body) puts.push(body); return { format: '0128-evidence', version: 1, room, tag: 't', rows: [row] }; };
      const m = await device({ answers: [true], logout: (d) => { if (!beside) { d.evidenceRound = () => new Promise((ok) => { end = ok; }); d.mod.syncEvidenceNow(); } } });
      await m.mod.resetDevice();
      assert.equal(m.log.at(-1), 'reload', 'not held up by it');
      await m.store.put('kv', 'evidence-sync:' + room, { tag: 't', base: { [ROWID]: 'e1' } }); end?.('complete');   // (written late: the agreed list, over a store without its rows)
      const rows = { ...m.store, evidenceRows: async () => (await m.store.entries('kv', evKey)).map(([, r]) => r) }, round = async () => { await m.mod.syncEvidenceNow(); return m.ended; };
      m.signIn(); await m.mod.notebookInit(); m.evidenceRound = async (o) => (m.ended = await syncEvidence({ ...o, store: rows, request }));
      assert.equal(await round(), 'complete');
      assert.deepEqual([puts.length, m.kvNow()[evKey]?.rev, NEW in m.kvNow()], [0, 'e1', false], 'the row comes back; the mark of a wiped device goes with the first whole round');
      await m.store.del('kv', evKey);
      await round();
      assert.deepEqual(puts.map((b) => b.rows), [[]], 'from then on a row deleted here is deleted there, as ever');
    }
  });
  // the server says that this room was given to someone else: what this device keeps may go, but for what was never sent
  const LATER = Date.now() + 30 * 86400000, UNSENT = { stuck: { marks: true }, kv: { index: { folders: [], files: [{ id: FILE, name: '논문.pdf' }] }, ['hwp:draft:' + FILE]: { at: 1, bytes: new Blob(['저장 전 문서']) }, [memoKey]: [{ ...note, rev: 'v2' }] }, inbox: ['https://home.invalid/x'], local: { [`memo-draft:${memoKey}`]: JSON.stringify({ 0: { at: { quote: '대목' }, body: '쓰던 말', topics: '' } }) } };
  const gives = async (until, given = {}) => {
    const parts = Object.assign({}, ...await Promise.all(['zipkit', 'drafts', 'draftmodel'].map((n) => import(new URL(`${dir}/${n}.js`, import.meta.url)))));
    const outs = [], went = [], location = { href: `https://home.invalid/${room}/`, origin: 'https://home.invalid', pathname: `/${room}/`, search: '', hash: '#cases=찾던 말', assign: (to) => went.push(to), replace: (to) => went.push(to), reload: () => went.push('reload') };
    const m = await device({ ...given, plus: ['app-given.js'], more: { ...parts, location, history: { replaceState: (s, _, to) => { location.hash = /#.*/.exec(to)?.[0] || ''; } }, URL, marksFile: async () => new File(['<html>'], '표시.html'), backupParts: async () => [new Blob(['{}'])], lateWords: async () => [], saveFile: async (f) => { outs.push(f); return given.out ?? true; } } });
    m.els['.gate-card'] = {}; const before = m.all();
    if (given.unreadable) Object.defineProperty(m.base.disk, 'marks', { get() { throw new Error('blocked'); } });
    m.card = () => (m.document.body.innerHTML || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
    const on = m.mod.given(until); await (given.lock ? given.lock(m, on) : on);
    const press = async (act) => { const b = { dataset: { act } }; await m.els['.gate-card'].onclick({ target: { closest: () => b } }); };
    return Object.assign(m, { outs, went, press, before, location });
  };
  test(name('given to someone else: nothing unsent, or the days are over: the copies may go at once, and nothing is asked'), async () => {
    const m = await gives(LATER); assert.deepEqual([m.left, m.asked, m.card(), m.went, m.location.hash], [[0], [], '', ['/r/?' + room], ''], 'nor does the address tell the next person what was looked for');
    const past = await gives(1, UNSENT); assert.deepEqual([past.left, past.asked, past.card()], [[0], [], '']);
  });
  test(name('given to someone else with something never sent: it is named and offered, and goes only when the person says so'), async () => {
    const m = await gives(LATER, { ...UNSENT, answers: [false, true] });
    assert.match(m.card(), /보내지 못한 내용이 있습니다\. .*논문 1편의 표시.*지우기 받아 두기/); for (const w of ['올리지 못한 파일 1개', '저장 전 한글 문서 1개', '메모 1개', '쓰던 메모가 있는 논문 1편']) assert.ok(m.card().includes(w), w + ': ' + m.card());
    assert.deepEqual([m.left, m.all() === m.before], [[], true]);
    await m.press('drop'); assert.deepEqual([m.left, m.asked.at(-1)[3]], [[], true], '취소: still here');
    await m.press('drop'); assert.deepEqual(m.left, [0]);
  });
  test(name('받아 두기: all of it in one file, and the copies stay until the person says that the file came'), async () => {
    const m = await gives(LATER, { ...UNSENT, answers: [false, true] });
    await m.press('keep'); assert.deepEqual([m.outs.length, m.left, m.all() === m.before], [1, [], true]);
    const zip = Buffer.from(await m.outs[0].arrayBuffer()).toString(); for (const n of ['표시.html', `메모-${room}.json`, '쓰던 메모 논문.pdf.txt', '쓰던 말', '저장 전 문서', '받은 글.pdf']) assert.ok(zip.includes(n), n);
    await m.press('keep'); assert.deepEqual([m.outs[0] === m.outs[1], m.left], [true, [0]]);
    const no = await gives(LATER, { ...UNSENT, answers: [true], out: false }); await no.press('keep'); assert.deepEqual([no.asked.length, no.left], [0, []], 'the share sheet closed: nothing is asked, nothing goes');
  });
  test(name('given to someone else with something never sent, and nobody here to be known for its owner: it stays unseen until the server\'s day'), async () => {
    for (const kv of [{ token: undefined }, { lockv: undefined }]) { const m = await gives(LATER, { ...UNSENT, kv: { ...UNSENT.kv, ...kv } }); assert.deepEqual([m.left, m.card()], [[LATER], '']); }
    const m = await gives(LATER, { ...UNSENT, unreadable: true }); assert.deepEqual([m.left, m.card()], [[LATER], ''], 'what cannot be read is not taken for nothing');
  });
  test(name('given to someone else while the lock stands: what is left is shown only once it is opened; the new user goes on without it'), async () => {
    let ask, other; const own = { lockShown: true, showLock: (o) => { ask = o; }, el: (tag, cls, text) => ({ text }) };
    const locked = (then) => gives(LATER, { ...UNSENT, own, lock: async (m, on) => { m.els['.lock-gate .gate-card'] = { append: (b) => { other = b; } }; for (let i = 0; i < 60 && !other; i++) await new Promise((ok) => setTimeout(ok, 5)); assert.equal(m.card(), ''); await then(on); } });
    const his = await locked((on) => { ask.onOpen(); return on; }); assert.match(ask.message, /쓰던\s분은 비밀번호를/); assert.deepEqual([his.left, /보내지 못한/.test(his.card())], [[], true]);
    other = null; const hers = await locked(() => other.onclick()); assert.deepEqual([other.text, hers.left, hers.card()], ['새 사용자로 들어가기', [LATER], '']);
  });

  // the page after this one, over what it left: a store.js of its own, the same database, the same storage beside it
  const nextPage = (m) => loadPart(new URL(dir, import.meta.url), ['store.js'], { indexedDB: m.base.indexedDB, IDBRequest: Request, IDBKeyRange: Range, localStorage: memory(m.local) });
  const TROUBLE = { 'cannot tell what it holds': (p) => { p.blind = true; }, 'breaks off in the middle': (p) => { p.broken = 99; }, 'takes nothing any more': (p) => { p.cut = 0; } }, well = (p) => Object.assign(p, { cut: Infinity, blind: false, broken: 0 });
  const MEMOS = [memoKey, evKey, 'notebook-sync:' + room, 'evidence-sync:' + room].sort(), WRITTEN = [NEW, 'write:draft'].sort();
  for (const [act, left] of [['signOutHere', MEMOS], ['resetDevice', WRITTEN]]) for (const [how, trouble] of Object.entries(TROUBLE)) test(name(`${act}, and the database ${how}: nothing that should stay is lost, and the rest is gone before the next page reads anything`), async () => {
    const whole = (m) => m.base.disk.files.size + m.base.disk.marks.size;
    for (const first of [(store) => store.get('kv', 'token'), (store) => store.put('kv', 'token', 'new')]) {   // (the start of the app; or a sign-in made before anything was read)
      const m = await device({ answers: [true], logout: (d) => trouble(d.base.power) }), was = Object.keys(m.kvNow()).sort();
      await m.mod[act]();
      assert.equal(m.log.at(-1), 'reload'); assert.deepEqual([Object.keys(m.kvNow()).sort(), whole(m)], [was, 2], 'all or none');
      const soon = await nextPage(m);
      for (const k of ['token', 'index', 'prefs']) await assert.rejects(soon.get('kv', k), 'what should be gone is not shown meanwhile');
      well(m.base.power);
      const got = await first(await nextPage(m)), kv = m.kvNow();
      assert.equal(got, undefined); if (kv.token === 'new') delete kv.token;
      assert.deepEqual([Object.keys(kv).sort(), whole(m)], [left, 0]); others(m);
      await (await nextPage(m)).put('kv', 'index', 1); await (await nextPage(m)).get('kv', 'token'); assert.equal(m.kvNow().index, 1, 'once');
    }
  });
  test(name('a database that breaks off once is asked again at once'), async () => {
    const m = await device({ answers: [true], logout: (d) => { d.base.power.broken = 1; } });
    await m.mod.signOutHere();
    assert.deepEqual([Object.keys(m.kvNow()).sort(), m.base.disk.files.size, m.log.at(-1)], [MEMOS, 0, 'reload']); others(m);
  });
}
