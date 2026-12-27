import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadShelf } from './lib-module-harness.mjs';

// Use the actual per-draw list builder (app-shelf.js, with app.js's liveFiles), substituting only the DOM patch and
// unrelated file controls.
async function shelf(dir) {
  const S = { index: { files: [], folders: [] }, view: { kind: 'home' }, select: null };
  const env = { isDoc: () => false, wipFile: () => false, wipTag: () => '', folderIcon: () => '', asIcons: () => false, keepColors() {}, held: () => false, holdStill() {},
    S, esc: x => x, I: {}, boxes: () => false, fileRow: f => f.name,
    patchList: (list, items, key, html) => items.forEach(item => list.set(key(item), html(item)))
  };
  const { liveFiles, patchShelfRows } = await loadShelf(new URL(dir, import.meta.url), 'app-shelf.js', env, { swapDeclared: true });
  const draw = (folders, matches = []) => {
    const list = new Map();
    patchShelfRows(list, folders, matches, liveFiles());
    return list;
  };
  return { draw, index: S.index };
}

for (const dir of ['site/shelf', '../1502', '../0608']) {
  test(dir + ' filtered rows retain the selected file, active filter and folder without a scan per result', async () => {
    let checks = 0;
    const files = Array.from({ length: 50 }, (_, i) => ({ id: String(i), name: '논문' + i, folder: 'law', stars: 1,
      get trashed() { checks++; return false; } }));
    const S = { index: { files, folders: [{ id: 'law', name: '공법' }] }, view: { kind: 'home' },
      select: { files: new Set(['0']) }, state: { files: {} }, cached: new Set(), q: '' };
    const frame = { grid: {}, list: [] };
    const env = { isDoc: () => false, wipFile: () => false, wipTag: () => '', folderIcon: () => '', asIcons: () => false, keepColors() {}, held: () => false, holdStill() {},
      S, I: {}, MI: {}, esc: x => x, localStorage: { getItem: () => 'star' }, markName: () => '인용',
      sorted: a => a, libFrame: () => frame, narrow: () => false, setAttr() {}, paint() {}, lineFor() {}, paintSteps() {},
      readingLine: () => '', boxes: () => false, subBits: (f, where) => where, nameHtml: f => f.name, titleText: f => f.name, authorText: () => '',
      drawNow() {}, coverMark: () => '', readBar: () => '', isScan: () => false,
      patchList: (list, items, key, html) => items.forEach(item => list.push(html(item)))
    };
    // (renderFolder and fileRow from app-shelf.js, the mark filter from app-prefs.js, as shipped)
    const { renderFolder, mfHtml, fileRow } = await loadShelf(new URL(dir, import.meta.url), ['app-shelf.js', 'app-prefs.js'], env, { swapDeclared: true });
    renderFolder({}, null);
    assert.equal(frame.list.length, 50);
    assert.match(frame.list[0], /row file sel/);
    assert.ok(frame.list.every(row => row.includes('공법')));
    const controls = mfHtml();
    assert.match(controls, /data-mf="star" class="on" aria-pressed="true"/);
    assert.match(controls, /50개/);
    assert.ok(checks <= 8 * files.length, `${checks / files.length} times over all of them, for ${files.length} rows`);
    // inside a folder only its papers are counted (its folders' too), a mark none of them has is not offered, and a folder with nothing marked shows no filter
    S.index.folders.push({ id: 'cases', name: '판례', parent: 'law' }, { id: 'etc', name: '기타' });
    files.push({ id: 'a', name: 'a', folder: 'cases', stars: 2 }, { id: 'b', name: 'b', folder: 'etc', stars: -3 });
    S.view.folder = 'cases'; assert.match(mfHtml(), /★.*1개|1개.*★/); assert.doesNotMatch(mfHtml(), /✓/);
    S.view.folder = 'law'; assert.match(mfHtml(), /51개/);
    S.view.folder = 'etc'; assert.match(mfHtml(), /0개/); assert.match(mfHtml(), /data-mf="ok"/);   // (the mark filtered by stays, to be let go of)
    S.view.folder = null; files.length = 50; S.index.folders.length = 1;
    assert.doesNotMatch(fileRow(files[0]), /공법/);
    S.q = '논문';
    assert.match(fileRow(files[0]), /공법/);
    // (each row's menu is named after its paper: heard one after another they would all be the same)
    S.select = null; assert.match(fileRow({ ...files[0], name: '가상의 논문' }), /aria-label="가상의 논문 메뉴"/);
  });
  test(dir + ' the button of the column at the left takes in files, and in 문서 begins a new document', async () => {
    const S = { view: { kind: 'home' } }, seen = {}, { renderTree } = await loadShelf(new URL(dir, import.meta.url), 'app-shelf.js', { S, I: {}, esc: (x) => x, $: (q) => q, childFolders: () => [], paint: (at, h) => { seen[at] = h.replace(/<[^>]*>|undefined/g, ''); }, setAttr: (at, k, v) => { seen[k] = v; } });
    for (const [kind, words] of [['home', '파일 올리기'], ['docs', '새 문서'], ['memos', '새 메모']]) { S.view = { kind }; renderTree(); assert.deepEqual([seen['.up-btn'], seen.title], [words, words]); }
  });
  test(dir + ' the rail\u2019s folders keep their order and names, a hairline (.gap) only where the kind changes', async () => {
    const names = ['KCI PUBLICATIONS', 'TALKS', '원고', '중대범죄수사청', '기소유예', '유권해석을 위한 수권과 통제의 필요성', '2026_공법연구', '임지봉 교수님', '조원용 교수님', '김대인 교수님'];
    const S = { view: { kind: 'home', folder: null }, q: '' };
    let html = '';
    const { renderTree } = await loadShelf(new URL(dir, import.meta.url), 'app-shelf.js', { S, I: { folder: '' }, esc: (x) => x, $: (q) => q, dotColor: () => '',
      childFolders: (p) => p ? [] : names.map((n, i) => ({ id: 'p' + i, name: n })), paint: (at, h) => { html = h; }, setAttr: () => {} });
    const rows = () => [...html.matchAll(/<button data-folder="(\w+)" class="([^"]*)"[^>]*>.*?<span>(.*?)<\/span>(?:<i class="fd-dot"[^>]*><\/i>)?<\/button>/g)].map((m) => [m[3], m[2].trim()]);
    renderTree();
    assert.deepEqual(rows(), names.map((n) => [n, ['중대범죄수사청', '임지봉 교수님'].includes(n) ? 'gap' : '']));   // (영문·원고 → 프로젝트 → 교수님)
    S.view.folder = 'p3'; renderTree();
    assert.deepEqual(rows().filter(([, c]) => c), [['중대범죄수사청', 'on gap'], ['임지봉 교수님', 'gap']]);   // (the one open keeps its light, and its hairline)
  });
  // the head as the shelf fills it: whose the box is, what stands in each place
  const headOf = async (S, phone = false) => {
    const seen = {}, { renderHead } = await loadShelf(new URL(dir, import.meta.url), 'app-shelf.js', { S, narrow: () => phone, boxFor: (o) => { seen.box = o; }, headFor: (h) => { seen.at = h; }, I: {}, MI: {}, esc: (x) => x, liveFiles: () => [], mfOn: () => null, citeOf: () => null, citeReady() {}, searchFor() {}, endSearch() {}, paintSteps: () => { seen.told = (seen.told || 0) + 1; }, goTo: (...to) => seen.went = to, setMarkFilter: (k) => { seen.went = ['mark', k]; }, onTools: () => { seen.went = ['tool']; } });
    return () => { renderHead(); return seen; };
  };
  const plain = (h) => (h || '').replace(/<[^>]*>/g, ''), does = (h) => [...h.matchAll(/data-(?:t="(\w+)"|(selall|mf(?=="")))/g)].map((m) => m[1] || m[2]).join(' ');
  test(dir + ' the head of the shelf: its search, one and the same in every folder, the order by its name; while choosing and in 휴지통 their own words in the place of the box', async () => {
    const S = { view: { kind: 'home', folder: null }, q: '', sort: 'opened', select: null, index: { files: [], folders: [] } }, head = await headOf(S), phone = await headOf(S, true);
    let h = head(); assert.equal(h.box.hint, '책장 검색'); assert.equal(plain(h.at.left), '책장'); assert.match(h.at.acts, /data-t="sort" aria-label="정렬: 최근 읽은 순" title="정렬: 최근 읽은 순"/);
    assert.deepEqual([does(h.at.acts), does(phone().at.acts)], ['sort add', 'add']); assert.deepEqual([h.at.line, phone().at.line], [null, null]);   // (the line is the list's; a phone has 정렬 in it)
    S.view.folder = 'x'; assert.equal(head().box.id, h.box.id); S.q = '선거'; assert.equal(head().box.words, '선거'); assert.deepEqual([head().at.line, does(phone().at.line)], ['', 'sort']); S.q = '';
    S.select = { files: new Set(['a']), folders: new Set() }; h = head(); assert.equal(h.box, null); assert.equal(plain(h.at.name), '1개 선택'); assert.doesNotMatch(h.at.acts, /전체 선택/); assert.match(phone().at.acts, /^<button[^>]*data-t="selall">전체 선택/);
    S.select = null; S.view = { kind: 'trash' }; h = head(); assert.equal(h.box, null); assert.deepEqual([h.at.left, h.at.name, h.at.line].map(plain), ['휴지통', '휴지통', '7일 뒤 자동 삭제']); assert.doesNotMatch(h.at.line, /data-t="empty"/);
    S.index.files.push({ id: 'a', trashed: 1 }); assert.match(head().at.line, /data-t="empty">휴지통 비우기/);
    // (drawn anew, as when a folder has gone to the trash: 이전 and 다음 are told)
    const n = head().told; assert.equal(head().told, n + 1);
    S.view = { kind: 'home' }; h = head(); const press = (q, dataset) => { h.at.press({ target: { closest: (x) => (x === q ? { dataset } : null) } }); return h.went; };
    assert.deepEqual([press('[data-folder]', { folder: 'x' }), press('[data-folder]', { folder: '' }), press('[data-mf]', { mf: 'star' }), press('[data-t]', { t: 'readon' })], [['home', 'x'], ['home', null], ['mark', 'star'], ['tool']]);
  });
  // the list's first line as it is drawn: `line` its words and what it does, `html` as it is
  const lineOf = async (o = {}) => {
    const S = { index: { files: [], folders: [], ...o.index }, indexKnown: true, indexSrc: 'server', view: { kind: 'home', folder: null }, q: '', sort: 'added', select: null, state: { files: {} }, cached: new Set() }, c = { children: [] };
    let line = ''; const fr = { grid: { hidden: true }, list: { classList: { contains: () => false, add() {} } } };
    const { renderFolder } = await loadShelf(new URL(dir, import.meta.url), ['app-shelf.js', 'app-prefs.js'], { S, narrow: () => !!o.phone, localStorage: { getItem: () => o.mark || null }, held: () => false, libFrame: () => fr, lineFor: (h) => { line = h; }, readingLine: () => (o.left ? '<button data-t="readon">이어 읽기 가상의 논문</button>' : ''), gridShow() {}, patchList() {}, keepColors() {}, spread() {}, asIcons: () => true, setAttr() {}, wipFile: () => false, wipFolder: () => false, I: new Proxy({}, { get: () => '' }), MI: {}, esc: (x) => x, paint: (at, h) => { at.html = h; } }, { swapDeclared: true });
    return (folder = null) => { S.view.folder = folder; c.html = ''; renderFolder(c, folder); const html = line; return { empty: plain(c.html), html, words: plain(html), does: does(html), goes: [...html.matchAll(/data-folder="(\w*)"/g)].map((m) => m[1]).join() }; };
  };
  const law = { folders: [{ id: 'law', name: '공법' }, { id: 'vote', name: '선거', parent: 'law' }, { id: 'none', name: '빈 폴더' }], files: [{ id: 'a', name: 'a', stars: 1 }, { id: 'b', name: 'b', folder: 'vote' }] };
  test(dir + ' the list\'s first line is always there: the folder open and the ones over it, or 이어 읽기, or how many; on a phone 정렬 is the last in it, from a small tablet up 전체 선택', async () => {
    const wide = await lineOf({ index: law }), phone = await lineOf({ index: law, phone: true });
    for (const [folder, count, does] of [[null, '전체 2개', 'sort'], ['law', '공법1개', 'sort'], ['vote', '선거1개', 'sort']]) {
      const l = phone(folder); assert.ok(l.words.endsWith(count), l.words); assert.equal(l.does, does); assert.match(l.html, /data-t="sort"[^>]*><\/button>$/);
    }
    assert.match(wide().words, /^전체 2개전체/); assert.equal(wide().does, 'mf selall');   // (as in a folder and on a phone)
    assert.match(wide('vote').words, /책장›공법›선거1개전체 선택$/); assert.deepEqual([wide('vote').goes, wide('law').goes], [',law', '']); assert.equal(phone('vote').words, '공법›선거1개', 'the one right over it, one press away'); assert.equal(phone('vote').goes, 'law');
    for (const at of [wide, phone]) { const l = at('none'); assert.match(l.html, /class="top" data-folder=""[^>]*>책장</); assert.match(l.words, /빈 폴더/); assert.match(l.empty, /이 폴더는 비어 있습니다/); assert.doesNotMatch(l.does, /selall/); assert.doesNotMatch(l.html, /class="up"/); }
    const left = await lineOf({ index: law, left: true, phone: true }); assert.deepEqual([left().words, left().does, left('law').words], ['이어 읽기 가상의 논문', 'readon sort', '책장›공법1개']);
  });
  test(dir + ' the list\'s first line while one mark is seen: how many, and on a phone the way back to all of them', async () => {
    const wide = await lineOf({ index: law, mark: 'star' }), phone = await lineOf({ index: law, mark: 'star', phone: true });
    assert.match(phone().words, /1개모두 보기/); assert.equal(phone().does, 'mf sort'); assert.match(wide().words, /1개/); assert.match(wide().does, /selall$/); assert.doesNotMatch(wide().words, /모두 보기/);
  });
  test(dir + ' a paper with places found is laid out for them', async () => {
    const { fileRow } = await loadShelf(new URL(dir, import.meta.url), 'app-shelf.js', { S: { view: { kind: 'home' }, q: '', select: null, state: { files: {} }, cached: new Set() }, I: {}, MI: {}, esc: x => x, narrow: () => false, drawNow() {}, coverMark: () => '', readBar: () => '', isScan: () => false, isDoc: () => false, titleText: f => f.name, wipTag: () => '', subBits: () => '', boxes: () => false }, { expose: ['fileRow'], swapDeclared: true });
    const f = { id: 'a', name: '가상의 논문' };
    assert.match(fileRow(f, '<span class="snips"></span>'), /^<div class="row file [^"]*\bhits\b/); assert.doesNotMatch(fileRow(f), /\bhits\b/);
  });
  test(dir + ' the row of a 한글 file says which of the two kinds it is', async () => {
    const { subBits } = await loadShelf(new URL(dir, import.meta.url), 'app-shelf.js', { S: { view: { kind: 'home' }, q: '' }, esc: (x) => x, isDoc: (f) => /\.hwpx?$/i.test(f.name), paperBits: () => null, offerOf: () => null, authorText: () => '', narrow: () => false }, { expose: ['subBits'] });
    assert.deepEqual(['초안.hwp', '초안.hwpx', '초안.HWPX', '초안.pdf'].map((name) => subBits({ id: 'a', name }, '').replace(/<[^>]*>/g, '')), ['HWP', 'HWPX', 'HWPX', '']);
  });
  test(dir + ' on a phone the journal has a line of its own, searched or not; after a date that stands alone it follows on', async () => {
    for (const q of ['', '가상']) {
      const row = async (author, offer = null) => (await loadShelf(new URL(dir, import.meta.url), 'app-shelf.js', { S: { view: { kind: 'home' }, q }, esc: (x) => x, isDoc: () => false, paperBits: () => ({ j: '가상법학 제3권 제2호', d: '2022. 3.', p: '' }), offerOf: () => offer, authorText: () => author, narrow: () => true }, { expose: ['subBits'] })).subBits({ id: 'a', name: 'a.pdf' }, '');
      const named = await row('김가온'), alone = await row('');
      assert.equal(named.replace(/<[^>]*>/g, '|'), '|김가온|| · 2022. 3.||가상법학 제3권 제2호|'); assert.match(named, /class="[^"]*\bown\b/);
      assert.equal((await row('', {})).replace(/<[^>]*>/g, '|'), '|2022. 3.||확인 필요||가상법학 제3권 제2호|', 'no dot at the head of the journal\'s own line');
      assert.equal(alone.replace(/<[^>]*>/g, ''), '2022. 3. · 가상법학 제3권 제2호'); assert.doesNotMatch(alone, /class="[^"]*\bown\b/);
    }
  });
  test(dir + ' choosing: what is done with the choice stands together, each by its name; ending it has a name without its words', async () => {
    const h = (await headOf({ view: { kind: 'home' }, q: '', select: { files: new Set(['a', 'b']), folders: new Set(['f']) } }))().at, html = h.acts;
    assert.equal(plain(h.name), '3개 선택');
    const acts = html.match(/class="sel-acts">(.*?)<\/button><\/span>/)[1];
    assert.deepEqual([...acts.matchAll(/data-t="(\w+)"/g)].map((m) => m[1]), ['move', 'save', 'cite', 'trash']);
    assert.deepEqual([...(acts + '</button>').matchAll(/<span>([^<]+)<\/span><\/button>/g)].map((m) => m[1]), ['옮기기', '내려받기', '인용 복사', '휴지통으로']);
    assert.match(html.slice(html.indexOf(acts) + acts.length), /data-t="endsel"[^>]*aria-label="선택 끝"/);
  });
  test(dir + ' counts all direct items in a folder hit, including nonmatching files, and refreshes on move and restore', async () => {
    const { draw, index } = await shelf(dir);
    const a = { id: 'a', name: '헌법' }, b = { id: 'b', name: '행정법' };
    const child = { id: 'c', name: '각론', parent: 'a' };
    const trashed = { id: 'd', name: '이전', parent: 'a', trashed: true };
    index.folders.push(a, b, child, trashed);
    const paper = { id: 'p', name: '평등권', folder: 'a' };
    index.files.push(paper, { id: 'q', folder: 'c' }, { id: 'r', folder: 'a', trashed: true });
    const hits = draw([a, b]);
    assert.match(hits.get('d:a'), />2개</);
    assert.match(hits.get('d:b'), />비어 있음</);
    paper.folder = 'b';
    assert.match(draw([a]).get('d:a'), />1개</);
    trashed.trashed = false;
    const next = draw([b, a], [paper]);
    assert.deepEqual([...next.keys()], ['d:b', 'd:a', 'f:p']);
    assert.match(next.get('d:a'), />2개</);
    assert.match(next.get('d:b'), />1개</);
    assert.equal(draw([], [paper]).get('f:p'), '평등권');
  });
  test(dir + ' folder counts do not rescan the library for every row', async () => {
    const { draw, index } = await shelf(dir);
    let checks = 0;
    for (let i = 0; i < 100; i++) {
      index.folders.push({ id: String(i), name: '주제 ' + i });
      index.files.push({ id: 'paper' + i, folder: String(i), get trashed() { checks++; return false; } });
    }
    const rows = draw(index.folders);
    assert.equal(rows.size, 100);
    assert.equal(checks, 100);
    for (const row of rows.values()) assert.match(row, />1개</);
  });
}

