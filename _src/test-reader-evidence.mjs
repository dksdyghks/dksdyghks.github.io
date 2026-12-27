// 읽기: 메모에 담기의 줄, 메모의 자취, 인쇄 쪽수, 패널의 첫 탭, 찾은 곳과 목록, PDF 엔진이 다시 열리기. 이름은 지어낸 것.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readerWith, loadShelf, browserDefaults } from './lib-module-harness.mjs';
globalThis.matchMedia = browserDefaults().matchMedia;

for (const dir of ['site/shelf', '../1502', '../0608']) {
  const url = (f) => new URL(dir + '/' + f, import.meta.url);
  const papers = await import(url('papers.js')), biblio = await import(url('biblio.js')), kci = await import(url('kci.js'));
  const naming = await import(url('naming.js')), refs = await import(url('refs.js')), M = await import(url('draftmodel.js')), ev = await import(url('evidence.js')), { placeOf, EVIDENCE_TEXT } = await import(url('store.js'));
  const file = { id: 'a', name: '홍길동_선거제도와 대표성.pdf' }, bare = { id: 'b', name: '스캔 자료.pdf' };
  const S = { index: { files: [file, bare] }, state: { files: {} }, tabs: [] };
  const LINE = '공법연구 제51집 제3호 · 한국공법학회 · 2023. 2.', BASE = '홍길동, "선거제도와 대표성", 『공법연구』 제51집 제3호, 한국공법학회, 2023. 2.';
  let mend;
  const app = await loadShelf(new URL(dir + '/', import.meta.url), ['app-marks.js', 'app-memos.js', 'app-paper-info.js', 'kci-match.js'], {
    S, naming, papers, biblio, kci, fileById: (id) => S.index.files.find((f) => f.id === id), store: { placeOf, mendEvidence: (f) => { mend = f; } },
    syncEvidenceNow: async () => {}, citeLine: (f) => f.line || (f.id === 'a' ? LINE : ''), stem: (s) => s.replace(/\.pdf$/, ''), shownName: (f) => f.name.replace(/\.pdf$/, '').replace('_', ', '),
  }, { swapDeclared: true });
  const WHOLE = '선거제도와 대표성 - 비례대표제를 중심으로 -', reset = () => { delete file.po; delete file.title; S.state.files = {}; };

  test(dir + ' a passage of a paper is cited with the printed page only where it is known; an older row says its pages of the PDF', () => {
    reset();
    assert.equal(app.pinned(BASE, 2, 3, null), BASE); assert.equal(app.pinned(BASE, 2, 3, 200), BASE + ', 203-204면'); assert.equal(app.pinned(BASE, 2, 2, 100), BASE + ', 103면'); assert.equal(app.pinned(BASE, 2, 2, -4), BASE);
    const row = (...id) => ({ kind: 'PDF', file: 'a', page: 2, cite: BASE, identity: JSON.stringify(['a', 2, ...id]) }), at = [3, [0.123, 0.3, 0.6, 0.02]];
    assert.equal(ev.kindOf(row(...at)), 'PDF 3–4쪽'); assert.equal(ev.kindOf(row(2, null, 'm3')), 'PDF 3쪽');
    assert.equal(ev.kindOf({ ...row(...at), identity: row(...at).identity + ' 사본 2' }), 'PDF 3–4쪽');   // (a copy of a row has the place of the row)
    const memo = '“' + '가'.repeat(6000) + '”\n\n' + '나'.repeat(4000);   // (the longest sentence and the longest memo: whole)
    assert.equal(ev.entry({ ...row(...at), title: '가', memo }, '쟁점').memo, memo); assert.ok(memo.length <= EVIDENCE_TEXT);
  });

  test(dir + ' 메모에 담기 closed: its close event passes while the window is on the page (the round with the server), and only then it goes', async () => {
    const was = globalThis.document, seen = [];
    class Win extends EventTarget {
      up = false; get open() { return this.up; } setAttribute() {} showModal() { this.up = true; }
      close() { this.up = false; setTimeout(() => { seen.push(this.on); this.dispatchEvent(new Event('close')); }); }   // (the browser sends the event later)
      remove() { this.on = false; }
      querySelector() { return { value: '', focus() {} }; }
    }
    let win, lock = null; const later = () => new Promise((r) => setTimeout(r, 5));
    globalThis.document = { addEventListener() {}, querySelector: (q) => (q === '.lock-wrap' ? lock : null), createElement: () => (win = new Win()), body: { append: (x) => { x.on = true; } } };
    try {
      await ev.openEvidence({ room: 'r', source: { kind: '판결', cite: '시험 1' }, store: { evidenceRows: async () => [] }, live: () => true });
      lock = {}; win.close(); await later(); assert.deepEqual([win.on, win.up], [true, false]);   // (closed by the lock, which shows it again: kept, with what was written)
      lock = null; win.showModal();
      win.onclick({ target: { closest: () => ({ dataset: { ev: 'close' } }) } }); await later();
      assert.deepEqual([seen, win.on, win.up], [[true, true], false, false]);
      // (closed by the lock while something was on its way, then done with: it goes all the same, and does not come back)
      await ev.openEvidence({ room: 'r', source: { kind: '판결', cite: '시험 1' }, store: { evidenceRows: async () => [] }, live: () => true });
      lock = {}; win.close(); await later(); assert.equal(win.on, true);
      win.onclick({ target: { closest: () => ({ dataset: { ev: 'close' } }) } }); await later(); assert.deepEqual([win.on, win.up], [false, false]); lock = null;
      // closed by the browser itself over a 'no' (Esc or the phone's back pressed once more): it stands again at once, never a dead window that lets none open
      await ev.openEvidence({ room: 'r', source: { kind: '판결', cite: '시험 1' }, store: { evidenceRows: async () => [] }, live: () => true });
      win.close(); await later(); assert.deepEqual([win.on, win.up], [true, true]);
      win.onclick({ target: { closest: () => ({ dataset: { ev: 'close' } }) } }); await later(); assert.deepEqual([win.on, win.up], [false, false]);
    } finally { globalThis.document = was; }
  });

  test(dir + ' a file closed on a PC: the focus is on its row again; not on a touch screen, nor when something else has it', async () => {
    for (const [fine, elsewhere, want] of [[true, false, ['.content .row[data-file="h"] .meta']], [false, false, []], [true, true, []]]) {
      const body = { classList: { toggle() {} } }, got = [], S = { readerId: 'h', hwp: { destroy() {} } };
      const door = await loadShelf(new URL(dir + '/', import.meta.url), ['app-reading.js'], { S, document: { ...browserDefaults().document, body, activeElement: elsewhere ? {} : body, querySelectorAll: () => [] }, matchMedia: () => ({ matches: fine, addEventListener() {} }),
        $: (q) => ({ focus: () => got.push(q) }), shared: {}, upSay() {}, watchList: () => [], render() {} });
      door.closeReader(); assert.deepEqual([got, S.readerId, S.hwp], [want, null, null]);
    }
  });

  test(dir + ' the sources changed while a round with the server is on: another round follows at once, not in five minutes', async () => {
    const src = await (await import('node:fs/promises')).readFile(url('app.js'), 'utf8');
    const from = src.indexOf('let evidenceRun=null'), part = src.slice(from, src.indexOf("document.addEventListener('close'", from)).replace("import('./evidence.js')", 'evidence');
    const waits = []; let done, asked = 0;
    const run = Function('api', 'ROOM', 'store', 'document', 'notebookAllowed', 'setTimeout', 'clearTimeout', 'evidence', 'S', 'shared', '$', 'notifyNotebook', 'notebookLabel', 'WIPED', 'let notebookState={enabled:true},evidenceTrouble="";' + part + ';return syncEvidenceNow')(
      { hasToken: () => true }, 'r', { get: async () => undefined }, { hidden: false, querySelector: () => null }, () => true, (f, ms) => waits.push(ms), () => {}, { syncEvidence: () => new Promise((r) => { asked++; done = () => r('complete'); }) }, { view: {} }, {}, () => null, () => {}, () => {}, 'w');
    const step = () => new Promise(setImmediate);
    const first = run(); await step();
    const again = run(); await step();
    assert.equal(asked, 1, 'one round at a time');
    done(); await first; await step();
    assert.equal(asked, 2, 'what was kept meanwhile goes at once');
    done(); await again;
    assert.deepEqual(waits.slice(0, 1), [300000]);
  });

  test(dir + ' the sources the server will not take are told on the 메모 screen, and no more once it has them; no connection is no trouble', async () => {
    const src = await (await import('node:fs/promises')).readFile(url('app.js'), 'utf8'), cut = (a, b) => { const i = src.indexOf(a); return src.slice(i, src.indexOf(b, i)); };
    const span = {}, line = { hidden: true }; let answer;
    const run = Function('api', 'ROOM', 'store', 'document', 'notebookAllowed', 'setTimeout', 'clearTimeout', 'evidence', 'S', '$', 'notifyNotebook', 'shared', 'WIPED', 'let notebookState={enabled:true},notebookBusy=false;' + cut('const notebookInfo=', '// ').replace(/\n[^]*$/, '') + cut("let evidenceTrouble=''", 'function notebookLabel') + cut('function notebookLabel', '\n}\n') + '\n}\n'
      + cut('let evidenceRun=null', "document.addEventListener('close'").replace("import('./evidence.js')", 'evidence') + ';return syncEvidenceNow')(
      { hasToken: () => true }, 'r', { get: async () => undefined }, { hidden: false, querySelector: () => null, querySelectorAll: () => [] }, () => true, () => 1, () => {}, { syncEvidence: async () => { if (answer) throw answer; return 'complete'; } }, { view: {} }, (q) => (q === '.mm-state' ? line : q === 'span' ? span : {}), () => {}, {}, 'w');
    const told = async (e) => { answer = e; await run(); return line.hidden ? '' : span.textContent; }, no = (status) => Object.assign(new Error('x'), { status });
    assert.deepEqual([await told(no(413)), await told(no(400)), await told(no(500)), await told(new Error('offline')), await told(null)], ['메모가 많아 동기화하지 못합니다 · 백업해 주세요', '동기화하지 못했습니다 · 5분 뒤 다시 합니다', '동기화하지 못했습니다 · 5분 뒤 다시 합니다', '동기화하지 못했습니다 · 5분 뒤 다시 합니다', '']);
  });

  test(dir + ' a device whose sync was turned off says so on the 메모 screen, with the way to turn it on where the server is ready', async () => {
    const src = await (await import('node:fs/promises')).readFile(url('app.js'), 'utf8'), at = src.indexOf('const notebookInfo='), end = src.indexOf('function notebookLabel'), span = {}, button = {}, line = {}, inPaper = {};
    const told = (enabled, ready) => { Function('$', 'document', 'notebookState', 'notebookReady', 'notebookBusy', 'shared', src.slice(at, src.indexOf('\n}\n', end) + 3) + 'notebookLabel()')(
      (q) => (q === '.mm-state' ? line : q === 'span' ? span : button), { querySelectorAll: () => [inPaper] }, { enabled }, ready, false, {}); assert.equal(inPaper.textContent, enabled ? '' : '동기화 꺼짐', 'over a paper’s memos the same'); return line.hidden ? '' : span.textContent + (button.hidden ? '' : ' ' + button.textContent); };
    assert.deepEqual([told(false, true), told(false, false), told(true, true)], ['동기화 꺼짐 켜기', '동기화 꺼짐', '']);
  });

  test(dir + ' a long memo’s buttons stay in view in its window', async () => {
    const css = await (await import('node:fs/promises')).readFile(url('app.css'), 'utf8');
    assert.match(css, /\.mm-acts \{[^}]*position: sticky; bottom: -16px;[^}]*background: var\(--card\)/);
  });

  test(dir + ' the page is the footnote’s pin, never the paper’s span', () => {
    const r = refs.parse(BASE + ', 203-204면', 'PDF');
    assert.equal(r.pin, '203-204'); assert.equal(r.pages, undefined);
    const b = M.addLink(M.block('body', '논점'), { cite: BASE + ', 203-204면', kind: 'PDF' }, 2);
    const text = M.notes({ blocks: [b] })[0].text;
    assert.match(text, /, 203-204면\.$/); assert.doesNotMatch(text, /PDF/);
    assert.equal(refs.parse(BASE + ', 1-30면', '논문').pages.last, 30);
  });

  test(dir + ' an older row is mended when read; one not surely ours is left as it is', () => {
    reset();
    const row = (cite, x = {}) => ({ issue: '가', kind: 'PDF', title: '홍길동, 선거제도와 대표성', file: 'a', page: 2, identity: '["a",2,3]', rev: 'r', at: 1, cite, ...x });
    const old = row(`홍길동, 선거제도와 대표성, ${LINE}, PDF 3–4쪽`);
    assert.deepEqual(mend(old), { ...old, cite: BASE });
    assert.equal(mend(row(`홍길동, 선거제도와 대표성, ${LINE}, 201–202쪽`)).cite, BASE + ', 201-202면');   // (its own printed page kept)
    S.state.files.a = { o: 200 };
    assert.equal(mend(old).cite, BASE + ', 203-204면');
    assert.equal(mend(row(BASE)).cite, BASE + ', 203-204면');
    assert.equal(mend(row(BASE + ', 203-204면', { identity: '["a",2,3] 사본 1' })).cite, BASE + ', 203-204면');
    assert.equal(mend(row(BASE + ', 55면')).cite, BASE + ', 55면');
    file.po = 10;
    assert.equal(mend(row(BASE + ', 55면')).cite, BASE + ', 13-14면');   // (인쇄 쪽수 set since)
    for (const r of [row('다른 사람, 다른 글, PDF 3쪽'), row('홍길동, 선거제도와 대표성, PDF 3쪽', { file: 'none' }), row(BASE + ', 각주 3'),
      { ...row('스캔 자료, PDF 3쪽'), title: '스캔 자료', file: 'b' }, { ...old, kind: '논문' }]) assert.equal(mend(r), r);
  });

  test(dir + ' the whole title known since: what was kept with the main title alone is read with it', () => {
    reset();
    const W = BASE.replace('대표성"', '대표성 - 비례대표제를 중심으로 -"'), row = (cite, x = {}) => ({ issue: '가', kind: 'PDF', title: '홍길동, 선거제도와 대표성', file: 'a', page: 2, identity: '["a",2,2]', rev: 'r', at: 1, cite, ...x });
    file.title = WHOLE;
    for (const [was, now] of [[BASE, W], [BASE + ', 55면', W + ', 55면'], [`홍길동, 선거제도와 대표성, ${LINE}, PDF 3쪽`, W], [W + ', 55면', W + ', 55면'],
      [BASE.replace('제3호', '제4호') + ', 55면', W.replace('제3호', '제4호') + ', 55면']]) assert.deepEqual(mend(row(was)), { ...row(was), cite: now }, was);
    // (a footnote with no page of its own: only its title; the owner's words after it stay)
    assert.equal(mend(row(BASE + ', 각주 3', { page: undefined })).cite, W + ', 각주 3');
    for (const r of [row(W), row(W, { page: undefined }), row('홍길동, "선거제도와 대표성의 위기", 다른 책'), row(BASE, { file: 'none' }), { ...row(BASE), kind: '논문' }]) assert.deepEqual(mend(r), r);
    file.title = ''; assert.deepEqual(mend(row(BASE)), row(BASE));
  });

  test(dir + ' what an older version kept of this very paper is read as it is cited now; the owner’s own words are not', () => {
    const at = (name, x, cite) => (S.index.files[2] = { id: 'z', name: name + '.pdf', ...x }) && mend({ kind: 'PDF', title: '', page: 2, identity: '["z",2,2]', cite, file: 'z' }).cite;
    const line = '교정연구 제63호 · 한국교정학회 · 2014. 6.', rest = ', 『교정연구』 제63호, 한국교정학회, 2014. 6.', old = rest.replace('63호', '63권'), long = 'Featherstone, Maximilian·Wolfeschlegel, Bartholomew';
    for (const [name, x, was, now] of [
      ['홍길동_수용자의 권리', { line }, '홍길동, "수용자의 권리"' + old, '홍길동, "수용자의 권리"' + rest],
      ['홍길동_수용자의 권리', { line }, '홍길동, "수용자의 권리"' + old + ', 7면', '홍길동, "수용자의 권리"' + rest + ', 7면'],
      [long + '_The Rule of Law', { line }, '"The Rule of Law"' + rest + ', 7면', long + ', "The Rule of Law"' + rest + ', 7면'],
      [long + '_The Rule of Law', { line, title: 'The Rule of Law: A History' }, '"The Rule of Law: A History"' + old, long + ', "The Rule of Law: A History"' + rest],
      ['홍길동_「행형법」상 수용자의 권리', { line, title: '행형법상 수용자의 권리', nameLock: true }, '홍길동, "행형법상 수용자의 권리"' + rest, '홍길동, "「행형법」상 수용자의 권리"' + rest],
      // (another issue, and a line without its author where the app would have named one)
      ['홍길동_수용자의 권리', { line }, '홍길동, "수용자의 권리"' + old.replace('63', '64'), '홍길동, "수용자의 권리"' + old.replace('63', '64')],
      ['홍길동_수용자의 권리', { line }, '"수용자의 권리"' + rest, '"수용자의 권리"' + rest],
    ]) assert.equal(at(name, x, was), now);
    S.index.files.length = 2;
  });

  test(dir + ' 내 원고: one paper cited before and after its whole title was known is one source', async () => {
    reset(); file.title = WHOLE;
    const { readAll } = await import(url('sidedraft.js')), link = (cite, from) => ({ cite, kind: 'PDF', from: { file: 'a', page: 2, ...from } });
    const b = [link(BASE, { type: 'file' }), link(BASE + ', 3면', { type: 'evidence', ref: '["a",2,2]' }), link(BASE.replace('대표성"', '대표성 - 비례대표제를 중심으로 -"'), { type: 'file' })].reduce((x, l, i) => M.addLink(x, l, i + 1), M.block('body', '논점과 근거'));
    const d = { ...M.create('글'), blocks: [b] }, [got] = await readAll({ entries: async () => [[M.keyOf('r', d.id), d]], mended: mend }, 'r');
    assert.deepEqual(M.notes(got).map((n) => n.text), ['홍길동, "선거제도와 대표성 - 비례대표제를 중심으로 -", 『공법연구』 제51집 제3호, 한국공법학회, 2023.', '위의 글, 3면.', '위의 글.']);
    // (its printed pages known: the page of a mark's note is its pin, and stays away where the writer took it out)
    file.po = 50; const mark = (pin) => ({ ...link(BASE, { type: 'mark', ref: 'm' }), pin }), two = { ...d, blocks: [M.addLink(M.addLink(M.block('body', '논점과 근거'), mark(''), 1), mark('54면'), 2)] }, [again] = await readAll({ entries: async () => [[M.keyOf('r', d.id), two]], mended: mend }, 'r');
    assert.deepEqual(M.notes(again).map((n) => n.text), ['홍길동, "선거제도와 대표성 - 비례대표제를 중심으로 -", 『공법연구』 제51집 제3호, 한국공법학회, 2023.', '위의 글, 54면.']);
  });

  test(dir + ' a paper opened: the left menu goes, its head shows the name, what is copied of it get the whole title, and the 원고 beside it is offered even before any draft is written', async () => {
    reset(); const hooks = [], put = [], { document } = browserDefaults(); document.body.appendChild = () => {};
    class Reader { constructor(host, o) { this.o = o; } async start() {} focusPages() {} }
    const { openFile } = await loadShelf(new URL(dir + '/', import.meta.url), ['app-reading.js', 'app-paper-info.js', 'kci-match.js'], {
      S: { ...S, cached: new Set(), prefs: {} }, shared: {}, document, naming, papers, biblio, kci, Reader, fileById: (id) => S.index.files.find((f) => f.id === id), isDoc: () => false, tabInfo: () => [], addTab: () => ({}), noteGone() {}, noteScroll() {}, toast: (t) => put.push(t),
      el: () => ({ style: {}, classList: { remove() {} }, remove() {} }), history: { pushState() {} }, navigator: { onLine: false }, store: { get: async (k) => (k === 'files' ? new Blob(['x']) : null) }, pdfkit: { openBytes: async () => ({ numPages: 3 }) },
      closeRail: () => put.push('menu'), passageDesk() {}, stem: (x) => x.replace(/\.pdf$/, ''), shownName: (f) => f.name.replace(/\.pdf$/, '').replace('_', ', '), hasDrafts: () => false, rested: () => false, labnext: (what, rd, o) => hooks.push(o), setTimeout: () => 0,
    });
    const { o } = await openFile('a'); assert.deepEqual([o.title, o.citeTitle(), hooks[0].title, put], ['홍길동, 선거제도와 대표성', '홍길동, 선거제도와 대표성', '홍길동_선거제도와 대표성', ['menu']]);
    file.title = WHOLE;   // (known only since it was opened)
    assert.deepEqual([o.title, o.citeTitle(), hooks[0].title], ['홍길동, 선거제도와 대표성', '홍길동, ' + WHOLE, '홍길동_' + WHOLE]);
  });

  test(dir + ' a paper left on its last page comes back there; read on on another device since, or while it opened, it is there it opens; marks this device has no room for go straight to the server', async () => {
    reset(); const { document } = browserDefaults(), sent = [], went = [], said = []; document.body.appendChild = () => {}; let meanwhile = () => {};
    class Reader { constructor(host, o) { this.o = o; } async start() { meanwhile(); } focusPages() {} }
    const S3 = { ...S, cached: new Set(), prefs: {}, tabs: [], state: { files: { a: { page: 11, y: .3, at: 50, done: true } } } };
    const { openFile } = await loadShelf(new URL(dir + '/', import.meta.url), ['app-reading.js'], { AGAIN: 1, rested: () => false, goOn: () => went.push(S3.state.files.a.page), saveMarks: async () => { throw new Error('full'); }, api: { putMarks: async (id, list) => { sent.push([id, list]); } },
      S: S3, shared: {}, document, naming, Reader, fileById: (id) => S.index.files.find((f) => f.id === id), isDoc: () => false, tabInfo: () => [], addTab: () => ({ page: 4, y: .1, zoom: 1 }), noteGone() {}, noteScroll() {}, toast: (t) => said.push(t), shownName: (f) => f.name, closeRail() {},
      el: () => ({ style: {}, classList: { remove() {} }, remove() {} }), history: { pushState() {}, replaceState() {} }, navigator: { onLine: false }, store: { get: async (k) => (k === 'files' ? new Blob(['x']) : null) }, pdfkit: { openBytes: async () => ({ numPages: 12, destroy() {} }) }, passageDesk() {}, hasDrafts: () => false, labnext: () => {}, setTimeout: () => 0 });
    const at = async (how) => { S3.reader = S3.readerId = null; const { o } = await openFile('a', how); return [o.at.page, o.at.y]; };
    assert.deepEqual(await at({ resume: true }), [11, .3]); assert.deepEqual(await at(), [undefined, undefined], 'opened from the shelf a paper read to its end begins again');
    S3.tabs = [{ id: 'a', at: 60 }]; assert.deepEqual(await at({ tab: true }), [4, .1]); S3.tabs = [{ id: 'a', at: 40 }]; assert.deepEqual(await at({ tab: true }), [11, .3]);
    meanwhile = () => { S3.state.files.a = { page: 6, y: 0, at: 90 }; }; await at(); assert.deepEqual(went, [6]);
    S3.reader = S3.readerId = null; const { o } = await openFile('a'); await o.onMarks([{ id: 'm' }]); assert.deepEqual([sent, said], [[['a', [{ id: 'm' }]]], []]);
  });

  test(dir + ' a paper or 한글 file that does not open is closed whole: its PDF does not stay in memory, and the keys go on from its row', async () => {
    for (const doc of [false, true]) {
      reset(); const said = [], at = [], S2 = { ...S, cached: new Set(), prefs: {} }, { document } = browserDefaults(); document.body.appendChild = () => {}; document.activeElement = document.body;
      let ended = 0; class Reader { async start() { throw new Error('a page that cannot be read'); } destroy() {} }
      const { openFile } = await loadShelf(new URL(dir + '/', import.meta.url), ['app-reading.js', 'app-paper-info.js', 'kci-match.js'], {
        S: S2, shared: {}, document, naming, papers, biblio, kci, Reader, api: { serverDown: () => false }, fileById: (id) => S.index.files.find((f) => f.id === id), isDoc: () => doc, tabInfo: () => [], addTab: () => ({}), noteGone() {}, noteScroll() {}, toast: (t) => said.push(t), shownName: (f) => f.name, closeRail() {}, goTo() {}, render() {}, matchMedia: () => ({ matches: true }), $: (q) => ({ focus: () => at.push(q) }),
        el: () => ({ style: {}, classList: { add() {}, remove() {} }, remove() {}, replaceChildren() {}, append() {}, focus() {} }), history: { pushState() {}, replaceState() {} }, navigator: { onLine: doc }, store: { get: async (k) => (k === 'files' ? new Blob(['x']) : null) }, pdfkit: { openBytes: async () => ({ numPages: 3, destroy() { ended++; } }) }, setTimeout: () => 0,
        './app-hwp.js': { openHwpFile: async () => { throw new Error('cut'); } },
      });
      await openFile('a'); assert.deepEqual([said, ended, S2.readerId, at], [['파일을 열지 못했습니다'], doc ? 0 : 1, null, ['.content .row[data-file="a"] .meta']]);
    }
  });

  test(dir + ' 내 원고 read again: no PDF page left in a footnote, an older line mended', async () => {
    reset();
    const { readAll } = await import(url('sidedraft.js'));
    const b = M.addLink(M.addLink(M.block('body', '논점'), { cite: BASE, kind: 'PDF', pin: 'PDF 3쪽', from: { type: 'file', file: 'a', page: 2 } }, 1),
      { cite: `홍길동, 선거제도와 대표성, ${LINE}, PDF 3쪽`, kind: 'PDF', from: { type: 'evidence', file: 'a', page: 2, ref: '["a",2,2]' } }, 2);
    const d = { ...M.create('글'), blocks: [{ ...b, links: [...b.links, { ...b.links[0], id: 'x', pin: '45면 각주 3' }] }] };
    const [got] = await readAll({ entries: async () => [[M.keyOf('r', d.id), d]], mended: mend }, 'r');
    const links = got.blocks[0].links;
    assert.deepEqual(links.map((l) => l.pin).sort(), ['', '', '45면 각주 3']);
    assert.ok(links.every((l) => l.cite === BASE && l.from.page === 2));
  });

  test(dir + ' 메모에 담기: words longer than can be kept are refused, not cut, and the window stays with them', async () => {
    const was = globalThis.document, fields = { issue: { value: '쟁점' }, memo: {} }, status = { classList: { add() {} } }, form = {}, kept = [];
    const win = Object.assign(new EventTarget(), { setAttribute() {}, removeAttribute() {}, showModal() { this.open = true; }, close() { this.open = false; }, remove() {},
      querySelector: (q) => (q === 'form' ? form : q === '.ev-status' ? status : q === '[type=submit]' ? { focus() {} } : fields[/^\[name=(\w+)\]$/.exec(q)?.[1]] || null) });
        globalThis.document = { addEventListener() {}, querySelector: () => null, body: { append() {} }, createElement: () => win };
    try {
      await ev.openEvidence({ room: 'r', live: () => true, toast() {}, source: { kind: '판결', cite: '시험 1' }, store: { evidenceRows: async () => [], saveEvidence: async (r, [x]) => { kept.push(x); return [x]; } } });
      const save = async (text) => { fields.memo.value = text; form.onsubmit({ preventDefault() {} }); await new Promise(setImmediate); };
      await save('가'.repeat(EVIDENCE_TEXT + 1)); assert.deepEqual([kept.length, status.textContent, win.open], [0, '글이 너무 깁니다', true]);
      await save('가'.repeat(EVIDENCE_TEXT)); assert.deepEqual([kept[0].memo.length, win.open], [EVIDENCE_TEXT, false]);
    } finally { globalThis.document = was; }
  });

  test(dir + ' 메모에 담기 offers no issue but the one just used, and without one the source is kept as a memo without an issue', async () => {
    const was = globalThis.document, kept = [], said = [], issue = {}, form = {};
    const win = Object.assign(new EventTarget(), { setAttribute() {}, removeAttribute() {}, showModal() { this.open = true; }, close() { this.open = false; }, remove() {},
      querySelector: (q) => (q === 'form' ? form : q === '[name=issue]' ? issue : { value: '', focus() {} }) });
    globalThis.document = { querySelector: () => null, body: { append() {} }, createElement: () => win };
    const fresh = await import(url('evidence.js') + '?fresh'), store = { evidenceRows: async () => [{ issue: '가상 쟁점', at: 1 }, { issue: '쟁점 없음', at: 2 }], saveEvidence: async (r, [x]) => { kept.push(x.issue); return [x]; } };
    const round = async (text) => {
      await fresh.openEvidence({ room: 'r', live: () => true, toast: (t) => said.push(t), source: { kind: '판결', cite: '시험 1' }, store });
      const offered = /name="issue"[^>]* value="([^"]*)"/.exec(win.innerHTML)[1], list = [...win.innerHTML.matchAll(/<option value="([^"]*)"/g)].map((m) => m[1]);
      issue.value = text ?? offered; form.onsubmit({ preventDefault() {} }); await new Promise(setImmediate);
      return [offered, list];
    };
    try {
      assert.deepEqual(await round(), ['', ['가상 쟁점']]);
      assert.deepEqual(await round('가상 쟁점'), ['', ['가상 쟁점']]);
      assert.deepEqual(await round(), ['가상 쟁점', ['가상 쟁점']]);
      assert.deepEqual([kept, said], [['쟁점 없음', '가상 쟁점', '가상 쟁점'], ['메모에 담았습니다', '메모 ‘가상 쟁점’에 담았습니다', '메모 ‘가상 쟁점’에 담았습니다']]);
    } finally { globalThis.document = was; }
  });

  const mkEl = () => ({ style: { setProperty(k, v) { this[k] = v; } }, className: '', children: [], replaceChildren(...x) { this.children = x; this.drawn = (this.drawn || 0) + 1; } });
  const reader = async (x = {}) => {
    const Reader = await readerWith(new URL(dir + '/', import.meta.url), { el: (t, c) => ({ ...mkEl(), className: c }), innerWidth: 1200, ...x });
    return Object.create(Reader.prototype);
  };
  test(dir + ' a memo’s trace: only pages whose memos changed are drawn, and a tap finds the line and the dot', async () => {
    const r = await reader(), layers = new Map();
    Object.assign(r, { pages: [0, 1, 2].map((n) => ({ n, cw: 600, ch: 800, edge: 0.1 })), overlay: (p) => { if (!layers.has(p.n)) layers.set(p.n, mkEl()); return layers.get(p.n); },
      memos: [{ id: 'm1', p: 0, y: 0.3, rect: [0.1, 0.3, 0.5, 0.02], body: '가' }, { id: 'm2', p: 2, y: 0.5, body: '나' }] });
    r.drawMemos(); r.drawMemos();
    assert.deepEqual([...layers.keys()], [0, 2]);
    assert.deepEqual([...layers.values()].map((l) => [l.drawn, l.children.length]), [[1, 2], [1, 1]]);
    assert.deepEqual(r.memosUnder(r.pages[0], 0.2, 0.31).map((m) => m.id), ['m1']);          // the line
    assert.deepEqual(r.memosUnder(r.pages[0], 0.93, 0.32).map((m) => m.id), ['m1']);         // the dot, a finger's width off
    assert.deepEqual(r.memosUnder(r.pages[2], 0.2, 0.5), []);                                 // the text beside a place alone
    // (its words changed, here or on another device: the tap opens the new ones, and nothing is drawn again)
    r.memos = [{ ...r.memos[0], body: '고침', rev: 'r2' }, r.memos[1]]; r.drawMemos();
    assert.deepEqual(r.memosUnder(r.pages[0], 0.2, 0.31).map((m) => [m.body, m.rev]), [['고침', 'r2']]);
    assert.equal(layers.get(0).drawn, 1);
    r.memos = r.memos.slice(1); r.drawMemos();
    assert.equal(layers.get(0).children.length, 0); assert.equal(layers.get(2).drawn, 1);
  });

  test(dir + ' 인쇄 쪽수 the owner set goes before what the pages were read to say, and back', async () => {
    const r = await reader();
    Object.assign(r, { labels: { confident: true, offset: 5 }, po: 200 });
    assert.equal(r.citationPage(0, 1).where, '201–202쪽');
    r.po = null; assert.equal(r.citationPage(0).where, '6쪽');
    r.po = 0; assert.deepEqual(r.citationPage(0), { where: '1쪽', printed: true });
    // (arriving from another device it is no reading: no place is saved, and the place it stands at is the same as before)
    let saved = 0; const panel = { hidden: true, querySelectorAll: () => [] };
    Object.assign(r, { o: { onPosition: () => saved++ }, pages: [{ top: 0, ch: 100 }], N: 1, updateInd() {}, tocNew() {}, $: () => panel, scroller: { scrollTop: 0, clientHeight: 100 }, readingAt: () => ({ page: 0, f: 0 }), hits: [] });
    const before = r.place(); r.setPrinted(300);
    assert.equal(saved, 0); assert.deepEqual(r.place(), before); assert.equal(r.labelOff(), 300);
  });

  test(dir + ' a passage and all the marks are copied with the paper’s whole title, the reader’s own as it is shown', async () => {
    const r = await reader(); let title = '홍길동, 선거제도와 대표성 - 비례대표제를 중심으로 -';
    Object.assign(r, { labels: { confident: true, offset: 5 }, o: { title: '홍길동, 선거제도와 대표성', citeTitle: () => title, sourceLine: () => '공법연구' }, listMarks: () => [{ p: 0, text: '표시한 문장' }], copy: (t) => { r.copied = t; } });
    assert.equal(r.passage('문장', 0).source, title + ' · 공법연구 · 6쪽');
    r.panelClick({ target: { closest: (k) => k === '[data-copyall]' } }); assert.equal(r.copied, title + ' · 공법연구\n\n6쪽  표시한 문장');
    title = ''; assert.equal(r.passage('문장', 0).source, '홍길동, 선거제도와 대표성 · 공법연구 · 6쪽');
    delete r.o.citeTitle; assert.equal(r.passage('문장', 0).source, '홍길동, 선거제도와 대표성 · 공법연구 · 6쪽');   // (a decision, an article)
  });

  test(dir + ' the panel opens on the first tab with something in it, until the reader chooses one', async () => {
    const r = await reader(), shown = [], panel = { hidden: true };
    Object.assign(r, { $: (s) => (s === '.rd-panel' ? panel : { hidden: true }), root: { classList: { toggle() {} } }, clearSel() { shown.push('sel'); }, hidePop() {}, scrimFit() {}, cjFit() {}, showTab(t) { shown.push(t); }, listMarks: () => [1], outline: [] });
    const open = () => { shown.length = 0; r.setPanel(true); return shown; };
    assert.deepEqual(open(), ['sel', 'marks']);
    r.listMarks = () => []; r.memos = [1]; assert.deepEqual(open(), ['sel', 'memos']);
    r.memos = []; assert.deepEqual(open(), ['sel', 'toc']);
    r.outline = [1]; assert.deepEqual(open(), ['sel', 'toc']);
    r.tabAuto = false; r.tab = 'view'; assert.deepEqual(open(), ['sel', 'view']);
  });

  test(dir + ' the first hit comes to rest under the list left open, which stays; going on to a hit closes it', async () => {
    for (const [top, hitAt, first] of [[1000, 500, true], [0, 60, true], [1000, 500, false]]) {
      const r = await reader();
      const sc = { scrollLeft: 0, y: top, get scrollTop() { return this.y; }, set scrollTop(v) { this.y = Math.max(0, v); }, getBoundingClientRect: () => ({ top: 50, left: 0, height: 700 }) };
      const list = { hidden: false, querySelectorAll: () => [], getBoundingClientRect: () => ({ left: 0, right: 900, bottom: 420 }) };
      Object.assign(r, { scroller: sc, $: (s) => (s === '.rd-find-list' ? list : {}), root: { classList: { contains: () => false }, querySelectorAll: () => [] }, hits: [{ page: 0 }], pages: [{ top: 0 }], scale: 1, leave() {}, cancelFoot() {}, findN() {}, scrollToPage() {}, columnForBox() {}, panelOver: () => true,
        markCur: () => ({ getBoundingClientRect: () => ({ top: hitAt + top - sc.y, bottom: hitAt + top - sc.y + 20, left: 100, right: 200, width: 100 }) }) });
      r.gotoHit(0, first);
      assert.equal(list.hidden, !first);
      if (first && top) assert.ok(hitAt + top - sc.y >= 420);
    }
  });

  test(dir + ' a word cut at a line’s end is closed in the list of hits, words written apart are not', async () => {
    await import(url('reader.js'));   // (its parts load from it)
    const { mendSplit } = await import(url('reader-find.js')), r = await reader();
    const seen = r.wordsOf(['국민의 대표성을 말한다 이 사건 법률은 이사건 아니다 이 사건 또한', '우리의 대표 성을 관한 연구 기본 권리 기본권을']);
    const mend = (...p) => mendSplit(p, seen).join('|');
    assert.equal(mend('국 우리의 ', '대표 성', '을 관한 연'), '국 우리의 |대표성|을 관한 연');
    assert.equal(mend('다 이 ', '사건', ' 법률은 이'), '다 이 |사건| 법률은 이');
    assert.equal(mend('한 기본 ', '권리', ' 기본권을 말'), '한 기본 |권리| 기본권을 말');
  });

  test(dir + ' one failed load of the PDF engine’s worker does not close the engine for good', async () => {
    const src = (await (await import('node:fs/promises')).readFile(url('pdfkit.js'), 'utf8')).replaceAll('import.meta.url', '"https://example.invalid/"').replace(/import\(V \+ /, 'load(V + ').replaceAll('export ', '');
    let up = false, asked = [], opened = 0;
    const pdfjs = { GlobalWorkerOptions: {}, getDocument: () => ({ promise: Promise.resolve(++opened) }) };
    const kit = Function('fetch', 'load', src + ';return {openBytes}')(async () => (up ? { ok: true, arrayBuffer: async () => 0 } : { ok: false }), async (u) => { asked.push(u); if (!up) throw new Error('down'); return pdfjs; });
    await assert.rejects(kit.openBytes(new Uint8Array(1)), (e) => e.code === 'offline' && e.engine);
    assert.equal(opened, 0);
    up = true;
    assert.equal(await kit.openBytes(new Uint8Array(1)), 1);
    assert.equal(await kit.openBytes(new Uint8Array(1)), 2);
    assert.equal(asked.length, 2); assert.notEqual(asked[0], asked[1]);   // (asked again once, then kept)
  });

  test(dir + ' a worker lost after the engine came: told as a connection, and the next paper gets the engine anew', async () => {
    const src = (await (await import('node:fs/promises')).readFile(url('pdfkit.js'), 'utf8')).replaceAll('import.meta.url', '"https://example.invalid/"').replace(/import\(V \+ /, 'load(V + ').replaceAll('export ', '');
    let up = true, whole = true, ended = 0; const engines = [], bytes = new Uint8Array(1);
    // (as pdf.js does: a worker that did not start once is held against every paper after it)
    const load = async (at) => { const m = { at, GlobalWorkerOptions: {}, lost: false, getDocument: () => ({ promise: (m.lost ||= !up) ? Promise.reject(new Error('Setting up fake worker failed: "Failed to fetch".')) : whole ? Promise.resolve(m) : Promise.reject(new Error('Invalid PDF structure.')), destroy: async () => { ended++; } }) }; engines.push(m); return m; };
    const kit = Function('fetch', 'load', src + ';return {openBytes,lib}')(async () => ({ ok: true, arrayBuffer: async () => 0 }), load);
    assert.equal(await kit.openBytes(bytes), engines[0]);
    up = false; await assert.rejects(kit.openBytes(bytes), (e) => e.code === 'offline' && e.engine);
    assert.equal(await kit.lib(), engines[0]);   // (what is open goes on with its own)
    up = true; assert.equal(await kit.openBytes(bytes), engines[1]); assert.equal(await kit.lib(), engines[1]);
    whole = false; await assert.rejects(kit.openBytes(bytes), /Invalid PDF/);   // a broken file is no lost engine
    whole = true; assert.equal(await kit.openBytes(bytes), engines[1]);
    assert.equal(engines.length, 2); assert.notEqual(engines[0].at, engines[1].at);
    assert.equal(ended, 2, 'what could not be opened leaves no worker behind');
  });
}
