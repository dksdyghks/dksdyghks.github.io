// Whatever takes away something the person made or kept asks first. A table of the acts, each pressed as it is in the app:
// nothing is lost while the question stands, nor after 취소; after the yes it is. The question says what goes and whether it
// comes back. (문단·각주·글 of 글쓰기: test-draft-pane; a memo thrown away: test-reading-memos; Log: test-log-write; the window: test-phone-back)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadPart, loadShelf, readerWith, fakeBox } from './lib-module-harness.mjs';
import { brief } from './site/shelf/naming.js';

const wait = (ms = 5) => new Promise((r) => setTimeout(r, ms)), copy = (x) => JSON.parse(JSON.stringify(x)), noop = () => {};

for (const room of ['./site/shelf/', '../1502/', '../0608/', '../0224/']) {
  const dir = new URL(room, import.meta.url);
  // a question that stands until the test answers it
  const asking = () => { const q = { n: 0, box: (...words) => { q.n++; q.words = words; return new Promise((r) => { q.answer = r; }); } }; return q; };

  const mark = (id, over = {}) => ({ id, p: 0, t: 1, kind: 'hl', color: '#FFE461', rects: [[.1, .15, .3, .02]], text: '기본권의 제한과 그 한계에 관하여 판단한다', ...over });
  async function shelf(q, net = { on: true }) {
    let index = { rev: 1, updated: 1, folders: [{ id: 'd', name: '선거', parent: null }, { id: 'old', name: '지난 자료', parent: null, trashed: 5 }], files: [{ id: 'a', name: '가상 논문.pdf', folder: null }, { id: 'b', name: '둘.pdf', folder: 'd' }, { id: 'gone', name: '버린 논문.pdf', folder: null, trashed: 5 }] };
    const marks = [mark('m1'), mark('m2')], kept = new Map([['marks', new Map([['a', { marks }]])], ['kv', new Map()]]);
    const act = (ops) => { for (const o of ops) index = { ...index, rev: index.rev + 1, files: index.files.filter((f) => !(o.op === 'purgeFile' && f.id === o.id) && !(o.op === 'emptyTrash' && f.trashed)).map((f) => (o.op === 'trashFile' && f.id === o.id ? { ...f, trashed: 9 } : f)), folders: index.folders.filter((f) => !(o.op === 'purgeFolder' && f.id === o.id) && !(o.op === 'emptyTrash' && f.trashed)).map((f) => (o.op === 'trashFolder' && f.id === o.id ? { ...f, trashed: 9 } : f)) }; return { index, results: ops.map(() => ({ ok: true })) }; };
    const m = await loadShelf(dir, ['app-list.js', 'app-answer-clicks.js'], {
      addEventListener: noop, navigator: { get onLine() { return net.on; } }, $: () => null, $$: () => [], pickClick: () => false, render: noop, renderBg: noop, renderUsage: noop, toast: noop, confirmBox: q.box, brief, shownName: (f) => f.name.replace('.pdf', ''),
      pushMarks: async () => {}, loadMarks: async (id) => copy(kept.get('marks').get(id).marks), saveMarks: async (id, ms) => { kept.get('marks').set(id, { marks: ms }); },
      api: { isOffline: () => false, ops: async (ops) => copy(act(ops)) }, store: { get: async (s, k) => kept.get(s)?.get(k), put: async (s, k, v) => { kept.get(s)?.set(k, v); } },
    });
    Object.assign(m.S, { index: copy(index), indexKnown: true, view: { kind: 'home', folder: null }, select: null });
    const press = (sel, dataset) => m.onContentClick({ target: { closest: (s) => (s === sel ? { dataset } : null) }, preventDefault: noop, stopPropagation: noop });
    return { m, press, here: () => [index.files, index.folders, kept.get('marks').get('a').marks.map((x) => !!x.del)] };
  }
  const Reader = await readerWith(dir, { brief, document: { querySelector: () => null } });
  const paper = (q, o = {}) => {
    const rd = Object.assign(Object.create(Reader.prototype), { pages: [0, 1].map((n) => ({ n, layer: {}, el: { querySelector: () => ({}) } })), allMarks: [mark('m1'), mark('m2', { p: 1, text: '' })], o: { id: 'a', confirm: q.box, toast: noop, ...o }, undoStack: [], walking: false, $: (s) => (s === '.rd-panel' ? { hidden: true } : null), current: () => ({ page: 0 }), drawMarks: noop, paintUndo: noop, hidePop: noop, clearSel: noop });
    return { rd, here: () => rd.marks().map((m) => m.id) };
  };
  async function memos(q) {
    let notes = [{ id: 'n1', rev: '1', body: '심사강도를 비교할 것', quote: '', topics: [], p: 0, end: 0, y: 0 }];
    const store = { ...await import(new URL('store.js', dir)), readingMemoRecords: async () => [{ fileId: 'a', notes: copy(notes) }], evidenceRows: async () => [], saveMemos: async (room, list) => { notes = notes.filter((n) => !list.some(([, was, now]) => was.id === n.id && !now)); return true; } };
    const desk = await loadShelf(dir, ['app-memo-store.js', 'memos.js'], { ...store, store, S: { state: { files: {} } }, ROOM: '1502', fileById: () => null, liveFiles: () => [], notifyNotebook: noop, queueEvidence: noop, uiGet: (k, d) => d, uiSet: noop, addEventListener: noop, confirmBox: q.box, toast: noop });
    const rd = Object.assign(Object.create(Reader.prototype), { o: { id: 'a', passages: desk.passageDesk('a') }, memos: notes, undoStack: [], paintUndo: noop, $: () => null });
    return { rd, here: () => notes.map((n) => n.id) };
  }
  async function ledger(q) {   // (메모에 담기, with words typed)
    const els = new Map(), on = {}, node = (sel) => ({ sel, value: '', dataset: {}, classList: { toggle: noop }, setAttribute: noop, focus: noop, addEventListener: noop, append: noop, querySelectorAll: () => [] });
    const dialog = { ...node('dialog'), open: false, isConnected: true, removeAttribute: noop, addEventListener: (t, f) => (on[t] ||= []).push(f), dispatchEvent: noop, showModal() { this.open = true; }, close() { this.open = false; }, remove: noop, querySelector: (s) => { if (!els.has(s)) els.set(s, node(s)); return els.get(s); } };
    const { openEvidence } = await loadPart(dir, 'evidence.js', { brief, document: { createElement: () => dialog, querySelector: () => null, body: { append: noop } } });
    await openEvidence({ room: '1502', live: () => true, toast: noop, confirm: q.box, source: { kind: '판결', title: '가상 결정', cite: '헌재 2099. 1. 1. 2099헌가1', url: '' }, store: { evidenceRows: async () => [] } });
    const press = (ev) => { const b = { dataset: { ev }, closest: () => b }; return dialog.onclick({ target: b }); };
    els.get('form').oninput();
    return { press, here: () => dialog.open };
  }
  async function settings(q, kind) {
    let devs = [{ id: 'k', name: '가상 기기', seen: 1, kind }]; const { box, $, get } = fakeBox();
    const m = await loadPart(dir, 'app-settings.js', { $, esc: String, resetSection: noop, S: { index: { files: [] }, cached: new Set(), prefs: {} }, liveFiles: () => [], store: { filesSize: async () => 0, estimate: async () => null }, api: { devices: async () => copy(devs), dropDevice: async (id) => { devs = devs.filter((d) => d.id !== id); } }, sheet: () => box, size: () => '', ago: () => '', keepMode: () => 'opened', uiGet: () => ({}), MARKS: [], MARK_DEF: {}, markName: String, errList: () => [], LOCK_OPTS: [], lockAfter: () => '1', SIZE_OPTS: [], textSize: () => 'm', sizeText: noop, laws: {}, pfind: {}, currentLawRows: () => [], confirmBox: q.box, toast: noop });
    await m.settings(); const b = { dataset: { drop: 'k' }, closest: (s) => (s === '[data-drop]' ? b : s === 'li' ? { remove: noop } : null) };
    return { go: () => get('.devs').onclick({ target: b }), here: () => devs.length };
  }
  async function oldMarks(q) {   // (예전 표시 되살리기, over the marks there are now)
    const { box, get } = fakeBox(), back = [], now = { marks: [mark('m1')], rev: 1 };
    const m = await loadShelf(dir, ['app-marks.js'], { addEventListener: noop, navigator: { onLine: true }, $: (s, r) => (r?.sel ? r.querySelector(s) : r ? { textContent: '12월 1일' } : null), $$: () => [], sheet: () => box, closeSheet: noop, toast: noop, shownName: () => '가상 논문', confirmBox: q.box, noNet: () => false,
      api: { isOffline: () => false, hasToken: () => true, marksHistory: async () => [{ ts: 7, updated: 7, n: 3 }], marks: async () => copy(now), restoreMarks: async (...x) => { back.push(x); return { marks: [], updated: 9 }; } },
      store: { get: async (s) => (s === 'marks' ? copy(now) : null), put: noop, updateMarks: async () => null } });
    await m.marksBack({ id: 'a', name: '가상 논문.pdf' });
    return { go: () => get('.hist').onclick({ target: { closest: () => ({ dataset: { ts: '7' } }) } }), here: () => back };
  }
  async function journal(q, typed) {   // (학술지 정보 typed in by hand, read from the file again; typed: left with words not saved)
    const { box, get } = fakeBox(), wrap = {}; let open = true; box.closest = () => wrap; const f = { id: 'a', name: '가상 논문.pdf', paper: { journal: '가상법학' }, paperLock: true }; box.querySelectorAll = () => [];
    const m = await loadPart(dir, 'app-ui.js', { I: {}, MI: {}, unbidi: String, liveFiles: () => [], addEventListener: noop, history: { state: null }, setTimeout: noop, document: { querySelector: () => null }, S: { info: {} }, askedInfo: new Set(), stem: String, hasAuthor: () => false, esc: String, infoOf: () => f.paper, locked: () => f.paperLock, pubText: String, toast: noop, renderBg: noop, doOps: async ([o]) => { Object.assign(f, o.set); return {}; }, $: (s) => get(s) }, { replace: { sheet: () => box, confirmBox: q.box, closeSheet: () => { open = false; } }, expose: ['pubEditSheet'] });
    m.pubEditSheet(f); if (typed) return { go: (words = '제2호') => { get('input[name="issue"]').value = words; wrap._leave(); }, here: () => open };
    return { go: () => get('.auto').onclick(), here: () => f };
  }
  async function recents(q) {
    let kept = [{ q: '비례원칙', k: 'law', at: 1 }, { q: '선거권', k: 'law', at: 2 }];
    const m = await loadPart(dir, 'app-recent.js', { $: (s) => (s === '.names' ? { hidden: true } : null), S: { view: {} }, esc: (x) => x, I: {}, toast: noop, confirmBox: q.box, store: { get: async (s, k) => (k === 'srcRecent' ? copy(kept) : null), put: async (s, k, v) => { kept = v; } } }, { expose: ['loadRecent', 'onRecent'] }); await m.loadRecent();
    const press = (rc) => m.onRecent({ target: { closest: () => ({ dataset: rc }) } });
    return { go: (one) => press(one === null ? { rcClear: '' } : { rcDel: one }), here: () => kept.map((x) => x.q) };
  }

  const on = (make, go) => async (q) => { const w = await make(q); return { go: () => go(w), here: w.here }; };
  const ACTS = [
    ['a paper to the trash', '휴지통으로', '‘가상 논문’ 파일을', on(shelf, (w) => w.m.toTrash(['a'], []))],
    ['a folder to the trash', '휴지통으로', '‘선거’ 폴더와 안의 파일 1개를', on(shelf, (w) => w.m.toTrash([], ['d']))],
    ['a paper out of the trash', '지우기', '‘버린 논문’ 파일을', on(shelf, (w) => w.press('[data-purge]', { purge: 'gone' }))],
    ['a folder out of the trash', '지우기', '‘지난 자료’ 폴더를', on(shelf, (w) => w.press('[data-purge-folder]', { purgeFolder: 'old' }))],
    ['every mark of a paper, from the shelf', '모두 지우기', '표시(밑줄·형광펜) 2개를 모두', on(shelf, (w) => w.m.clearAllMarks(w.m.S.index.files[0]))],
    ['one mark', '지우기', '‘기본권의 제한과', on(paper, (w) => w.rd.deleteMark('m1'))],
    ['one mark with no words', '지우기', '이 형광펜을', on(paper, (w) => w.rd.deleteMark('m2'))],
    ['the marks of the page', '지우기', '이 쪽의 표시(밑줄·형광펜) 1개를', on(paper, (w) => w.rd.erase('page'))],
    ['every mark, in the paper', '모두 지우기', '이 문서의 표시(밑줄·형광펜) 2개를 모두', on(paper, (w) => w.rd.erase('all'))],
    ['the marks there are, for older ones', '되살리기', '지금 표시 1개를', oldMarks],
    ['학술지 정보 typed in by hand', '다시 읽기', '직접 적은 학술지 정보를', journal],
    ['학술지 정보 typed and not saved', '버리기', '저장하지 않은 내용을', (q) => journal(q, true)],
    ['a memo', '삭제', '‘심사강도를 비교할 것’ 메모를', on(memos, (w) => w.rd.memoPanelClick({ dataset: { memo: 'delete' }, closest: () => ({ dataset: { mid: 'n1' } }) }))],
    ['a source typed about and not kept', '버리기', '저장하지 않은 내용을', on(ledger, (w) => w.press('close'))],
    ['a device signed out', '로그아웃시키기', '‘가상 기기’ 기기는', (q) => settings(q, 'device')],
    ['the key of 공유', '끊기', '‘가상 기기’ 키로는', (q) => settings(q, 'inbox')],
    ['every recent search', '모두 지우기', '최근 검색 2개를', on(recents, (w) => w.go(null))],
  ];
  for (const [name, ok, what, make] of ACTS) test(`${room} ${name}: nothing goes before the yes, nor after 취소`, async () => {
    const q = asking(), w = await make(q), was = copy(w.here());
    w.go(); await wait(); assert.equal(q.n, 1); assert.deepEqual(copy(w.here()), was);
    assert.ok(q.words[1].includes(what), q.words[1]); assert.equal(q.words[2], ok);
    assert.match(q.words[1], /되(돌|살)릴 수 (있|없)습니다\.$|다시 .*(합니다|있습니다)\.$/);   // (whether it comes back)
    q.answer(false); await wait(); assert.deepEqual(copy(w.here()), was);
    w.go(); await wait(); assert.equal(q.n, 2); q.answer(true); await wait(); assert.notDeepEqual(copy(w.here()), was);
  });
  test(room + ' a folder is named with the folders in it; without the internet nothing is asked, 학술지 정보 left as it was asks nothing', async () => {
    const q = asking(), net = { on: true }, w = await shelf(q, net); w.m.S.index.folders.push({ id: 'in', name: '안쪽', parent: 'd' }, { id: 'in2', name: '더 안쪽', parent: 'in' });
    w.m.toTrash([], ['d']); assert.ok(q.words[1].startsWith('‘선거’ 폴더와 안의 폴더 2개, 파일 1개를 휴지통으로'), q.words[1]); q.answer(false);
    net.on = false; assert.equal(await w.m.toTrash(['a'], []), false); w.press('[data-purge]', { purge: 'gone' }); await wait(); assert.equal(q.n, 1);
    const j = await journal(q, true); j.go(''); await wait(); assert.deepEqual([q.n, j.here()], [1, false]);
  });
  test(room + ' a paper with marks says so before it goes to the trash; marks from a device whose clock runs ahead are cleared too, and come back', async () => {
    const q = asking(), w = await shelf(q); w.m.toTrash(['a'], []); await wait(); assert.ok(q.words[1].startsWith('표시 2개가 있는 ‘가상 논문’ 파일을 휴지통으로'), q.words[1]); q.answer(false);
    w.m.toTrash(['b'], []); await wait(); assert.ok(q.words[1].startsWith('‘둘’ 파일을'), q.words[1]); q.answer(false);
    const { mergeMarks } = await loadShelf(dir, ['app-marks.js'], { addEventListener: noop }), far = Date.now() + 9e6, first = [mark('m1', { t: far })];
    let kept = first, back; const m = await loadShelf(dir, ['app-list.js'], { addEventListener: noop, navigator: { onLine: true }, $: () => null, $$: () => [], render: noop, renderBg: noop, shownName: String, brief: String, confirmBox: async () => true, toast: (t, ms, act) => { back = act; }, mergeMarks, loadMarks: async () => copy(kept), saveMarks: async (id, ms) => { kept = mergeMarks(kept, ms); }, pushMarks: async () => {}, api: {}, store: { get: async () => null } });
    await m.clearAllMarks({ id: 'a', name: 'a' }); await wait(); assert.deepEqual(kept.map((x) => !!x.del), [true]); await back.fn(); await wait(); assert.deepEqual(kept.map((x) => !!x.del), [false]);
  });
  test(room + ' 되돌리기 is not lost to another notice: it comes back for the time it had left, until another 되돌리기 takes its place', async () => {
    const parts = [], timers = [], node = (tag, cls) => ({ cls, style: {}, children: [], classList: { add: noop, remove: noop, toggle: noop, contains: () => false }, setAttribute: noop, appendChild(x) { this.children.push(x); }, set textContent(v) { this.text = v; this.children = []; }, get textContent() { return this.text; } });
    const m = await loadPart(dir, 'app-ui.js', { I: {}, MI: {}, narrow: () => false, addEventListener: noop, el: node, setTimeout: (f, ms) => timers.push([f, ms]), clearTimeout: noop, $: () => parts[0] || null, document: { addEventListener: noop, querySelector: () => null, body: { appendChild: (x) => parts.push(x) } } });
    const says = () => (parts[0].hidden ? '' : parts[0].children.map((x) => x.text).join('|')), over = () => timers.at(-1)[0](), did = [], back = (n) => ({ label: '되돌리기', fn: () => did.push(n) });
    m.toast('글을 지웠습니다', 8000, back(1)); m.toast('저장하는 중…', 20000); m.toast('내보낼 글이 없습니다.'); assert.equal(says(), '내보낼 글이 없습니다.');
    over(); assert.equal(says(), '글을 지웠습니다|되돌리기'); assert.ok(timers.at(-1)[1] <= 8000);
    m.toast('새 버전을 받았습니다', 9000, { label: '새로 열기', fn: noop }); m.hideToast(); assert.equal(says(), '글을 지웠습니다|되돌리기');
    parts[0].children[1].onclick(); assert.deepEqual([did, says()], [[1], '']);
    m.toast('가', 8000, back(2)); m.toast('나', 8000, back(3)); over(); assert.equal(says(), '');
    let there = true; m.toast('휴지통으로 옮겼습니다', 8000, { ...back(4), still: () => there }); m.toast('저장했습니다'); over(); assert.match(says(), /되돌리기/); there = false; m.toast('되살렸습니다'); over(); assert.equal(says(), '', 'nothing is left to put back');
  });
  test(room + ' a paper taken off 학교에서 받을 논문 goes without a question, with 되돌리기', async () => {
    let kept = { ART1: { at: 2, x: { id: 'ART1', t: '하나' } }, ART2: { at: 1, x: { id: 'ART2', t: '둘' } } }, said; const was = copy(kept), sec = {};
    const m = await loadShelf(dir, ['app-paper-sheet.js'], { addEventListener: noop, document: { querySelector: () => null, addEventListener: noop }, kci: { twice: {} }, uiGet: () => copy(kept), uiSet: (k, v) => { kept = v; }, uiWhen: noop, toast: (...x) => { said = x; } }, { replace: { campusHtml: () => '' } });
    m.campusSec(sec); sec.onclick({ target: { closest: (s) => (s === '[data-campus-x]' ? { dataset: { campusX: 'ART1' } } : null) } });
    assert.deepEqual([Object.keys(kept), said[0], said[2].label], [['ART2'], '목록에서 뺐습니다', '되돌리기']); said[2].fn(); assert.deepEqual(kept, was);
  });
  test(room + ' one recent search goes without a question', async () => { const q = asking(), w = await recents(q); await w.go('선거권'); assert.deepEqual([q.n, w.here()], [0, ['비례원칙']]); });
}