for (const dir of ['site/shelf/', '../1502/', '../0608/']) test(dir + ' a paper\'s menu offers 표시 모두 지우기 unless this device knows there is none', async () => {
  let rec, rows = [];
  const no = () => false, { fileMenu } = await loadShelf(new URL(dir, import.meta.url), 'app-list.js', {
    fileById: (id) => ({ id, name: '홍길동_논문.pdf', stars: 0 }), citeReady: no, citeOf: no, offerOf: no, wipFile: no, isDoc: no, needsOcr: no, isScan: no, stem: (n) => n.replace('.pdf', ''), titleText: (f) => f.name, authorText: () => '', paperLineText: () => '',
    store: { get: async () => { if (rec instanceof Error) throw rec; return rec; } }, itemMenu: async (at, r) => { rows = r.map((x) => x[0]); return null; },
  }, { swapDeclared: true });
  for (const [r, offered] of [[undefined, true], [new Error('storage'), true], [{ marks: [{ id: 'a' }] }, true], [{ marks: [{ id: 'a', del: true }] }, false], [{ marks: [] }, false]]) {
    rec = r; await fileMenu('p1', 0, 0);
    assert.equal(rows.includes('clear'), offered); assert.ok(rows.includes('trash'));
  }
});

for (const dir of ['site/shelf/', '../1502/', '../0608/']) test(dir + ' 학술지 정보 고치기 opens on what was read of a paper while it has no line yet, else on its line', async () => {
  const read = { journal: '공법연구', society: '한국공법학회', issue: '제54집 제2호', date: '2025-12' }, line = { ...read, issue: '제1집 제1호' }, no = () => false, S = { info: {} };
  const files = { none: {}, name: { suggest: { name: '홍길동_논문' } }, read: { suggest: { name: '홍길동_논문', paper: read } }, both: { paper: line, suggest: { paper: read } }, drop: { paper: line, suggest: { drop: true } } }, got = {};
  const { fileMenu } = await loadShelf(new URL(dir, import.meta.url), ['app-list.js', 'app-paper-info.js'], {
    S, naming: await import(new URL(dir + 'naming.js', import.meta.url)), biblio: await import(new URL(dir + 'biblio.js', import.meta.url)), fileById: (id) => ({ id, name: '스캔.pdf', stars: 0, ...files[id] }), citeReady: no, citeOf: no, wipFile: no, isDoc: no, needsOcr: no, isScan: no, stem: (n) => n.replace('.pdf', ''), titleText: (f) => f.name, authorText: () => '', paperLineText: () => '',
    store: { get: async () => null }, itemMenu: async () => 'paper', pubEditSheet: (f, given) => { got[f.id] = given || f.paper || null; },
  }, { swapDeclared: true });
  for (const id in files) await fileMenu(id, 0, 0);
  assert.deepEqual(got, { none: null, name: null, read, both: line, drop: line });
});
