// The writing pane itself (sidedraft.js), run as shipped over a stand-in page: which draft a new device opens, what its state
// line says of each, and that no word typed is lost when another draft takes its place or the page goes away. And two small
// things of the shelf seen beside it: the select bar's 인용 복사 keeps its word, an empty shelf speaks of 파일.
import { brief } from './site/shelf/naming.js';
import { test, mock } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadPart } from './lib-module-harness.mjs';
process.env.TZ = 'Asia/Seoul';

const noop = () => {}, tick = async (n = 40) => { for (let i = 0; i < n; i++) await Promise.resolve(); };
// an element that remembers what it is given; its parts are made as they are asked for, one a selector
function element() {
  const parts = new Map(), on = {};
  let html = '';
  const e = { on, value: '', textContent: '', hidden: false, dataset: {}, style: {}, scrollTop: 0, scrollHeight: 32,
    classList: { add: noop, remove: noop, toggle: noop, contains: () => false }, setAttribute: noop, focus: noop, remove: noop, append: noop, appendChild: noop,
    addEventListener: (t, f) => (on[t] ||= []).push(f), contains: () => false, getBoundingClientRect: () => ({ top: 0, bottom: 600, height: 600 }),
    querySelector: (q) => { if (!parts.has(q)) parts.set(q, element()); return parts.get(q); }, querySelectorAll: () => [],
    get innerHTML() { return html; },
    set innerHTML(v) { html = v; const m = /value="([^"]*)" selected/.exec(v); if (m) e.value = m[1]; } };   // (a <select> drawn again shows its selected one)
  e.fire = (t, ev = {}) => Promise.all((on[t] || []).map((f) => f({ target: e, ...ev })));
  return e;
}

// the paragraphs as the pane draws them: their fields, with a caret and the focus
function paper(box, page) {
  let html = '', fields = [];
  const field = (id, link, value) => {
    const row = { dataset: { id } }, cls = link ? '.sd-pin' : 'textarea', f = { ...element(), id, link, value, selectionStart: value.length, selectionEnd: value.length };
    f.style = { set height(v) { page.unlaid = true; } };   // (a height read after one was set: the page is laid out anew)
    Object.defineProperty(f, 'scrollHeight', { get: () => { if (page.unlaid) page.laid = (page.laid || 0) + 1; page.unlaid = false; return 32; } });
    return Object.assign(f, { focus: () => { page.activeElement = f; }, setSelectionRange: (a, b) => { f.selectionStart = Math.min(a, f.value.length); f.selectionEnd = Math.min(b, f.value.length); },
      matches: (q) => q === cls || (!link && q === '.sd-b textarea'), closest: (q) => (q === '.sd-b' ? row : q === '[data-link]' && link ? { dataset: { link } } : null) });
  };
  Object.defineProperty(box, 'innerHTML', { get: () => html, set: (v) => {
    html = v; if (fields.includes(page.activeElement)) page.activeElement = null;
    fields = v.split('data-id="').slice(1).flatMap((x) => { const id = x.split('"')[0]; return [field(id, '', />([^<]*)<\/textarea>/.exec(x)[1]), ...[...x.matchAll(/data-link="([^"]+)"[^]*?class="sd-pin"[^>]*value="([^"]*)"/g)].map((m) => field(id, m[1], m[2]))]; });
  } });
  box.contains = (x) => fields.includes(x);
  box.querySelector = (q) => fields.find((f) => q === `[data-id="${f.id}"] ${f.link ? `[data-link="${f.link}"] .sd-pin` : 'textarea'}`) || null;
  box.querySelectorAll = (q) => (q === 'textarea' ? fields.filter((f) => !f.link) : []);
  return () => fields;
}

