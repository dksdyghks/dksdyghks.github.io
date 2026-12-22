// The writing pane itself (sidedraft.js), run as shipped over a stand-in page: which draft a new device opens, what its state
// line says of each, and that no word typed is lost when another draft takes its place or the page goes away. And two small
// things of the shelf seen beside it: the select bar's 인용 복사 keeps its word, an empty shelf speaks of 파일.
import { test, mock } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadPart } from './lib-module-harness.mjs';

const noop = () => {}, tick = async (n = 40) => { for (let i = 0; i < n; i++) await Promise.resolve(); };
// an element that remembers what it is given; its parts are made as they are asked for, one a selector
function element() {
  const parts = new Map(), on = {};
  let html = '';
  const e = { on, value: '', textContent: '', hidden: false, dataset: {}, style: {}, scrollTop: 0, scrollHeight: 32,
    classList: { add: noop, remove: noop, toggle: noop, contains: () => false }, setAttribute: noop, focus: noop, remove: noop, append: noop, appendChild: noop,
    addEventListener: (t, f) => (on[t] ||= []).push(f), contains: () => false,
    querySelector: (q) => { if (!parts.has(q)) parts.set(q, element()); return parts.get(q); }, querySelectorAll: () => [],
    get innerHTML() { return html; },
    set innerHTML(v) { html = v; const m = /value="([^"]*)" selected/.exec(v); if (m) e.value = m[1]; } };   // (a <select> drawn again shows its selected one)
  e.fire = (t, ev = {}) => Promise.all((on[t] || []).map((f) => f({ target: e, ...ev })));
  return e;
}