for (const dir of ['site/shelf/', '../1502/', '../0608/']) {
  const { localDay } = await import(new URL(dir + 'store.js', import.meta.url)), D = await import(new URL(dir + 'drafts.js', import.meta.url)), M = await import(new URL(dir + 'draftmodel.js', import.meta.url)), room = '1502', memos = await import(new URL(dir + 'memos.js', import.meta.url));
  async function open(kept = [], sync, reading, cards) {   // (reading: the drafts are given only once it is done)
    const kv = new Map([...kept.map((d) => [D.keyOf(room, d.id), d]), ...(sync ? [[D.syncKey(room), sync]] : [])]), ls = new Map(), win = {}, asked = [], said = [], files = [], sure = { words: null, answer: () => true };
    let gate = null, broken = false;
    const localStorage = { get length() { return ls.size; }, key: (i) => [...ls.keys()][i] ?? null, getItem: (k) => ls.get(k) ?? null, setItem: (k, v) => ls.set(k, String(v)), removeItem: (k) => ls.delete(k) };
    globalThis.localStorage = localStorage;   // (drafts.js, taken in as it is, reads the page's own)
    const store = { localDay, mended: (x) => x, get: async (s, k) => structuredClone(kv.get(k)), put: async (s, k, v) => { kv.set(k, structuredClone(v)); },
      entries: async (s, p) => { asked.push(p); await reading; return [...kv].filter(([k]) => k.startsWith(p)).map(([k, v]) => [k, structuredClone(v)]); },
      swap: async (s, k, rev, v, more = []) => { if (gate) await gate; if (broken) throw new Error('full'); if ((kv.get(k)?.rev || '') !== rev) return false; for (const [a, b] of [[k, v], ...more]) b ? kv.set(a, structuredClone(b)) : kv.delete(a); return true; } };
    const pane = element(), host = element(), root = element(), document = { createElement: () => pane, addEventListener: noop, removeEventListener: noop, activeElement: null, visibilityState: 'visible', body: element() };
    const fields = paper(pane.querySelector('.sd-blocks'), document), sheet = pane.querySelector('.sd-sheet');
    host.querySelector = () => null;
    const { open } = await loadPart(new URL(dir, import.meta.url), ['sidedraft.js', 'labnext.js', 'docmodel.js'], { ...memos, ...D, readKept: D.readAll, ...M, M, brief, fileCite: () => '', kindOf: (r) => r.kind, localStorage, CSS: { escape: String }, document, URL: { createObjectURL: (b) => b, revokeObjectURL: noop },
      ResizeObserver: class { constructor(f) { document.sized = f; } observe() {} disconnect() { document.sized = noop; } },
      addEventListener: (t, f) => { win[t] = f; }, removeEventListener: noop });
    const beside = () => open({ rd: { root, host, dead: false, o: { backCloses: (shut) => { sure.back = shut; return () => { sure.back = null; }; }, confirm: async (...words) => { sure.words = words; return sure.answer(); } } }, room, store, cards: async () => cards, saveFile: (blob, name) => { files.push([name, blob]); return !sure.shared; }, toast: (...x) => said.push(x) });
    const opening = beside(); if (!reading) await opening;
    const title = pane.querySelector('.sd-title'), pick = pane.querySelector('.sd-pick');
    title.focus = () => { document.activeElement = title; }; title.setSelectionRange = noop;
    const out = async (what) => { await pane.fire('click', { target: { dataset: { sd: 'out' }, closest: (q) => (q === '[data-sd]' ? { dataset: { sd: 'out' }, closest: () => null } : null) } }); return sheet.onclick({ target: { closest: () => ({ dataset: { out: what } }) } }); };
    return { kv, ls, store, asked, said, files, sure, opening, beside, pick, win, title, pane, sheet, document, fields,
      out,
      bring: async (text) => { const input = sheet.querySelector('input[type=file]'); input.click = noop; await out('restore'); input.files = [new Blob([text])]; return input.onchange(); },
      words: () => fields().map((f) => (f.link ? '(' + f.value + ')' : f.value)),
      // typed into the field that has the caret (or: the caret put at a place in the last one, then typed), a letter at a time
      write: (s, f = document.activeElement) => { f.focus(); for (const c of s) { const at = f.selectionStart; f.value = f.value.slice(0, at) + c + f.value.slice(f.selectionEnd); f.selectionStart = f.selectionEnd = at + 1; pane.querySelector('.sd-blocks').fire('input', { target: f, inputType: 'insertText' }); } },
      key: (key, more = {}) => { const e = { key, target: document.activeElement, stopPropagation: noop, preventDefault() { e.stopped = true; }, ...more }; if (fields().includes(e.target)) pane.querySelector('.sd-blocks').fire('keydown', e); pane.fire('keydown', e); return !!e.stopped; },
      press: (sd, f) => { const b = { dataset: { sd }, closest: (q) => (q === '[data-sd]' ? b : f ? f.closest(q) : null) }; return pane.fire('click', { target: b }); },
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

  onDesk('각주 넣기 and 내보내기 go with the phone’s back, the 원고 under them stays; closed otherwise, no back waits', async () => {
    const p = await open([draft('a', '글', 1)]); p.fields()[0].focus();
    for (const what of ['cite', 'out']) {
      await p.press(what, p.fields()[0]); assert.equal(p.sheet.hidden, false); p.sure.back(); assert.deepEqual([p.sheet.hidden, p.sure.back, !!D.desk.pane], [true, null, true]);
      await p.press(what, p.fields()[0]); p.key('Escape'); assert.deepEqual([p.sheet.hidden, p.sure.back], [true, null]);
    }
  });
  onDesk('각주 넣기 without a paper: every memo with a source, a paper’s own among them, is there to be cited; one with none is not', async () => {
    const memo = (id) => ({ ...memos.newMemo('선거', '내 생각', id)[0].after, id }), book = { id: 'f', topics: ['선거'], p: 2, end: 2, y: 0, rect: [0, 0, 1, 1], rev: 'q', updated: 1, category: '생각', quote: '논문의 대목', body: '' };
    const cards = memos.readCards({ docs: [{ fileId: 'f', fileTitle: '논문', notes: [book] }], rows: [memo('own'), { issue: '선거', kind: '판결', identity: '1', cite: '대법원 2030. 1. 1. 2029도1', title: '판결', memo: '', rev: 'z', at: 1 }] },
      (c) => (c.kind === 'PDF' ? { title: '논문', cite: '홍길동, "논문", 3면', work: '홍길동, "논문"', where: '3면', there: true } : {}));
    const p = await open([{ ...draft('a', '글', 1), blocks: [M.block('body', '문단')] }], null, null, cards); p.fields()[0].focus();
    await p.press('cite', p.fields()[0]); assert.equal((p.sheet.innerHTML.match(/data-pick/g) || []).length, 2); assert.doesNotMatch(p.sheet.innerHTML, /내 생각/);
    const at = [...p.sheet.innerHTML.matchAll(/data-pick="(\d+)"><b>(.*?)</g)].find((m) => m[2].includes('홍길동'))[1];
    await p.sheet.onclick({ target: { closest: () => ({ dataset: { pick: at } }) } }); mock.timers.tick(5000); for (let i = 0; i < 20; i++) await null;
    const [link] = [...p.kv.values()].flatMap((d) => d.blocks || []).flatMap((b) => b.links); assert.deepEqual([link.cite, link.pin, link.from.type, link.from.file, link.from.ref], ['홍길동, "논문"', '3면', 'memo', 'f', 'f']);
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

  onDesk('새 글 pressed and written in before the drafts have been read: it stays, the others beside it', async () => {
    let read; const p = await open(three(), undefined, new Promise((ok) => { read = ok; }));
    await tick(); await p.fresh(); await p.type('막 떠오른 글'); p.write('첫 문장.', p.fields()[1]);
    read(); await p.opening;
    assert.deepEqual([p.title.value, p.words()], ['막 떠오른 글', ['', '첫 문장.']]);
    mock.timers.tick(700); await tick();
    assert.deepEqual(p.titles(), ['막 떠오른 글', '어제 쓰던 글', '옛 글', '중간 글']);
    await p.done(synced); assert.equal(p.title.value, '막 떠오른 글');
    await p.choose('a'); assert.equal(p.title.value, '옛 글');
  });

  onDesk('a passage pasted that is longer than a paragraph holds: what is over is not left out without a word', async () => {
    const p = await open([draft('a', '긴 글', 1000)]), f = p.fields().at(-1), most = M.LIMITS.text;
    const paste = (n) => { f.focus(); f.value = '가'.repeat(Math.min(n, most)); f.selectionStart = f.selectionEnd = f.value.length; p.pane.querySelector('.sd-blocks').fire('input', { target: f }); };   // (the field's own maxlength cuts it)
    paste(most - 1); assert.deepEqual(p.said, []);
    paste(most + 6000); assert.deepEqual(p.said.map((x) => x[0]), ['한 문단에는 20,000자까지 들어갑니다.']);
  });

  onDesk('the backup file: named after the day here, with every draft there is, and it can be brought back', async () => {
    mock.timers.setTime(Date.parse('2026-12-23T16:30:00Z'));   // (01:30 on the 24th in Korea)
    const p = await open(Array.from({ length: 70 }, (_, i) => ({ ...draft('d' + i, '글 ' + i, 1000 + i), blocks: [M.block('body', i + '가'.repeat(19000)), M.block('body', '나'.repeat(19000))] })));
    await p.out('backup'); const [[name, file]] = p.files; assert.equal(name, '내원고-2026-12-24.json');
    const q = await open(); await q.bring(await file.text()); assert.deepEqual(q.said, [['글 70편을 가져왔습니다.']]); assert.deepEqual(q.titles(), p.titles());
  });

  onDesk('a Word or 한글 file of the 원고 is said to be made where it is a download; handed to a share sheet, nothing is claimed', async () => {
    const p = await open([{ ...draft('a', '글', 1), blocks: [M.block('body', '문단')] }]);
    await p.out('docx'); assert.deepEqual([p.files.length, p.said.map((x) => x[0])], [1, ['Word 파일을 만들었습니다.']]);
    p.sure.shared = true; await p.out('docx'); await p.out('hwpx'); assert.deepEqual([p.files.length, p.said.length], [3, 1]);
  });
  onDesk('a backup taken while the device is full holds the words on the screen; one taken of an emptied draft, what is kept of it', async () => {
    const saved = async (p) => { await p.out('backup'); return M.parseFile(await p.files.at(-1)[1].text(), room).map((d) => [d.id, d.title]); };
    const p = await open(three()); p.fail(true); await p.type('못 넣은 말');
    assert.deepEqual(await saved(p), [['c', '못 넣은 말'], ['b', '중간 글'], ['a', '옛 글']]);
    // changed in another window meanwhile: both are in it
    p.kv.set(D.keyOf(room, 'c'), { ...draft('c', '다른 창에서 고친 글', 4000), rev: 'r-c2' });
    assert.deepEqual((await saved(p)).filter(([id]) => id === 'c'), [['c', '못 넣은 말'], ['c', '다른 창에서 고친 글']]);
    const q = await open(three()); q.fail(true); await q.type(''); assert.deepEqual((await saved(q))[0], ['c', '어제 쓰던 글']);
    const r = await open(); r.fail(true); await r.type('첫 글'); assert.deepEqual((await saved(r)).map((x) => x[1]), ['첫 글']);
  });

  onDesk('the drafts could not be read: the other buttons do nothing, 새 글 still opens one', async () => {
    const p = await open(three(), undefined, Promise.reject(new Error('blocked'))); await p.opening;
    assert.match(p.pane.querySelector('.sd-wait').textContent, /읽지 못했습니다/);
    for (const act of ['out', 'view', 'add-body']) await p.press(act);
    await p.fresh(); await p.type('새로 쓴 글'); mock.timers.tick(700); await tick();
    assert.ok(p.titles().includes('새로 쓴 글'));
  });

  onDesk('two windows on one draft and a change from another device: the words of both windows and of the device are kept', async () => {
    const a = draft('a', '글', 1000), text = (rev, words) => ({ ...a, rev, blocks: [a.blocks[0], { ...a.blocks[1], text: words }] });
    const round = (p, far) => { const answer = (x) => ({ format: '0128-drafts', version: 1, room, ...x });
      return D.syncDrafts({ room, store: p.store, active: () => true, request: async (path) => (path === '' ? answer({ drafts: [{ id: 'a', tag: 't', rev: far.rev }] }) : answer({ rev: far.rev, draft: far })) }); };
    const kept = (p) => [...p.kv].filter(([k]) => k.startsWith(D.prefix(room))).map(([, d]) => [d.title, d.blocks[1].text]).sort();
    // the other window wrote since this one read the draft: the copy is of its words, not of those shown here
    const p = await open([a], { base: { a: ['r-a'] } });
    p.kv.set(D.keyOf(room, 'a'), text('r-a2', '다른 창에서 쓴 말.'));
    await round(p, text('r-far', '다른 기기에서 쓴 말.'));
    assert.deepEqual(p.words(), ['', '다른 기기에서 쓴 말.']);
    p.write(' 여기서 이어 씀.', p.fields()[1]); mock.timers.tick(700); await tick();
    assert.deepEqual(kept(p), [['글 (충돌 사본)', '다른 창에서 쓴 말.'], ['글', '다른 기기에서 쓴 말. 여기서 이어 씀.']]);
    // this window's own words: it goes on in their copy
    const q = await open([a], { base: { a: ['r-a'] } });
    q.write('여기서 쓴 말.', q.fields()[1]); mock.timers.tick(700); await tick();
    await round(q, text('r-far', '다른 기기에서 쓴 말.'));
    q.write(' 이어 씀.', q.fields()[1]); mock.timers.tick(700); await tick();
    assert.deepEqual(kept(q), [['글 (충돌 사본)', '여기서 쓴 말. 이어 씀.'], ['글', '다른 기기에서 쓴 말.']]);
  });

  onDesk('the title typed on while its saving turns into a 충돌 사본 is kept as it stands', async () => {
    const p = await open([draft('a', '글', 1000)]);
    p.kv.set(D.keyOf(room, 'a'), { ...draft('a', '다른 기기에서 고친 글', 2000), rev: 'r-a2' });
    const go = p.slow(); await p.type('글의 새'); mock.timers.tick(700); await tick();
    await p.type('글의 새 제목'); p.title.focus(); p.title.selectionEnd = 7; let stands; p.title.setSelectionRange = (x) => { stands = x; };
    go(); await tick();
    assert.deepEqual([p.title.value, stands], ['글의 새 제목 (충돌 사본)', 7], 'the next letter goes on where the last one stood');
    mock.timers.tick(700); await tick();
    assert.deepEqual(p.titles(), ['글의 새 제목 (충돌 사본)', '다른 기기에서 고친 글']);
  });

  onDesk('a draft brought back from a backup, deleted on the server before: it goes on under its own title', async () => {
    const p = await open([draft('a', '글', 1000)]), answer = { format: '0128-drafts', version: 1, room };
    await D.syncDrafts({ room, store: p.store, active: () => true, request: async (path) => (path === '' ? { ...answer, drafts: [{ id: 'a', tag: 't', rev: 'r-far', gone: true }] } : answer) });
    p.write('이어 씀.', p.fields()[1]); mock.timers.tick(700); await tick();
    assert.deepEqual([p.title.value, p.titles()], ['글', ['글']]);
  });

  onDesk('another draft chosen and written in while one is still being deleted: it stays on the screen', async () => {
    const p = await open(three()), go = p.slow(), going = p.out('delete'); await tick();
    await p.choose('a'); await p.type('옛 글을 고침'); go(); await going;
    assert.equal(p.title.value, '옛 글을 고침');
    mock.timers.tick(700); await tick(); assert.deepEqual(p.titles(), ['옛 글을 고침', '중간 글']);
  });

  onDesk('Ctrl+Z after Enter or a footnote takes that back, then what was typed before it, and leaves the title alone; Ctrl+Y goes forward', async () => {
    const kept = draft('a', '글의 제목', 1000), p = await open([kept]), undo = (n = 1) => { while (n--) assert.ok(p.key('z', { ctrlKey: true }), 'the browser does not undo as well'); };
    p.write('앞 문장. 뒤 문장.', p.fields()[1]);
    p.fields()[1].setSelectionRange(5, 5); p.key('Enter');
    assert.deepEqual(p.words(), ['', '앞 문장.', '뒤 문장.']);
    p.write('새 말 ');
    undo(2); assert.deepEqual(p.words(), ['', '앞 문장.', '뒤 문장.'], 'word by word');
    undo(); assert.deepEqual(p.words(), ['', '앞 문장. 뒤 문장.']);
    assert.equal(p.document.activeElement.selectionStart, 5, 'the caret stands where it stood');
    undo(4); assert.deepEqual([p.words(), p.title.value], [['', ''], '글의 제목']);
    for (let i = 0; i < 7; i++) assert.ok(p.key('y', { ctrlKey: true }));
    assert.deepEqual(p.words(), ['', '앞 문장.', '새 말 뒤 문장.']);
    p.press('up', p.fields()[2]); p.press('kind', p.fields()[0]); p.press('add-body');
    assert.deepEqual(p.words(), ['', '새 말 뒤 문장.', '앞 문장.', '']);
    undo(3); assert.deepEqual(p.words(), ['', '앞 문장.', '새 말 뒤 문장.']);
    // (asked for by the browser's menu or a gesture; in the footnote sheet's field it is the browser's, and stays there)
    const ask = (inputType) => { const e = { inputType, target: p.title, preventDefault() { e.stopped = true; } }; p.pane.fire('beforeinput', e); return e.stopped; };
    assert.ok(ask('historyUndo')); assert.deepEqual(p.words(), ['', '앞 문장.', '새 뒤 문장.']);
    assert.ok(ask('historyRedo')); assert.deepEqual(p.words(), ['', '앞 문장.', '새 말 뒤 문장.']);
    const own = {}; p.sheet.contains = (x) => x === own; p.document.activeElement = own;
    assert.equal(p.key('z', { ctrlKey: true }), false); assert.ok(ask('historyUndo'));
    assert.deepEqual(p.words(), ['', '앞 문장.', '새 말 뒤 문장.']);
    // another draft: nothing of the one before comes into it
    p.document.activeElement = p.title; await p.fresh(); undo();
    assert.deepEqual([p.words(), p.title.value], [['', ''], '']);
  });

  onDesk('이 글 지우기 asks in the app\'s own box; 되돌리기 gives the draft back, its last words with it, under a new name', async () => {
    const p = await open(three());
    p.write('마지막에 쓴 문장.', p.fields()[1]);   // (not saved yet)
    p.sure.answer = () => false; await p.out('delete');
    assert.deepEqual(p.sure.words, ['글 지우기', '‘어제 쓰던 글’ 글을 모든 기기에서 지웁니다. 지운 직후에만 되돌릴 수 있습니다.', '지우기']); assert.equal(p.title.value, '어제 쓰던 글');
    p.sure.answer = () => true; await p.out('delete');
    assert.deepEqual([p.titles(), p.title.value, p.said.at(-1).slice(0, 2)], [['옛 글', '중간 글'], '중간 글', ['글을 지웠습니다', 8000]]);
    // (written on in the next one meanwhile: that is kept too)
    await p.type('중간 글을 고침'); const back = p.said.at(-1)[2]; assert.equal(back.label, '되돌리기'); await back.fn();
    assert.deepEqual([p.title.value, p.words(), p.titles(), p.said.at(-1)], ['어제 쓰던 글', ['', '마지막에 쓴 문장.'], ['어제 쓰던 글', '옛 글', '중간 글을 고침'], ['되돌렸습니다']]);
    assert.ok(!p.kv.has(D.keyOf(room, 'c'))); assert.equal(p.ls.get('sd-last:' + room), p.pick.value);
    // the pane closed before that: the draft is there, and the one that opens next; the store full: said so
    await p.out('delete'); const late = p.said.at(-1)[2]; await p.close();
    p.fail(true); await late.fn(); assert.deepEqual([p.titles().length, p.said.at(-1)], [2, ['되돌리지 못했습니다']]);
    p.fail(false); await late.fn(); assert.equal(p.titles().length, 3);
    await p.beside(); assert.deepEqual([p.title.value, p.words()], ['어제 쓰던 글', ['', '마지막에 쓴 문장.']]);
    // while it was asked the draft went from another device, and another took the pane: a yes does not delete that one
    p.sure.answer = async () => { p.kv.delete(D.keyOf(room, p.pick.value)); await D.desk.pane.took(p.pick.value); return true; };
    await p.out('delete'); assert.deepEqual(p.titles(), ['옛 글', '중간 글을 고침']);
  });

  onDesk('a footnote goes after a yes; 되돌리기 gives it back, and what was written since stays', async () => {
    const d = draft('a', '글', 1000); d.blocks = [M.addLink(M.block('body', '첫째.'), { cite: '연구 노트' })];
    const p = await open([d]), link = { dataset: { link: d.blocks[0].links[0].id } }, box = p.fields()[0];
    const unlink = () => p.press('unlink', { closest: (q) => (q === '[data-link]' ? link : box.closest(q)) });
    p.sure.answer = () => false; await unlink();
    assert.deepEqual([p.sure.words, p.words()], [['각주 지우기', '‘연구 노트.’ 각주를 지웁니다. 지운 직후에는 되돌릴 수 있습니다.', '지우기'], ['첫째.', '()']]);
    p.sure.answer = () => true; await unlink();
    assert.deepEqual([p.words(), p.said.at(-1)[0]], [['첫째.'], '각주를 지웠습니다']); p.said.at(-1)[2].fn(); assert.deepEqual(p.words(), ['첫째.', '()']);
    await unlink(); const late = p.said.at(-1)[2]; p.write(' 더 씀.', p.fields()[0]); late.fn();
    assert.deepEqual(p.words(), ['첫째. 더 씀.', '()']);
    await unlink(); await p.fresh(); p.said.at(-1)[2].fn(); assert.deepEqual([p.words(), p.said.at(-1)], [['', ''], ['되돌리지 못했습니다']]);   // (another draft: nothing of this one comes into it)
  });

  onDesk('a paragraph taken out comes back to its place, with its footnotes, whatever was written since', async () => {
    const d = draft('a', '글', 1000); d.blocks = [M.block('body', '첫째.'), M.addLink(M.block('body', '둘째.'), { cite: '연구 노트' }), M.block('body', '셋째.')];
    const p = await open([d]); p.sure.answer = () => true;
    await p.press('drop', p.fields()[1]); let late = p.said.at(-1)[2]; p.write('!', p.fields()[1]); late.fn(); assert.deepEqual(p.words(), ['첫째.', '둘째.', '()', '셋째.!']);
    await p.press('drop', p.fields()[0]); late = p.said.at(-1)[2]; p.write('?', p.fields()[0]); late.fn(); assert.deepEqual(p.words(), ['첫째.', '둘째.?', '()', '셋째.!']);
    await p.press('kind', p.fields()[1]); late = p.said.at(-1)[2]; assert.deepEqual(p.words(), ['첫째.', '둘째.?', '셋째.!']); p.write('!', p.fields()[1]); late.fn(); assert.deepEqual(p.words(), ['첫째.', '둘째.?!', '()', '셋째.!']);
  });

  onDesk('a paragraph goes, or loses its footnote as a heading, after a yes in the app\'s own box: as it is by then', async () => {
    const d = draft('a', '글', 1000); d.blocks = [M.block('body', '첫째.'), M.addLink(M.block('body', '둘째.'), { cite: '연구 노트' })];
    const p = await open([d]), html = () => p.pane.querySelector('.sd-blocks').innerHTML;
    p.sure.answer = () => false; await p.press('drop', p.fields()[0]);
    assert.deepEqual([p.sure.words, p.words()], [['문단 지우기', '‘첫째.’ 문단을 지웁니다. 지운 직후에는 되돌릴 수 있습니다.', '지우기'], ['첫째.', '둘째.', '()']]);
    p.sure.answer = async () => { await p.arrive({ ...d, rev: 'r-2', blocks: [d.blocks[0], { ...d.blocks[1], text: '둘째, 다른 기기에서 고침.' }] }); return true; };
    await p.press('kind', p.fields()[1]);
    assert.deepEqual([p.sure.words, p.words()], [['소제목으로', '소제목에는 각주를 둘 수 없어 이 문단의 각주 1개를 지웁니다. 지운 직후에는 되돌릴 수 있습니다.', '지우고 바꾸기'], ['첫째.', '둘째, 다른 기기에서 고침.']]); assert.match(html(), /sd-b sd-h/);
    p.sure.answer = () => true; await p.press('drop', p.fields()[1]);
    assert.deepEqual([p.sure.words, p.words()], [['소제목 지우기', '‘둘째, 다른 기기에서 고침.’ 소제목을 지웁니다. 지운 직후에는 되돌릴 수 있습니다.', '지우기'], ['첫째.']]);
    // (nothing in it: not asked)
    await p.press('add-body'); p.sure.words = null; await p.press('drop', p.fields()[1]); assert.deepEqual([p.sure.words, p.words()], [null, ['첫째.']]);
  });

  onDesk('Backspace at the start of a paragraph joins it to the one before, its footnote with it; a heading only loses an empty one', async () => {
    const d = draft('a', '글', 1000);
    d.blocks = [M.block('heading', '머리'), M.block('body', '앞 문장.'), M.addLink(M.block('body', '뒤 문장.'), { cite: '연구 노트', pin: '3면' })];
    const p = await open([d]), stand = (i, at) => { p.fields()[i].focus(); p.fields()[i].setSelectionRange(at, at); };
    stand(2, 2); assert.equal(p.key('Backspace'), false, 'within the words the letter before goes, as everywhere');
    stand(2, 0); assert.equal(p.key('Backspace', { isComposing: true }), false);
    assert.ok(p.key('Backspace'));
    assert.deepEqual([p.words(), p.document.activeElement.selectionStart], [['머리', '앞 문장. 뒤 문장.', '(3면)'], 6]);
    stand(1, 0); assert.equal(p.key('Backspace'), false);
    p.key('ㅋ', { metaKey: true }); assert.deepEqual(p.words(), ['머리', '앞 문장.', '뒤 문장.', '(3면)']);
    // (a keyboard on the screen names no key)
    stand(2, 0); const e = { inputType: 'deleteContentBackward', target: p.document.activeElement, preventDefault() { e.stopped = true; } }; p.pane.fire('beforeinput', e);
    assert.ok(e.stopped); assert.deepEqual(p.words(), ['머리', '앞 문장. 뒤 문장.', '(3면)']);
    stand(0, 2); p.key('Enter'); assert.deepEqual(p.words(), ['머리', '', '앞 문장. 뒤 문장.', '(3면)']);
    assert.ok(p.key('Backspace')); assert.deepEqual([p.words(), p.document.activeElement.selectionStart], [['머리', '앞 문장. 뒤 문장.', '(3면)'], 2]);
  });

  onDesk('a long draft drawn anew is laid out once, not once for each paragraph', async () => {
    const d = draft('a', '글', 1000); d.blocks = Array.from({ length: 40 }, () => M.block('body', '한 문단.'));
    const p = await open([d]), [f] = p.fields(); f.focus(); f.setSelectionRange(2, 2);
    p.document.laid = 0; p.key('Enter'); assert.deepEqual([p.words().length, p.document.laid], [41, 1]);
  });

  onDesk('the pane made narrower: every paragraph is as high as its lines are then, and the one being read stays where it is', async () => {
    const d = draft('a', '글', 1000); d.blocks = ['가', '나'].map((x) => M.block('body', x.repeat(100)));
    const p = await open([d]);
    const blocks = p.pane.querySelector('.sd-blocks'), body = p.pane.querySelector('.sd-body'), [k, l] = p.fields();
    for (const t of [k, l]) { t.style = {}; Object.defineProperty(t, 'scrollHeight', { get: () => Math.ceil(100 * 16 / blocks.clientWidth) * 32 }); }
    const high = (t) => parseInt(t.style.height, 10) || 0, at = (top, bottom) => ({ getBoundingClientRect: () => ({ top: top() - body.scrollTop, bottom: bottom() - body.scrollTop }) });
    blocks.children = [at(() => 0, () => high(k)), at(() => high(k), () => high(k) + high(l))];
    const width = (w) => { blocks.clientWidth = w; p.document.sized(); return [high(k), high(l), body.scrollTop]; };
    assert.deepEqual(width(800), [64, 64, 0]);
    body.scrollTop = 74;   // (ten into the second)
    assert.deepEqual(width(400), [128, 128, 138]); assert.deepEqual(width(800), [64, 64, 74]);
    assert.deepEqual(width(0), [64, 64, 74], 'not on the screen: nothing is measured');
    await p.close();
  });

  onDesk('the head names the pane while there is one draft, and lets one choose once there are two', async () => {
    const p = await open([three()[0]]), name = () => [p.pane.querySelector('.sd-head > b').hidden, p.pick.hidden];
    assert.deepEqual(name(), [false, true]);
    await p.fresh(); assert.deepEqual(name(), [true, false]);
    await p.close();
  });

  onDesk('after a way back asked for by the menu a footnote goes where the caret stands now', async () => {
    const d = draft('a', '글', 1000); d.blocks = [M.block('body', '하나 둘 셋')];
    const p = await open([d]), [f] = p.fields();
    f.setSelectionRange(3, 3); p.write('넣은 ', f); assert.deepEqual(p.words(), ['하나 넣은 둘 셋']);
    p.pane.fire('beforeinput', { inputType: 'historyUndo', target: p.fields()[0], preventDefault: noop });
    assert.deepEqual([p.words(), p.document.activeElement.selectionStart], [['하나 둘 셋'], 3]);
    await p.press('cite', p.fields()[0]);
    p.sheet.querySelector('.sd-own').onsubmit({ preventDefault: noop, target: { querySelector: () => ({ value: '연구 노트' }) } });
    await p.close(); assert.equal([...p.kv.values()].find((x) => x.title === '글').blocks[0].links[0].at, 3);
  });

  test(dir + ' a copy button says 복사했습니다 in place of its word, but not in the head', async () => {
    const heard = [], press = (e) => heard.forEach((f) => f(e)), timers = [];
    const document = { addEventListener: (t, f) => { if (t === 'click') heard.push(f); }, querySelector: () => element(), querySelectorAll: () => [], createElement: element, body: element() };
    const { toast } = await loadPart(new URL(dir, import.meta.url), 'app-ui.js', { I: {}, MI: {}, el: element, document, history: { state: null }, narrow: () => false, $: () => element(), setTimeout: (f) => timers.push(f), clearTimeout: noop });
    for (const [row, said] of [[true, '인용 복사'], [false, '복사했습니다']]) {
      const marks = new Set(), lab = { childElementCount: 0, textContent: '인용 복사' };
      const b = { isConnected: true, childElementCount: 2, offsetWidth: 94, style: {}, querySelector: () => lab, closest: (q) => (q === '.bar' ? (row ? {} : null) : b),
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