for (const dir of ['site/shelf/', '../1502/', '../0608/']) {
  const D = await import(new URL(dir + 'drafts.js', import.meta.url)), M = await import(new URL(dir + 'draftmodel.js', import.meta.url)), room = '1502';
  async function open(kept = [], sync) {
    const kv = new Map([...kept.map((d) => [D.keyOf(room, d.id), d]), ...(sync ? [[D.syncKey(room), sync]] : [])]), ls = new Map(), win = {}, asked = [];
    let gate = null, broken = false;
    const localStorage = { get length() { return ls.size; }, key: (i) => [...ls.keys()][i] ?? null, getItem: (k) => ls.get(k) ?? null, setItem: (k, v) => ls.set(k, String(v)), removeItem: (k) => ls.delete(k) };
    globalThis.localStorage = localStorage;   // (drafts.js, taken in as it is, reads the page's own)
    const store = { get: async (s, k) => structuredClone(kv.get(k)), put: async (s, k, v) => { kv.set(k, structuredClone(v)); },
      entries: async (s, p) => { asked.push(p); return [...kv].filter(([k]) => k.startsWith(p)).map(([k, v]) => [k, structuredClone(v)]); },
      swap: async (s, k, rev, v) => { if (gate) await gate; if (broken) throw new Error('full'); if ((kv.get(k)?.rev || '') !== rev) return false; v ? kv.set(k, structuredClone(v)) : kv.delete(k); return true; } };
    const pane = element(), host = element(), root = element();
    host.querySelector = () => null;
    const { open } = await loadPart(new URL(dir, import.meta.url), 'sidedraft.js', { ...D, readKept: D.readAll, ...M, ...await import(new URL(dir + 'docmodel.js', import.meta.url)), M, fileCite: () => '', localStorage,
      document: { createElement: () => pane, addEventListener: noop, removeEventListener: noop, activeElement: null, visibilityState: 'visible' },
      addEventListener: (t, f) => { win[t] = f; }, removeEventListener: noop });
    await open({ rd: { root, host, dead: false }, room, store });
    const title = pane.querySelector('.sd-title'), pick = pane.querySelector('.sd-pick');
    return { kv, ls, asked, pick, win, title,
      state: () => pane.querySelector('.sd-state').textContent,
      type: (v) => { title.value = v; return title.fire('input', { target: { value: v } }); },
      choose: (id) => { pick.value = id; return pick.fire('change'); },
      fresh: () => { const b = { dataset: { sd: 'new' }, closest: (q) => (q === '[data-sd]' ? b : null) }; return pane.fire('click', { target: b }); },
      slow: () => { let go; gate = new Promise((r) => { go = () => { gate = null; r(); }; }); return go; },
      fail: (v) => { broken = v; },
      titles: () => [...kv].filter(([k]) => k.startsWith(D.prefix(room))).map(([, v]) => v.title).sort(),
      arrive: async (d) => { kv.set(D.keyOf(room, d.id), d); await D.desk.pane.took(d.id); },
      close: () => { pane.fire('click', { target: { dataset: { sd: 'close' }, closest: (q) => (q === '[data-sd]' ? { dataset: { sd: 'close' }, closest: () => null } : null) } }); return D.desk.leaving; },
      done: (base) => D.desk.pane.done(base, new Map()) };
  }
  const draft = (id, title, at) => ({ ...M.create(title), id, rev: 'r-' + id, at });
  const three = () => [draft('a', '옛 글', 1000), draft('b', '중간 글', 2000), draft('c', '어제 쓰던 글', 3000)];
  const synced = { a: ['r-a'], b: ['r-b'], c: ['r-c'] };
  const onDesk = (name, fn) => test(dir + ' ' + name, async (t) => {
    mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1e6 });
    const was = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
    t.after(() => { mock.timers.reset(); D.desk.pane = null; if (was) Object.defineProperty(globalThis, 'localStorage', was); else delete globalThis.localStorage; });
    await fn(t);
  });

  onDesk('a new device opens the draft written last, whatever the order they come in, and never over words typed meanwhile', async () => {
    const p = await open();
    for (const d of three()) { await p.arrive(d); assert.equal(p.title.value, '', 'none is chosen before all are here'); }
    await p.done(synced);
    assert.equal(p.title.value, '어제 쓰던 글');
    const q = await open();
    await q.type('새로 쓰는 글');
    for (const d of three()) await q.arrive(d);
    await q.done(synced);
    assert.equal(q.title.value, '새로 쓰는 글');
    // opened while they are still coming (or after a first round cut short): the last of them once all are here, unless one is written in or chosen
    for (const [what, title] of [[null, '어제 쓰던 글'], [(p) => p.type('고친 말'), '고친 말'], [(p) => p.choose('a'), '옛 글']]) {
      const s = await open(three().slice(0, 2), { base: { a: ['r-a'], b: ['r-b'] }, first: true });
      assert.equal(s.title.value, '중간 글');
      await what?.(s);
      await s.arrive(three()[2]); await s.done(synced);
      assert.equal(s.title.value, title);
    }
    // one with drafts already stays on its own
    const r = await open([three()[0]]);
    for (const d of three().slice(1)) await r.arrive(d);
    await r.done(synced);
    assert.equal(r.title.value, '옛 글');
  });

  onDesk('each draft is compared with its own synced version, and only the drafts are read from the store', async () => {
    const p = await open(three());
    assert.equal(p.state(), '이 기기에 저장됨');
    await p.done({ ...synced, b: ['older', 'r-b'] });
    assert.equal(p.state(), '동기화됨');
    await p.choose('a'); assert.deepEqual([p.title.value, p.state()], ['옛 글', '동기화됨']);
    await p.choose('b'); assert.deepEqual([p.title.value, p.state()], ['중간 글', '이 기기에 저장됨']);   // (its last sending not answered)
    assert.ok(p.asked.length && p.asked.every((x) => x === D.prefix(room)));
  });

  onDesk('another draft chosen, or 새 글 pressed, right after typing: it opens, and every word typed is kept', async () => {
    const p = await open(three());
    await p.fresh(); await p.type('방금 쓴 글');
    await p.choose('a');
    assert.equal(p.title.value, '옛 글');
    assert.ok(p.titles().includes('방금 쓴 글'));
    // typed on while the saving before 새 글 is still under way
    const go = p.slow();
    await p.type('옛 글 하나'); const pressed = p.fresh(); await tick();
    await p.type('옛 글 하나 둘'); go(); await pressed;
    assert.equal(p.title.value, '');
    assert.ok(p.titles().includes('옛 글 하나 둘'));
    // not saved: the draft stays on screen
    await p.type('못 옮긴 글'); p.fail(true); await p.choose('b');
    assert.equal(p.title.value, '못 옮긴 글');
    assert.notEqual(p.pick.value, 'b');
  });

  onDesk('typing without a pause is saved within three seconds; the words of a page that goes are put by at once', async () => {
    const p = await open(three());
    for (let i = 1; i <= 7; i++) { await p.type('이어 쓰는 글 ' + i); mock.timers.tick(500); await tick(); }
    assert.ok(p.titles().some((x) => x.startsWith('이어 쓰는 글')));
    p.slow();   // (the database does not finish)
    await p.type('마지막 말'); p.win.pagehide();
    const late = [...p.ls].filter(([k]) => k.startsWith('shelf.draft-late:'));
    assert.equal(late.length, 1); assert.equal(JSON.parse(late[0][1]).draft.title, '마지막 말');
  });

  onDesk('the pane closed and the page gone at once, or the store full: the last words are put by until they are saved', async () => {
    const p = await open(three()), late = () => [...p.ls].filter(([k]) => k.startsWith('shelf.draft-late:')).map(([, v]) => JSON.parse(v).draft.title);
    await p.type('닫기 직전 말'); const go = p.slow(), closed = p.close();
    assert.deepEqual(late(), ['닫기 직전 말']);
    go(); await closed;
    assert.deepEqual(late(), []); assert.ok(p.titles().includes('닫기 직전 말'));
    const q = await open(three());
    await q.type('못 넣은 말'); q.fail(true); await q.close();
    assert.equal(JSON.parse([...q.ls].find(([k]) => k.startsWith('shelf.draft-late:'))[1]).draft.title, '못 넣은 말');
  });

  onDesk('a draft chosen is the one in the store now, whatever another window made of it; the one opened last opens next', async () => {
    const p = await open(three());
    p.kv.set(D.keyOf(room, 'a'), { ...draft('a', '다른 창에서 고친 글', 4000), rev: 'r-a2' });
    await p.choose('a'); assert.equal(p.title.value, '다른 창에서 고친 글');
    await p.type('이어 씀'); await p.choose('b');
    assert.ok(p.titles().every((x) => !x.includes('충돌')));
    assert.equal(p.ls.get('sd-last:' + room), 'b');
    await p.fresh(); await p.type('새로 쓴 글');
    assert.equal(p.ls.get('sd-last:' + room), [...p.kv.values()].find((x) => x.title === '새로 쓴 글')?.id ?? p.pick.value);
  });

  test(dir + ' a copy button says 복사했습니다 in place of its word, but not in the shelf\'s tool row', async () => {
    const heard = [], press = (e) => heard.forEach((f) => f(e)), timers = [];
    const document = { addEventListener: (t, f) => { if (t === 'click') heard.push(f); }, querySelector: () => element(), querySelectorAll: () => [], createElement: element, body: element() };
    const { toast } = await loadPart(new URL(dir, import.meta.url), 'app-ui.js', { I: {}, MI: {}, el: element, document, history: { state: null }, narrow: () => false, $: () => element(), setTimeout: (f) => timers.push(f), clearTimeout: noop });
    for (const [row, said] of [[true, '인용 복사'], [false, '복사했습니다']]) {
      const marks = new Set(), lab = { childElementCount: 0, textContent: '인용 복사' };
      const b = { isConnected: true, childElementCount: 2, offsetWidth: 94, style: {}, querySelector: () => lab, closest: (q) => (q === '.toolrow' ? (row ? {} : null) : b),
        classList: { contains: (c) => marks.has(c), add: (c) => marks.add(c), remove: (c) => marks.delete(c) } };
      press({ target: b }); toast('복사했습니다 · 참고문헌 5편');
      assert.ok(marks.has('is-copied')); assert.equal(lab.textContent, said);
      assert.equal(b.style.minWidth, row ? undefined : '94px');
      timers.splice(0).forEach((f) => f());
      assert.ok(!marks.has('is-copied')); assert.equal(lab.textContent, '인용 복사');
    }
  });

  test(dir + ' the empty shelf speaks of 파일, as its button does', () => {
    const src = readFileSync(new URL(dir + 'app-shelf.js', import.meta.url), 'utf8');
    assert.match(src, /'아직 올린 파일이 없습니다'/); assert.doesNotMatch(src, /올린 PDF가 없습니다/);
  });
}
